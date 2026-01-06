# Risk Photo (Fine–Kinney)

App web para **subir una fotografía** y obtener un **registro preliminar de riesgos** usando la metodología **Fine–Kinney (L×E×C)** con salida en **tabla**, **CSV** y **JSON**.

## ✅ App en producción (Render)
👉 https://risk-photo-fine-app.onrender.com

---

## ¿Qué hace?
- Sube una foto del área/proceso
- Detecta peligros probables (preliminar)
- Calcula **L, E, C** y el **riesgo (R = L×E×C)**
- Clasifica la banda (VeryHigh/High/Medium/Low)
- Sugiere controles recomendados (ingeniería, administrativos, EPP)
- Permite **Exportar CSV** y **Copiar JSON**

---

## Variables de entorno
Esta app requiere una API Key de OpenAI.

En Render configura:

- `OPENAI_API_KEY` = tu key
- (Opcional) `OPENAI_MODEL` = gpt-4.1-mini

> Nota: No subas tu `.env` al repo. Ya está ignorado por `.gitignore`.

---

## Desarrollo local (opcional)
Requisitos: Node.js 18+

1. Instala dependencias:
```bash
npm install
