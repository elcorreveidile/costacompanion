# Curso de formación de acompañantes lingüísticos

Curso para quienes entran como acompañantes en Costa Companion. No se ofrece
aparte. Va incluido en la cuota (49 € de alta y 19 €/mes, IVA incluido), que empieza
con el primer cliente en la plataforma. Costa Companion puede eximir a quien no lo necesite (por ejemplo,
personas bilingües).
Online, más una sesión en vivo con la formadora. En español, con un glosario
en los idiomas de cada acompañante.

Diseño común de todas las unidades: [GUIA-DEL-CURSO.md](GUIA-DEL-CURSO.md).

## Unidades

| N.º | Unidad | Horas | Glosario | Carpeta |
|---|---|---|---|---|
| 00 | El acompañante lingüístico: papel, ética y técnica | 2,5 | 46 | `00-papel-del-acompanante/` |
| 01 | El lenguaje administrativo: claves comunes | 4 | 50 | `01-lenguaje-administrativo/` |
| 02 | Extranjería | 2,5 | 53 | `02-extranjeria/` |
| 03 | Policía, denuncias y juzgado de guardia | 2,5 | 50 | `03-policia-denuncias/` |
| 04 | Sanidad | 4 | 50 | `04-sanidad/` |
| 05 | Ayuntamiento, padrón, vivienda y suministros | 2,5 | 50 | `05-ayuntamiento-vivienda/` |
| 06 | Tráfico, vehículos e ITV | 2,5 | 50 | `06-trafico-itv/` |
| 07 | Hacienda y Seguridad Social | 3 | 50 | `07-hacienda-seguridad-social/` |
| 08 | Notaría, registros y justicia civil | 3 | 49 | `08-notaria-justicia/` |
| 09 | Escolarización y educación | 2,5 | 45 | `09-escolarizacion/` |
| 10 | Banca, seguros y consumo | 2,5 | 50 | `10-banca-seguros-consumo/` |
| — | Sesión en vivo (con la formadora) | 2 | — | `sesion-en-vivo/guion-sesion.md` |
| — | Evaluación final | 1 | — | `sesion-en-vivo/evaluacion-final.md` |
| | **Total** | **34,5** (31,5 online + 2 en vivo + 1 evaluación) | **543** | |

Cada unidad: `unidad.md` (contenido), `documentos/` (documentos recreados,
sin validez oficial), `ejercicios.md`, `solucionario.md` (solo formadora),
`glosario.json` y `test.json` (aprobado: 8/10).

## Muestra pública

`muestra/leccion.md` y `muestra/documentos/` son una copia de la unidad 07 que se lee
sin registro en `/para-acompanantes/muestra`. No llevan notas de la formadora ni
puntos sin verificar. Si se corrige la unidad 07, corregir también la muestra
y rehacer sus PDF (`npm run formacion:pdf -- muestra`, salen en `public/muestra/`).

## Políticas de Costa Companion que el curso da por supuestas (pendientes de decidir)

- El acompañante nunca interpreta para un detenido ni en un juicio (unidad 03).
- Si puede actuar como intérprete designado por el cliente en una escritura
  notarial (art. 150 del Reglamento Notarial; unidad 08).
- Si puede firmar en un hospital como «persona que facilita la comunicación»
  (unidad 04).
- Si puede actuar como representante del cliente (apoderamiento *apud acta*;
  unidad 01).
- Regalos y propinas, recomendación de profesionales y comisiones de
  terceros (unidad 00).
- Quién es responsable del tratamiento de los documentos del cliente:
  la política de privacidad dice que la plataforma es «encargada» (unidad 00).
- Cómo comunica el acompañante una brecha de seguridad y en qué plazo.
- Qué hacer si el cliente insiste en declarar hechos falsos (unidad 03).

## Estado

Borrador. Antes de publicar:
- Revisión de contenido por Javier.
- Revisión de los glosarios por hablantes nativos (`"revisado": false`).
- Verificar los puntos de "Pendiente de verificar" de cada unidad.

## En la app

- Alumno (rol acompañante): `/acompanante/formacion`. Se inscribe solo al entrar. Lección, documentos, ejercicios, glosario (en sus idiomas, con columna propia para los demás), test por unidad (aprobado 8/10, repetible), evaluación final y certificado PDF.
- Formador (acompañante marcado como formador, o superadmin): `/acompanante/formacion/formador`. Ve solucionarios, puntúa la sesión en vivo con la rúbrica y califica la evaluación final.
- Superadmin: `/admin/formacion`. Inscribe, marca formadores, asigna formador a cada alumno y revisa el contenido completo.
- Itinerario: 11 unidades aprobadas → sesión en vivo apta (≥16/24, sin 0 en fidelidad ni límites) → evaluación final → apto → certificado.
- PDF con la marca Costa Companion en `pdf/`. Si cambias un documento o unos ejercicios, regenera con `npm run formacion:pdf` (necesita Playwright con Chromium).
