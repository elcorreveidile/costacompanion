# Curso de formación de acompañantes lingüísticos — Guía común

Documento de diseño. Todas las unidades siguen esta guía para que el curso sea
coherente. Si una unidad necesita apartarse de ella, lo indica en su propio
`unidad.md`.

## 1. Qué es Costa Companion

Plataforma de la Costa del Sol (provincia de Málaga: Estepona, Sotogrande,
Duquesa, Manilva, Casares, Benahavís, Marbella, Fuengirola, Mijas,
Torremolinos, Málaga) que pone en contacto a residentes y visitantes
extranjeros con **acompañantes lingüísticos**: personas que hablan español y
otros idiomas y que les acompañan en gestiones donde el idioma pesa.

Tipos de gestión de la plataforma: médica, administrativa (extranjería,
Hacienda, Seguridad Social…), notarial, ITV y Tráfico, escolarización,
empadronamiento y contratos, y otras.

Modalidades y tarifas orientativas de la plataforma: remota (sesión) 39 €,
por hora 45 €, media jornada (4 h) 220 €, jornada (8 h) 380 €; recargo de
urgencia del 50 % si la cita es en menos de 48 h; recargo por zona.
Cancelación gratuita hasta 48 h antes, 50 % entre 48 y 24 h.

## 2. A quién va dirigido

- Personas con español de nivel **C1–C2** (se admite un B2 alto) y uno o
  varios idiomas más. Pueden hablar 3, 4 o más idiomas.
- **Perfil A — lengua materna extranjera** (ruso, inglés, ucraniano…), lleva
  años en España, habla bien español pero no está habituada al lenguaje de
  formularios, policía, sanidad o justicia.
- **Perfil B — lengua materna española** con otros idiomas aprendidos: conoce
  el español pero tampoco domina necesariamente el registro
  jurídico-administrativo, y le falta la terminología especializada en sus
  otros idiomas.

El curso es **español para fines específicos** + **mediación lingüística**:
reconocer el lenguaje, los documentos y las situaciones, y saber
explicárselo al cliente en su idioma sin añadir, quitar ni aconsejar.

## 3. Lengua del curso y glosarios

- Todo el curso está **en español** (de España), tuteando, claro y directo,
  para adultos de nivel C1. Nada de relleno.
- Cada unidad tiene un **glosario multilingüe** (`glosario.json`). La app
  mostrará a cada alumno solo las columnas de los idiomas que habla.
- Idiomas del glosario: `en`, `fr`, `de`, `nl`, `ru`, `uk` (los de la web).
  La estructura admite añadir más idiomas después; además, cada alumno tendrá
  una columna propia para idiomas no cubiertos.
- Traducciones: el **equivalente funcional** que usaría un profesional
  (traductor jurídico o sanitario) en ese idioma. Para instituciones
  españolas sin equivalente, se da una traducción descriptiva y se mantiene
  el nombre español entre paréntesis, p. ej. "Town Hall registry of
  residents (padrón municipal)". No inventar nombres oficiales extranjeros.
- Todas las entradas llevan `"revisado": false`: deberá revisarlas una
  persona nativa antes de publicar.

## 4. Estructura de cada unidad

Carpeta `content/formacion/NN-slug/` con estos archivos:

### `unidad.md`
Frontmatter YAML:

```yaml
---
unidad: "02"
titulo: "Extranjería"
horas_online: 1.5          # estimación realista para un C1
objetivos:
  - "…"
---
```

Secciones (en este orden, con títulos `##`):

1. **Para qué sirve esta unidad** — 2–4 líneas.
2. **El ámbito en pocas palabras** — instituciones, quién es quién, cómo se
   pide cita, qué suele pasar. Contexto de la Costa del Sol / Andalucía
   cuando aplique.
3. **Situaciones de acompañamiento** — 3–5 situaciones típicas con un cliente
   concreto (nombre ficticio, nacionalidad, necesidad).
4. **El lenguaje que vas a encontrar** — rasgos del registro, fórmulas fijas,
   verbos y expresiones típicas, abreviaturas y siglas, con su sentido
   práctico. Es el núcleo de la unidad.
5. **Documentos de la unidad** — qué es cada documento recreado en
   `documentos/`, cómo se lee y en qué fijarse (plazos, firmas, casillas
   críticas, consecuencias).
6. **Errores y malentendidos frecuentes** — falsos amigos, confusiones entre
   trámites, errores típicos del cliente extranjero.
7. **Cómo explicárselo al cliente** — ejemplos de reformulación en lenguaje
   llano (en español; el alumno lo trasladará a su idioma).
