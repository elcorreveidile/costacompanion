import "server-only";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

const VERDE = rgb(0x2c / 255, 0x4a / 255, 0x3b / 255);
const TERRA = rgb(0xc9 / 255, 0x7b / 255, 0x4a / 255);
const TINTA = rgb(0.17, 0.17, 0.17);
const HUESO = rgb(0xf7 / 255, 0xf4 / 255, 0xef / 255);

/** Las fuentes estándar de PDF solo admiten WinAnsi: sustituye lo que no quepa. */
function winAnsi(s: string): string {
  return s.normalize("NFC").replace(/[^\x20-\x7e\u00a0-\u00ff€–—‘’“”•…]/g, "?");
}

export async function generarCertificado(opts: {
  nombre: string;
  fecha: Date;
  horas: number;
  id: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Certificado — Curso de formación de acompañantes | Costa Companion");
  pdf.setAuthor("Costa Companion");
  const page = pdf.addPage([841.89, 595.28]); // A4 apaisado
  const { width, height } = page.getSize();
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifB = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({ x: 0, y: 0, width, height, color: HUESO });
  page.drawRectangle({ x: 24, y: 24, width: width - 48, height: height - 48, borderColor: VERDE, borderWidth: 2 });
  page.drawRectangle({ x: 32, y: 32, width: width - 64, height: height - 64, borderColor: TERRA, borderWidth: 0.6 });

  // Logo: arco en "C" y punto, como LogoSymbol (viewBox 0 0 100 100).
  const escala = 0.9;
  const lx = width / 2 - 45 * escala - 70;
  const ly = height - 70;
  page.drawSvgPath("M78 26 A34 34 0 1 0 78 74", {
    x: lx,
    y: ly,
    scale: escala,
    borderColor: VERDE,
    borderWidth: 9,
    borderLineCap: 1,
  });
  page.drawCircle({ x: lx + 60 * escala, y: ly - 50 * escala, size: 8 * escala, color: TERRA });
  page.drawText("Costa Companion", {
    x: lx + 100 * escala,
    y: ly - 58 * escala,
    size: 26,
    font: serifB,
    color: VERDE,
  });

  const centrado = (texto: string, y: number, size: number, font = serif, color = TINTA) => {
    const t = winAnsi(texto);
    const w = font.widthOfTextAtSize(t, size);
    page.drawText(t, { x: (width - w) / 2, y, size, font, color });
  };

  centrado("CERTIFICADO DE APROVECHAMIENTO", height - 190, 16, sans, TERRA);
  centrado("Se certifica que", height - 235, 14);
  let tam = 34;
  while (serifB.widthOfTextAtSize(winAnsi(opts.nombre), tam) > width - 160 && tam > 16) tam -= 2;
  centrado(opts.nombre, height - 285, tam, serifB, VERDE);
  centrado("ha completado y superado el", height - 325, 14);
  centrado("Curso de formación de acompañantes lingüísticos — Costa Companion", height - 350, 16, serifB);
  centrado(
    `${opts.horas.toLocaleString("es-ES")} horas: 11 unidades online, sesión práctica en vivo y evaluación final`,
    height - 375,
    12
  );

  const fecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" }).format(opts.fecha);
  centrado(`Fecha: ${fecha}`, 120, 12);
  centrado(
    "Formación privada de Costa Companion. No es una titulación oficial ni habilita como intérprete jurado.",
    90,
    9,
    sans,
    rgb(0.4, 0.4, 0.4)
  );
  centrado(`costacompanion.com · Ref. ${opts.id.slice(0, 8).toUpperCase()}`, 74, 9, sans, rgb(0.4, 0.4, 0.4));

  return pdf.save();
}
