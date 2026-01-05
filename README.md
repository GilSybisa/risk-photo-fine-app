# Risk Photo (Fine–Kinney) — MVP

App web para que ingenieros EHS suban una fotografía y obtengan un registro preliminar de riesgos usando Fine–Kinney (L×E×C) con salida estructurada (JSON) y exportación CSV.

## Requisitos
- Node.js 18+ recomendado
- Una API key de OpenAI en `OPENAI_API_KEY`

## Instalación
1) Instala dependencias:
```bash
npm install
```

2) Crea un archivo `.env` junto a `server.js` con:
```bash
OPENAI_API_KEY=TU_API_KEY
OPENAI_MODEL=gpt-4.1-mini
PORT=3000
```

3) Ejecuta:
```bash
npm run start
```

4) Abre:
http://localhost:3000

## Privacidad
- Por defecto `store: false` en la llamada a OpenAI.
- Aun así, la imagen se envía a la API para el análisis (no es procesamiento local).