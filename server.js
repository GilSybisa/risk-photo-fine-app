import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import OpenAI from 'openai';

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 } // 12 MB
});

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.use(express.static('public'));

/**
 * Fine-Kinney (Kinney method) scales used by this app:
 * L (Likelihood): 10, 6, 3, 1, 0.5, 0.2, 0.1
 * E (Exposure): 10, 6, 3, 2, 1, 0.5
 * C (Consequence): 100, 40, 15, 7, 3, 1
 * Risk score: R = L * E * C
 * Bands (example widely used): >320 Very high; 160–320 High; 70–160 Substantial; 20–70 Possible; <20 Slight
 */
const FINE = {
  L_values: [10, 6, 3, 1, 0.5, 0.2, 0.1],
  E_values: [10, 6, 3, 2, 1, 0.5],
  C_values: [100, 40, 15, 7, 3, 1],
  band(score) {
    if (score > 320) return "VeryHigh";
    if (score >= 160) return "High";
    if (score >= 70) return "Substantial";
    if (score >= 20) return "Possible";
    return "Slight";
  }
};

function toDataUrl(file) {
  const b64 = file.buffer.toString('base64');
  return `data:${file.mimetype};base64,${b64}`;
}

function clampToScale(value, scale) {
  // Pick the nearest allowed value from the scale
  const v = Number(value);
  if (!Number.isFinite(v)) return scale[scale.length - 1];
  return scale.reduce((best, cur) => (Math.abs(cur - v) < Math.abs(best - v) ? cur : best), scale[0]);
}

app.post('/api/analyze', upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Falta la fotografía (photo).' });
    if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: 'Falta OPENAI_API_KEY en .env' });

    const {
  siteType = 'general',
  process: processArea = 'general',
  country = 'México',
  notes = ''
} = req.body;


    const imageUrl = toDataUrl(req.file);

    const schema = {
      type: "object",
      additionalProperties: false,
      properties: {
        context: {
          type: "object",
          additionalProperties: false,
         properties: {
  siteType: { type: "string" },
  processArea: { type: "string" },
  country: { type: "string" }
},
required: ["siteType", "processArea", "country"]

        },
        scene_summary: { type: "string" },
        assumptions: { type: "array", items: { type: "string" } },
        hazards: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              id: { type: "string" },
              category: {
                type: "string",
                enum: [
                  "FallsSameLevel",
                  "FallsHeight",
                  "StruckBy",
                  "CaughtInBetween",
                  "CutsPunctures",
                  "Electrical",
                  "FireExplosion",
                  "Chemical",
                  "Ergonomic",
                  "NoiseVibration",
                  "VehiclesPedestrians",
                  "LiftingHoisting",
                  "PressurePneumaticHydraulic",
                  "PPE_Signage",
                  "Environmental",
                  "Other"
                ]
              },
              hazard: { type: "string" },
              evidence_in_photo: { type: "string" },
              possible_consequences: { type: "array", items: { type: "string" } },
              existing_controls_observed: { type: "array", items: { type: "string" } },
              recommended_controls: {
                type: "object",
                additionalProperties: false,
                properties: {
                  engineering: { type: "array", items: { type: "string" } },
                  administrative: { type: "array", items: { type: "string" } },
                  ppe: { type: "array", items: { type: "string" } }
                },
                required: ["engineering", "administrative", "ppe"]
              },
              fine_kinney: {
                type: "object",
                additionalProperties: false,
                properties: {
                  L_likelihood: { type: "number" },
                  E_exposure: { type: "number" },
                  C_consequence: { type: "number" },
                  risk_score: { type: "number" },
                  risk_band: { type: "string", enum: ["Slight","Possible","Substantial","High","VeryHigh"] }
                },
                required: ["L_likelihood","E_exposure","C_consequence","risk_score","risk_band"]
              },
              confidence_0_1: { type: "number", minimum: 0, maximum: 1 },
              questions_to_confirm: { type: "array", items: { type: "string" } }
            },
            required: [
              "id","category","hazard","evidence_in_photo",
              "possible_consequences","existing_controls_observed",
              "recommended_controls","fine_kinney",
              "confidence_0_1","questions_to_confirm"
            ]
          }
        },
        overall_priorities: { type: "array", items: { type: "string" } },
        limitations: { type: "array", items: { type: "string" } }
      },
      required: ["context","scene_summary","assumptions","hazards","overall_priorities","limitations"]
    };

    const prompt = `
Eres un especialista EHS en evaluación de riesgos, para cualquier giro.

TAREA:
Analiza la fotografía y genera un "registro de peligros/riesgos" práctico para ingenieros.

CONTEXTO:
- Tipo de sitio: ${siteType}
- Proceso/área: ${process}
- País: ${country}
- Notas: ${notes}

REGLAS IMPORTANTES (evita alucinaciones):
- Solo reporta peligros basados en evidencia visible en la foto.
- Si algo es incierto, dilo en "assumptions" y agrega "questions_to_confirm".

MÉTODO: Fine–Kinney (Kinney method)
- L (Likelihood): {10,6,3,1,0.5,0.2,0.1}
- E (Exposure): {10,6,3,2,1,0.5}
- C (Consequence): {100,40,15,7,3,1}
- risk_score = L * E * C
- risk_band:
  >320 VeryHigh
  160–320 High
  70–160 Substantial
  20–70 Possible
  <20 Slight

PARA CADA PELIGRO:
- evidencia_in_photo (qué se ve)
- consecuencias posibles
- controles observados
- controles recomendados: ingeniería, administrativos, EPP (jerarquía)
- Fine–Kinney: elige valores EXACTOS de las escalas.
- confidence_0_1: qué tan seguro estás (0–1)
- questions_to_confirm: 1–3 preguntas si aplica

DEVUELVE SOLO JSON según el esquema.
`.trim();

    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: prompt },
          { type: "input_image", image_url: imageUrl, detail: "high" }
        ]
      }],
      text: {
        format: {
          type: "json_schema",
          name: "risk_photo_fine_kinney",
          strict: true,
          schema
        }
      },
      // Privacy-friendly defaults:
      store: false,
      max_output_tokens: 1800
    });

    const raw = response.output_text;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return res.status(200).json({ warning: "No se pudo parsear JSON (mostrando raw).", raw });
    }

    // Normalize Fine-Kinney numbers to the allowed scales and recompute score/band server-side
    if (Array.isArray(parsed.hazards)) {
      parsed.hazards = parsed.hazards.map((h, idx) => {
        const fk = h.fine_kinney || {};
        const L = clampToScale(fk.L_likelihood, FINE.L_values);
        const E = clampToScale(fk.E_exposure, FINE.E_values);
        const C = clampToScale(fk.C_consequence, FINE.C_values);
        const score = Number((L * E * C).toFixed(1));
        const band = FINE.band(score);
        return {
          ...h,
          id: h.id || `H-${String(idx + 1).padStart(3, "0")}`,
          fine_kinney: {
            L_likelihood: L,
            E_exposure: E,
            C_consequence: C,
            risk_score: score,
            risk_band: band
          }
        };
      });
      // Sort hazards by descending risk score
      parsed.hazards.sort((a, b) => (b.fine_kinney?.risk_score ?? 0) - (a.fine_kinney?.risk_score ?? 0));
    }

    res.json(parsed);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error analizando la imagen.', detail: err?.message || String(err) });
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`✅ App lista en http://localhost:${port}`);
});