8. **Límites del acompañante en este ámbito** — qué no debe hacer (asesorar
   legal o médicamente, firmar por el cliente, interpretar en juicio como
   intérprete oficial, etc.) y cuándo derivar (abogado, intérprete jurado,
   trabajador social, 016…).
9. **Simulaciones** — 2–3 guiones de diálogo (funcionario/policía/médico ↔
   acompañante ↔ cliente) para practicar en la sesión en vivo.
10. **Pendiente de verificar** — lista de datos que no se han podido
    comprobar (normativa, plazos, importes, nombres de formularios) marcados
    con [No verificado], para revisión humana. Si todo está verificado, poner
    "Nada pendiente".

### `documentos/`
2–4 documentos recreados en Markdown (`NN-a-nombre.md`, `NN-b-nombre.md`…).

Normas obligatorias:
- Primera línea: `> **DOCUMENTO DE FORMACIÓN — SIN VALIDEZ OFICIAL** — Recreación didáctica de Costa Companion basada en [nombre del documento o modelo real].`
- Recrear la **estructura y el lenguaje** del documento real (casillas,
  apartados, fórmulas, pie de recursos, etc.), no su aspecto gráfico: sin
  escudos, logos, sellos, firmas, códigos de barras ni CSV de verificación.
- Datos personales **ficticios**. Identificadores evidentemente falsos y
  marcados: NIE `X-0000000-X (ficticio)`, DNI `00000000-X (ficticio)`,
  números de expediente `0000/0000 (ficticio)`, IBAN `ES00 0000 …
  (ficticio)`. Direcciones inventadas.
- Pueden ser formularios (para rellenar) o escritos que recibe el cliente
  (citación, requerimiento, resolución, informe médico…). Incluir al menos un
  formulario y al menos un escrito recibido por unidad cuando tenga sentido.

### `ejercicios.md`
6–10 actividades numeradas, variadas: comprensión de un documento, rellenar
un formulario con los datos de un caso, identificar plazos y consecuencias,
reformular en lenguaje llano, completar el glosario personal en sus idiomas,
detectar errores, preparar la simulación. Cada una con instrucciones claras y
tiempo estimado.

### `solucionario.md`
Respuestas y criterios de corrección de `ejercicios.md`, para la formadora.

### `glosario.json`
30–50 términos de la unidad. Formato exacto:

```json
{
  "unidad": "02",
  "terminos": [
    {
      "id": "tie",
      "es": "Tarjeta de Identidad de Extranjero (TIE)",
      "categoria": "documento",
      "definicion": "Explicación en español llano, 1–2 frases.",
      "ejemplo": "Frase real de uso en el ámbito.",
      "traducciones": {
        "en": "…", "fr": "…", "de": "…", "nl": "…", "ru": "…", "uk": "…"
      },
      "nota": "Falsos amigos, matices o advertencias (opcional, puede ser cadena vacía).",
      "revisado": false
    }
  ]
}
```

`categoria` ∈ `documento`, `institucion`, `tramite`, `formula`, `verbo`,
`sigla`, `concepto`, `persona`.
`id` en minúsculas con guiones bajos, único dentro de la unidad.

### `test.json`
10 preguntas de opción múltiple para el test de la unidad (aprobado: 8/10).

```json
{
  "unidad": "02",
  "preguntas": [
    {
      "id": "p1",
      "enunciado": "…",
      "opciones": ["…", "…", "…", "…"],
      "correcta": 0,
      "explicacion": "Por qué es la correcta."
    }
  ]
}
```

Preguntas prácticas (qué significa esta frase de un documento, qué plazo
tiene el cliente, qué debe hacer el acompañante en esta situación), no
memorísticas. Variar la posición de la respuesta correcta.

## 5. Exactitud

- La normativa española cambia. Comprueba en **www.boe.es** (accesible desde
  el entorno) lo que puedas: nombres de formularios, plazos, leyes vigentes.
  Otros sitios web probablemente estén bloqueados por la red.
- Lo que no puedas comprobar, no lo inventes: o lo formulas de forma general
  y segura, o lo marcas con [No verificado] en el texto y lo listas en
  "Pendiente de verificar".
- Nada de importes de tasas concretos salvo que estén comprobados.

## 6. Tono y ética

- Respeto al cliente, que puede ser mayor, estar enfermo, asustado o ser
  víctima de un delito.
- Confidencialidad y RGPD: los documentos médicos y de extranjería contienen
  datos sensibles.
- El acompañante **no es abogado, ni médico, ni intérprete jurado**: explica
  el lenguaje, no da consejo ni decide por el cliente.
