// PDF de las hojas de pegatinas: carnets, etiquetas de reparto y hoja de prueba (calibración).
// Funciones puras (sin Vue ni navegador): se prueban con `node --test`.
import { crearPdf, anchoTexto } from "./pdf.js";
import { posicionCasilla, totalCasillas } from "./etiquetas.js";

// Espacio que se deja dentro de cada pegatina (mm). A la izquierda más, como en los carnets de papel.
export const RELLENO = Object.freeze({ izquierda: 7, derecha: 3, arriba: 2.5, abajo: 2.5 });
export const TAM_MAXIMO = 12; // cuerpo de letra en puntos
export const TAM_MINIMO = 7;
const INTERLINEA = 1.2;
const PT_A_MM = 25.4 / 72;

// Busca el mayor cuerpo de letra (de medio en medio punto) con el que caben todas las líneas en la pegatina.
// Si ni con el mínimo cabe, devuelve el mínimo y cabe = false (hay que avisar).
export function ajustarTexto(lineas, ancho, alto, relleno = RELLENO) {
  const anchoUtil = ancho - relleno.izquierda - relleno.derecha;
  const altoUtil = alto - relleno.arriba - relleno.abajo;
  const lineasLimpias = lineas.map((l) => String(l ?? "").trim());
  const entra = (tam) => lineasLimpias.length * tam * INTERLINEA * PT_A_MM <= altoUtil + 1e-9
    && lineasLimpias.every((l) => anchoTexto(l, tam) <= anchoUtil + 1e-9);
  for (let tam = TAM_MAXIMO; tam >= TAM_MINIMO; tam -= 0.5) if (entra(tam)) return { tam, cabe: true };
  return { tam: TAM_MINIMO, cabe: false };
}

// Comprueba de antemano qué etiquetas no caben (para avisar ANTES de imprimir).
export const etiquetasQueNoCaben = (perfil, listaDeLineas) =>
  listaDeLineas.map((lineas, i) => ({ i, ...ajustarTexto(lineas, perfil.etiqueta.ancho, perfil.etiqueta.alto) })).filter((r) => !r.cabe).map((r) => r.i);

// Dibuja las líneas centradas en vertical dentro de la pegatina.
function dibujarEtiqueta(doc, p, lineas) {
  const { tam } = ajustarTexto(lineas, p.ancho, p.alto);
  const alto = tam * INTERLINEA * PT_A_MM;
  const arriba = p.y + (p.alto - lineas.length * alto) / 2;
  lineas.forEach((l, i) => doc.texto(p.x + RELLENO.izquierda, arriba + i * alto + tam * 0.85 * PT_A_MM, String(l ?? "").trim(), { tam }));
}

// etiquetas: [{ hoja, casilla, lineas: [..] }] (de repartirEnCasillas + el texto de cada una).
// Devuelve los bytes del PDF: una página por hoja, cada texto en su casilla.
export function pdfEtiquetas(perfil, etiquetas, { titulo = "Etiquetas" } = {}) {
  const doc = crearPdf({ ancho: perfil.pagina.ancho, alto: perfil.pagina.alto, titulo });
  const hojas = Math.max(1, ...etiquetas.map((e) => e.hoja));
  for (let h = 1; h <= hojas; h++) {
    doc.pagina();
    for (const e of etiquetas.filter((x) => x.hoja === h)) dibujarEtiqueta(doc, posicionCasilla(perfil, e.casilla), e.lineas);
  }
  return doc.generar();
}

// Hoja de prueba: se imprime en papel normal y se pone encima de una hoja de pegatinas a contraluz.
// Si las casillas no coinciden, se corrige el «ajuste fino» (X, Y) del perfil.
export function pdfCalibracion(perfil) {
  const { ancho, alto } = perfil.pagina;
  const doc = crearPdf({ ancho, alto, titulo: "Hoja de prueba de las etiquetas" });
  doc.pagina();
  for (let n = 1; n <= totalCasillas(perfil); n++) {
    const p = posicionCasilla(perfil, n);
    doc.rect(p.x, p.y, p.ancho, p.alto, { discontinua: true, gris: 0.35 });
    doc.texto(p.x + p.ancho / 2, p.y + p.alto / 2 + 2.5, String(n), { tam: 20, negrita: true, centrado: true, gris: 0.55 });
    doc.texto(p.x + RELLENO.izquierda, p.y + RELLENO.arriba + 3, "Aquí empieza el texto", { tam: 7, gris: 0.4 });
  }
  // Regla de 10 cm para comprobar que se ha impreso a tamaño real (100 %).
  const reglaY = Math.max(4, Math.min(perfil.margen.superior - 3, 8));
  const x0 = ancho / 2 - 50;
  doc.linea(x0, reglaY, x0 + 100, reglaY, { grosor: 0.3 });
  for (let i = 0; i <= 10; i++) doc.linea(x0 + i * 10, reglaY - (i % 5 === 0 ? 2 : 1), x0 + i * 10, reglaY, { grosor: 0.3 });
  doc.texto(x0 + 102, reglaY, "Debe medir 10 cm", { tam: 7 });
  const ultima = posicionCasilla(perfil, totalCasillas(perfil));
  const margenAbajo = alto - (ultima.y + ultima.alto);
  doc.texto(ancho / 2, margenAbajo >= 6 ? alto - margenAbajo / 2 + 1 : alto - 2, "Hoja de prueba: ponla encima de una hoja de pegatinas, a contraluz, y mira si las casillas coinciden.", { tam: 7, centrado: true });
  return doc.generar();
}
