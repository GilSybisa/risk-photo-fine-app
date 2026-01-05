const frm = document.getElementById('frm');
const photo = document.getElementById('photo');
const previewWrap = document.getElementById('previewWrap');
const preview = document.getElementById('preview');

const statusEl = document.getElementById('status');
const tbody = document.querySelector('#tbl tbody');
const rawEl = document.getElementById('raw');
const summaryEl = document.getElementById('summary');

const btnCsv = document.getElementById('csv');
const btnCopy = document.getElementById('copy');

let lastJson = null;

photo.addEventListener('change', () => {
  const f = photo.files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  preview.src = url;
  previewWrap.classList.remove('hidden');
});

function setStatus(text) {
  statusEl.textContent = text;
}

function escapeCell(s) {
  return String(s ?? '').replaceAll('"', '""');
}

function toCsv(json) {
  const headers = [
    "id","category","hazard","evidence_in_photo",
    "L_likelihood","E_exposure","C_consequence","risk_score","risk_band",
    "confidence_0_1",
    "engineering_controls","admin_controls","ppe_controls",
    "questions_to_confirm"
  ];

  const rows = (json.hazards || []).map(h => ([
    h.id,
    h.category,
    h.hazard,
    h.evidence_in_photo,
    h.fine_kinney?.L_likelihood,
    h.fine_kinney?.E_exposure,
    h.fine_kinney?.C_consequence,
    h.fine_kinney?.risk_score,
    h.fine_kinney?.risk_band,
    h.confidence_0_1,
    (h.recommended_controls?.engineering || []).join(" | "),
    (h.recommended_controls?.administrative || []).join(" | "),
    (h.recommended_controls?.ppe || []).join(" | "),
    (h.questions_to_confirm || []).join(" | ")
  ]));

  const lines = [
    headers.join(","),
    ...rows.map(r => r.map(v => `"${escapeCell(v)}"`).join(","))
  ];
  return lines.join("\n");
}

function download(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function render(json) {
  lastJson = json;
  btnCsv.disabled = false;
  btnCopy.disabled = false;

  rawEl.textContent = JSON.stringify(json, null, 2);

  const priorities = (json.overall_priorities || []).slice(0, 8).map(x => `• ${x}`).join("<br>");
  summaryEl.innerHTML = `
    <div><b>Resumen:</b> ${json.scene_summary || ""}</div>
    <div style="margin-top:8px;"><b>Prioridades:</b><br>${priorities || "—"}</div>
    <div style="margin-top:8px;"><b>Limitaciones:</b> ${(json.limitations || []).join(" • ") || "—"}</div>
  `;

  tbody.innerHTML = "";
  (json.hazards || []).forEach(h => {
    const controls =
      []
        .concat((h.recommended_controls?.engineering || []).slice(0,1))
        .concat((h.recommended_controls?.administrative || []).slice(0,1))
        .concat((h.recommended_controls?.ppe || []).slice(0,1))
        .filter(Boolean)
        .join(" / ");

    const fk = h.fine_kinney || {};
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${h.id || ""}</td>
      <td>${h.category || ""}</td>
      <td>${h.hazard || ""}</td>
      <td>${h.evidence_in_photo || ""}</td>
      <td>${fk.L_likelihood ?? ""}</td>
      <td>${fk.E_exposure ?? ""}</td>
      <td>${fk.C_consequence ?? ""}</td>
      <td>${fk.risk_score ?? ""}</td>
      <td>${fk.risk_band ?? ""}</td>
      <td>${controls || ""}</td>
      <td>${(h.confidence_0_1 ?? "").toString()}</td>
    `;
    tbody.appendChild(tr);
  });
}

frm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const f = photo.files?.[0];
  if (!f) return;

  setStatus("Analizando… (visión + Fine–Kinney L×E×C)");
  btnCsv.disabled = true;
  btnCopy.disabled = true;
  summaryEl.innerHTML = "";
  tbody.innerHTML = "";
  rawEl.textContent = "";

  const formData = new FormData(frm);
  formData.set('photo', f);

  try {
    const r = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await r.json();

    if (!r.ok) {
      setStatus(`Error: ${data?.error || 'falló el análisis'}`);
      rawEl.textContent = JSON.stringify(data, null, 2);
      return;
    }

    if (data?.warning && data?.raw) {
      setStatus("Recibí respuesta no parseable (mostrando raw).");
      rawEl.textContent = data.raw;
      return;
    }

    setStatus(`Listo. Peligros detectados: ${(data.hazards || []).length}`);
    render(data);
  } catch (err) {
    setStatus("Error de red o servidor.");
    rawEl.textContent = String(err);
  }
});

btnCsv.addEventListener('click', () => {
  if (!lastJson) return;
  download("risk-photo-fine-kinney.csv", toCsv(lastJson));
});

btnCopy.addEventListener('click', async () => {
  if (!lastJson) return;
  await navigator.clipboard.writeText(JSON.stringify(lastJson, null, 2));
  setStatus("JSON copiado al portapapeles ✅");
});