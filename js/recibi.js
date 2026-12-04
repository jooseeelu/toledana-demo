// «Recibí» de un pago a un monitor, en PDF (A4 con dos ejemplares: para la asociación y para el monitor).
// El monitor lo firma al cobrar. Funciones puras (se prueban con `node --test`): importe en letra y el PDF.
import { crearPdf, anchoTexto } from "./pdf.js";

const UNIDADES = ["", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
const DIEZ_A_DIECINUEVE = ["diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve"];
const VEINTIS = ["veinte", "veintiún", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

// 0–999 en letra, con «un» apocopado (va delante de «euros» o de «mil»).
function hastaMil(n) {
  if (n === 0) return "";
  if (n === 100) return "cien";
  const c = Math.floor(n / 100), r = n % 100;
  const partes = [];
  if (c) partes.push(CENTENAS[c]);
  if (r >= 30) partes.push(DECENAS[Math.floor(r / 10)] + (r % 10 ? " y " + UNIDADES[r % 10] : ""));
  else if (r >= 20) partes.push(VEINTIS[r - 20]);
  else if (r >= 10) partes.push(DIEZ_A_DIECINUEVE[r - 10]);
  else if (r) partes.push(UNIDADES[r]);
  return partes.join(" ");
}

/** Número entero (0–999 999) en letra: 1 → «un», 21 → «veintiún», 1000 → «mil», 2500 → «dos mil quinientos». */
export function enteroEnLetras(n) {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "cero";
  const miles = Math.floor(n / 1000), resto = n % 1000;
  const partes = [];
  if (miles === 1) partes.push("mil");
  else if (miles > 1) partes.push(hastaMil(miles) + " mil");
  if (resto) partes.push(hastaMil(resto));
  return partes.join(" ");
}

/** Importe en euros en letra: 240.5 → «doscientos cuarenta euros con cincuenta céntimos». */
export function eurosEnLetras(importe) {
  const centimos = Math.round(Number(importe) * 100);
  const e = Math.floor(centimos / 100), c = centimos % 100;
  const texto = `${enteroEnLetras(e)} ${e === 1 ? "euro" : "euros"}`;
  return c ? `${texto} con ${enteroEnLetras(c)} ${c === 1 ? "céntimo" : "céntimos"}` : texto;
}

/** Parte un texto en líneas que quepan en un ancho (mm) con un cuerpo de letra (pt). */
export function partirEnLineas(texto, ancho, tam) {
  const lineas = [];
  let actual = "";
  for (const palabra of String(texto).split(/\s+/).filter(Boolean)) {
    const prueba = actual ? actual + " " + palabra : palabra;
    if (actual && anchoTexto(prueba, tam) > ancho) { lineas.push(actual); actual = palabra; } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const fechaLarga = (iso) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
const importeCorto = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",")) + " €";

/**
 * datos: { monitor, importe, forma: "efectivo" | "transferencia" | "bizum", fecha: "2026-11-02", concepto: "monitor del taller de Pilates, mes de octubre de 2026" }
 * Devuelve los bytes del PDF.
 */
export function pdfRecibi(datos) {
  const ANCHO = 210, ALTO = 297, M = 18, TAM = 11.5, INTER = 6.4;
  const doc = crearPdf({ ancho: ANCHO, alto: ALTO, titulo: `Recibí · ${datos.monitor}` });
  doc.pagina();
  const forma = { transferencia: "por transferencia", bizum: "por Bizum" }[datos.forma] || "en efectivo";
  const parrafo = `Yo, ${datos.monitor}, con DNI ____________________, he recibido de la Asociación de Vecinos Barrio de La Toledana (Ávila) la cantidad de ${importeCorto(datos.importe)} (${eurosEnLetras(datos.importe)}), pagada ${forma}, en concepto de ${datos.concepto}.`;
  const lineas = partirEnLineas(parrafo, ANCHO - 2 * M, TAM);

  [0, ALTO / 2].forEach((arriba, i) => {
    doc.texto(M, arriba + M + 6, "RECIBÍ", { tam: 18, negrita: true });
    doc.texto(ANCHO - M - 52, arriba + M + 5, i === 0 ? "Ejemplar para la asociación" : "Ejemplar para el monitor", { tam: 9, gris: 0.4 });
    doc.texto(M, arriba + M + 14, `Importe: ${importeCorto(datos.importe)}`, { tam: 12, negrita: true });
    lineas.forEach((l, n) => doc.texto(M, arriba + M + 26 + n * INTER, l, { tam: TAM }));
    const y = arriba + M + 26 + lineas.length * INTER + 6;
    doc.texto(M, y, `En Ávila, a ${fechaLarga(datos.fecha)}.`, { tam: TAM });
    const yFirma = y + 30;
    doc.linea(M, yFirma, M + 75, yFirma, { grosor: 0.3 });
    doc.texto(M, yFirma + 5, "Firma del monitor", { tam: 9, gris: 0.35 });
    doc.linea(ANCHO - M - 75, yFirma, ANCHO - M, yFirma, { grosor: 0.3 });
    doc.texto(ANCHO - M - 75, yFirma + 5, "Por la asociación", { tam: 9, gris: 0.35 });
  });
  // Línea de corte entre los dos ejemplares
  doc.linea(8, ALTO / 2, ANCHO - 8, ALTO / 2, { grosor: 0.2, gris: 0.6 });
  doc.texto(ANCHO / 2, ALTO / 2 - 1.5, "cortar por aquí", { tam: 7, gris: 0.6, centrado: true });
  return doc.generar();
}
