import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CRITERIOS_SESION,
  corregirTest,
  eleccionDeterminista,
  evaluarSesion,
  faseCurso,
  normalizarPuntuaciones,
  tituloDesdeArchivo,
  UNIDADES,
  type PreguntaTest,
} from "../lib/formacion/logica";

const preguntas = (n: number): PreguntaTest[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `q${i}`,
    enunciado: "",
    opciones: ["a", "b", "c", "d"],
    correcta: i % 4,
    explicacion: "",
  }));

test("corregirTest: 8/10 aprueba, 7/10 no", () => {
  const ps = preguntas(10);
  const r8 = Object.fromEntries(ps.map((p, i) => [p.id, i < 8 ? p.correcta : (p.correcta + 1) % 4]));
  const r7 = Object.fromEntries(ps.map((p, i) => [p.id, i < 7 ? p.correcta : (p.correcta + 1) % 4]));
  assert.equal(corregirTest(ps, r8).aprobado, true);
  assert.equal(corregirTest(ps, r7).aprobado, false);
});

test("corregirTest: respuestas ausentes o fuera de rango son fallo", () => {
  const ps = preguntas(2);
  const r = corregirTest(ps, { q0: 7, q1: 1.5 as number });
  assert.equal(r.aciertos, 0);
  assert.deepEqual(r.detalle.map((d) => d.elegida), [null, null]);
});

test("corregirTest: el umbral se escala con el número de preguntas", () => {
  const ps = preguntas(5); // mínimo ceil(0.8*5)=4
  const r3 = Object.fromEntries(ps.map((p, i) => [p.id, i < 3 ? p.correcta : null]));
  const r4 = Object.fromEntries(ps.map((p, i) => [p.id, i < 4 ? p.correcta : null]));
  assert.equal(corregirTest(ps, r3).aprobado, false);
  assert.equal(corregirTest(ps, r4).aprobado, true);
});

const todas = (v: number) => Object.fromEntries(CRITERIOS_SESION.map((c) => [c.id, v]));

test("normalizarPuntuaciones valida 0–3 y criterios completos", () => {
  assert.ok(normalizarPuntuaciones(todas(2)));
  assert.equal(normalizarPuntuaciones({ ...todas(2), fidelidad: 4 }), null);
  const { limites: _omit, ...falta } = todas(2);
  assert.equal(normalizarPuntuaciones(falta), null);
  assert.equal(normalizarPuntuaciones({ ...todas(2), llano: "x" }), null);
});

test("evaluarSesion: 16/24 apta; 0 en fidelidad o límites suspende", () => {
  assert.deepEqual(evaluarSesion(normalizarPuntuaciones(todas(2))!), { total: 16, apta: true });
  assert.equal(evaluarSesion(normalizarPuntuaciones({ ...todas(2), llano: 1 })!).apta, false);
  assert.equal(evaluarSesion(normalizarPuntuaciones({ ...todas(3), fidelidad: 0 })!).apta, false);
  assert.equal(evaluarSesion(normalizarPuntuaciones({ ...todas(3), limites: 0 })!).apta, false);
});

test("faseCurso recorre el itinerario", () => {
  const base = { unidadesAprobadas: UNIDADES.length, sesionApta: true, evaluacionEnviada: false, evaluacionApta: null };
  assert.equal(faseCurso({ ...base, unidadesAprobadas: 3 }), "unidades");
  assert.equal(faseCurso({ ...base, sesionApta: null }), "sesion");
  assert.equal(faseCurso({ ...base, sesionApta: false }), "sesion");
  assert.equal(faseCurso(base), "evaluacion");
  assert.equal(faseCurso({ ...base, evaluacionEnviada: true }), "correccion");
  assert.equal(faseCurso({ ...base, evaluacionEnviada: true, evaluacionApta: false }), "evaluacion");
  assert.equal(faseCurso({ ...base, evaluacionEnviada: true, evaluacionApta: true }), "certificado");
});

test("eleccionDeterminista: estable por semilla, sin repetidos", () => {
  const items = Array.from({ length: 100 }, (_, i) => i);
  const a = eleccionDeterminista(items, 10, "alumno-1");
  assert.deepEqual(a, eleccionDeterminista(items, 10, "alumno-1"));
  assert.notDeepEqual(a, eleccionDeterminista(items, 10, "alumno-2"));
  assert.equal(new Set(a).size, 10);
});

test("tituloDesdeArchivo", () => {
  assert.equal(tituloDesdeArchivo("03-a-acta-denuncia-robo"), "Acta denuncia robo");
});

test("contenido: cada unidad tiene sus archivos y cada documento su PDF", () => {
  const raiz = path.join(process.cwd(), "content", "formacion");
  const dirs = fs.readdirSync(raiz).filter((d) => /^\d\d-/.test(d)).sort();
  assert.deepEqual(dirs.map((d) => d.slice(0, 2)), [...UNIDADES]);
  for (const d of dirs) {
    for (const f of ["unidad.md", "ejercicios.md", "solucionario.md", "glosario.json", "test.json"]) {
      assert.ok(fs.existsSync(path.join(raiz, d, f)), `${d}/${f}`);
    }
    const t = JSON.parse(fs.readFileSync(path.join(raiz, d, "test.json"), "utf8"));
    assert.equal(t.preguntas.length, 10, `${d} test`);
    for (const f of fs.readdirSync(path.join(raiz, d, "documentos"))) {
      assert.ok(fs.existsSync(path.join(raiz, "pdf", f.replace(/\.md$/, ".pdf"))), `PDF de ${f}`);
    }
    assert.ok(fs.existsSync(path.join(raiz, "pdf", `${d.slice(0, 2)}-ejercicios.pdf`)), `ejercicios ${d}`);
  }
});

test("muestra pública: sin notas internas ni puntos sin verificar", () => {
  const dir = path.join(process.cwd(), "content", "formacion", "muestra");
  const docs = fs.readdirSync(path.join(dir, "documentos"));
  assert.equal(docs.length, 4);
  for (const f of ["leccion.md", ...docs.map((d) => `documentos/${d}`)]) {
    if (f !== "leccion.md") {
      const pdf = path.join(process.cwd(), "public", "muestra", path.basename(f, ".md") + ".pdf");
      assert.ok(fs.existsSync(pdf), `PDF de ${f}`);
    }
    const s = fs.readFileSync(path.join(dir, f), "utf8");
    assert.doesNotMatch(s, /No\s+verificado|Pendiente de verificar|formadora|ejercicios\.md|Puntos de\s+observación|solucionario/i, f);
  }
});
