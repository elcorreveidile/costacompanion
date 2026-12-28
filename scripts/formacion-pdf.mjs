// Genera los PDF del curso (documentos y ejercicios) con la marca Costa Companion.
// Uso: npm run formacion:pdf              → content/formacion/pdf/*.pdf y public/muestra/*.pdf
//      npm run formacion:pdf -- muestra   → solo los de la muestra pública
// Requiere Playwright con Chromium (preinstalado en el entorno de desarrollo en la nube).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { marked } from "marked";
import matter from "gray-matter";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const RAIZ = path.join(process.cwd(), "content", "formacion");
const SALIDA = path.join(RAIZ, "pdf");
fs.mkdirSync(SALIDA, { recursive: true });

const LOGO = (trazo = "#2C4A3B", punto = "#C97B4A", tam = 28) =>
  `<svg width="${tam}" height="${tam}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M78 26 A34 34 0 1 0 78 74" fill="none" stroke="${trazo}" stroke-width="9" stroke-linecap="round"/><circle cx="60" cy="50" r="8" fill="${punto}"/></svg>`;

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Plus+Jakarta+Sans:wght@400;600&display=swap');
@page { size: A4; margin: 26mm 18mm 20mm 18mm; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Plus Jakarta Sans', 'Helvetica Neue', Arial, sans-serif; color: #2b2b2b; font-size: 10.5pt; line-height: 1.5; }
h1, h2, h3, h4 { font-family: 'Fraunces', Georgia, serif; color: #2C4A3B; line-height: 1.25; break-after: avoid; }
h1 { font-size: 19pt; margin: 0 0 10pt; } h2 { font-size: 14pt; margin: 16pt 0 6pt; } h3 { font-size: 12pt; margin: 12pt 0 4pt; }
.portada { display: flex; align-items: center; gap: 10pt; background: #2C4A3B; color: #F7F4EF; padding: 10pt 14pt; border-radius: 6pt; margin-bottom: 14pt; }
.portada .marca { font-family: 'Fraunces', Georgia, serif; font-size: 15pt; font-weight: 600; }
.portada .sub { font-size: 9pt; opacity: .85; }
blockquote { margin: 8pt 0; padding: 6pt 10pt; background: #F1E4D9; border-left: 3pt solid #C97B4A; border-radius: 3pt; }
blockquote p { margin: 2pt 0; }
table { border-collapse: collapse; width: 100%; margin: 8pt 0; font-size: 9.5pt; break-inside: auto; }
th, td { border: 0.6pt solid #d8d2c8; padding: 4pt 6pt; text-align: left; vertical-align: top; }
th { background: #EFEAE2; } tr { break-inside: avoid; }
code { background: #EFEAE2; padding: 0 3pt; border-radius: 2pt; font-size: 9.5pt; }
hr { border: 0; border-top: 0.6pt solid #d8d2c8; margin: 12pt 0; }
a { color: #2C4A3B; }
`;

const cabecera = `<div style="width:100%;font-size:8px;padding:0 18mm;display:flex;align-items:center;gap:6px;color:#2C4A3B;font-family:Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;">
${LOGO("#2C4A3B", "#C97B4A", 14)}<b>Costa Companion</b><span style="color:#777">· Curso de formación de acompañantes</span>
<span style="margin-left:auto;color:#C97B4A;font-weight:bold">SIN VALIDEZ OFICIAL</span></div>`;
const pie = `<div style="width:100%;font-size:7.5px;padding:0 18mm;display:flex;color:#777;font-family:Helvetica,Arial,sans-serif;">
<span>Documento de formación de Costa Companion — recreación didáctica, datos ficticios · costacompanion.com</span>
<span style="margin-left:auto">Página <span class="pageNumber"></span>/<span class="totalPages"></span></span></div>`;

function html(titulo, subtitulo, md) {
  const cuerpo = marked.parse(md, { gfm: true });
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${titulo} — Costa Companion</title><style>${CSS}</style></head>
<body><div class="portada">${LOGO("#F7F4EF", "#E0A877", 34)}<div><div class="marca">Costa Companion</div><div class="sub">${subtitulo}</div></div></div>${cuerpo}</body></html>`;
}

function trabajos() {
  const lista = [];
  for (const dir of fs.readdirSync(RAIZ).filter((d) => /^\d\d-/.test(d)).sort()) {
    const u = dir.slice(0, 2);
    const { data } = matter(fs.readFileSync(path.join(RAIZ, dir, "unidad.md"), "utf8"));
    const titulo = String(data.titulo ?? dir);
    const docs = path.join(RAIZ, dir, "documentos");
    for (const f of fs.readdirSync(docs).filter((f) => f.endsWith(".md")).sort()) {
      lista.push({
        nombre: f.replace(/\.md$/, ""),
        subtitulo: `Unidad ${u} · ${titulo} · Documento de formación`,
        md: fs.readFileSync(path.join(docs, f), "utf8"),
      });
    }
    lista.push({
      nombre: `${u}-ejercicios`,
      subtitulo: `Unidad ${u} · ${titulo} · Ejercicios`,
      md: matter(fs.readFileSync(path.join(RAIZ, dir, "ejercicios.md"), "utf8")).content,
    });
  }
  return lista;
}

// Documentos de la muestra pública (/para-acompanantes/muestra) → public/muestra/*.pdf
function trabajosMuestra() {
  const docs = path.join(RAIZ, "muestra", "documentos");
  const destino = path.join(process.cwd(), "public", "muestra");
  fs.mkdirSync(destino, { recursive: true });
  return fs.readdirSync(docs).filter((f) => f.endsWith(".md")).sort().map((f) => ({
    nombre: f.replace(/\.md$/, ""),
    subtitulo: "Unidad de muestra · Hacienda y Seguridad Social · Documento de formación",
    md: fs.readFileSync(path.join(docs, f), "utf8"),
    destino,
  }));
}

const soloMuestra = process.argv.includes("muestra");
// PW_CHANNEL=chrome usa el Chrome instalado en lugar del Chromium de Playwright.
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
const page = await browser.newPage();
let n = 0;
for (const t of [...(soloMuestra ? [] : trabajos()), ...trabajosMuestra()]) {
  await page.setContent(html(t.nombre, t.subtitulo, t.md), { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({
    path: path.join(t.destino ?? SALIDA, `${t.nombre}.pdf`),
    format: "A4",
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: cabecera,
    footerTemplate: pie,
    margin: { top: "22mm", bottom: "18mm", left: "18mm", right: "18mm" },
  });
  n++;
}
await browser.close();
console.log(`${n} PDF generados`);
