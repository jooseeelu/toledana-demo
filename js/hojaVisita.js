// Hoja de una visita guiada, en PDF (A4 vertical), para llevarla el día de la visita.
// Arriba, los datos (día, hora, punto de encuentro, guías, precio) y cuántos van. Después, las apuntadas
// (nombre con sus acompañantes, nº de socio, teléfono, personas, si ha pagado, si se le avisó y una casilla
// para marcar si ha venido) y, al final, la lista de espera.
// Vanesa (13/12/2026): «Nombre» en vez de «Quién va»; los nombres enteros, sin cortar (si no caben, la fila
// crece); y algo de color, muy suave para que en blanco y negro apenas se note.
// Función pura: recibe los datos ya preparados y devuelve los bytes del PDF (se prueba con `node --test`).
import { crearPdf } from "./pdf.js";
import { recortar } from "./asistencia.js";
import { partirEnLineas } from "./recibi.js";

const ANCHO = 210, ALTO = 297, MARGEN = 12;
const ALTO_FILA = 7.5, ALTO_LINEA = 4.2, TAM = 9;
const ARRIBA_TABLA = 52, ABAJO = ALTO - MARGEN - 6; // la tabla no pasa de aquí (debajo va el pie)

// Colores suaves (r, g, b de 0 a 1)
const VERDE_CLARO = [0.89, 0.94, 0.91], ROJO_CLARO = [0.99, 0.9, 0.89], AMBAR_CLARO = [0.99, 0.95, 0.86];

const COLUMNAS = [
  { titulo: "Nº", ancho: 8, valor: (r, n) => String(n) },
  { titulo: "Nombre", ancho: 70, valor: (r) => r.quienes, partir: true },
  { titulo: "Socio", ancho: 13, valor: (r) => String(r.numero ?? "") },
  { titulo: "Teléfono", ancho: 24, valor: (r) => r.telefono || "" },
  { titulo: "Pers.", ancho: 10, valor: (r) => String(r.personas || 1) },
  { titulo: "Pago", ancho: 22, valor: (r) => r.pago, partir: true },
  { titulo: "Avisada", ancho: 24, valor: (r) => r.avisada || "" },
  { titulo: "¿Vino?", ancho: 15, valor: () => "" },
];
const ANCHO_TABLA = COLUMNAS.reduce((s, c) => s + c.ancho, 0);

/** Cuántas filas de una línea caben en una página (para las pruebas). */
export const filasPorPaginaVisita = () => Math.floor((ABAJO - ARRIBA_TABLA - ALTO_FILA) / ALTO_FILA);

/** Líneas de cada celda y alto de la fila: el nombre se parte en varias líneas en lugar de cortarse. */
const prepararFila = (r) => {
  const celdas = COLUMNAS.map((c) => {
    const v = c.valor(r, r.n);
    return c.partir ? partirEnLineas(v, c.ancho - 2.6, TAM).map((l) => recortar(l, c.ancho - 2.6, TAM)) : [recortar(v, c.ancho - 2.6, TAM)];
  });
  const lineas = Math.max(1, ...celdas.map((l) => l.length));
  return { ...r, celdas, alto: Math.max(ALTO_FILA, lineas * ALTO_LINEA + 3.3) };
};

/**
 * datos: { titulo, lineas: [texto…], resumen: texto, apuntadas: [fila], espera: [fila], impreso }
 * fila: { quienes, numero, telefono, personas, pago: "Pagado 6 €" | "Señal 50 € Faltan 195 €" | "SIN PAGAR" | "No fue", avisada: "03/12 10:30" }
 */
export function pdfHojaVisita(datos) {
  // Todo en una sola lista: las apuntadas y, si hay, un rótulo y la lista de espera (numerada aparte).
  const filas = (datos.apuntadas || []).map((r, i) => prepararFila({ ...r, n: i + 1 }));
  if ((datos.espera || []).length) {
    filas.push({ rotulo: `Lista de espera (${datos.espera.length})`, alto: ALTO_FILA });
    datos.espera.forEach((r, i) => filas.push(prepararFila({ ...r, n: i + 1, pago: "En espera", espera: true })));
  }
  // Reparto en páginas según el alto de cada fila
  const paginas = [[]];
  let y = ARRIBA_TABLA + ALTO_FILA;
  for (const f of filas) {
    if (y + f.alto > ABAJO && paginas.at(-1).length) { paginas.push([]); y = ARRIBA_TABLA + ALTO_FILA; }
    paginas.at(-1).push(f);
    y += f.alto;
  }
  const doc = crearPdf({ ancho: ANCHO, alto: ALTO, titulo: `Hoja de la visita · ${datos.titulo}` });

  const cabeceraTabla = (yc) => {
    doc.fondo(MARGEN, yc, ANCHO_TABLA, ALTO_FILA, { color: VERDE_CLARO });
    let x = MARGEN;
    for (const c of COLUMNAS) {
      doc.rect(x, yc, c.ancho, ALTO_FILA, { grosor: 0.3 });
      doc.texto(x + 1.3, yc + 5.2, c.titulo, { tam: 8, negrita: true });
      x += c.ancho;
    }
  };

  paginas.forEach((lista, pag) => {
    doc.pagina();
    doc.texto(MARGEN, MARGEN + 6, recortar(datos.titulo, ANCHO - 2 * MARGEN, 15), { tam: 15, negrita: true });
    (datos.lineas || []).slice(0, 4).forEach((l, i) => doc.texto(MARGEN, MARGEN + 13 + i * 5, recortar(l, ANCHO - 2 * MARGEN, 10), { tam: 10, gris: 0.2 }));
    if (datos.resumen) doc.texto(MARGEN, MARGEN + 35, recortar(datos.resumen, ANCHO - 2 * MARGEN, 10), { tam: 10, negrita: true });
    cabeceraTabla(ARRIBA_TABLA);

    let yf = ARRIBA_TABLA + ALTO_FILA;
    for (const r of lista) {
      if (r.rotulo) {
        doc.fondo(MARGEN, yf + 1, ANCHO_TABLA, ALTO_FILA - 1, { color: AMBAR_CLARO });
        doc.texto(MARGEN + 1.3, yf + 5.6, r.rotulo, { tam: 10, negrita: true });
        yf += r.alto;
        continue;
      }
      let x = MARGEN;
      COLUMNAS.forEach((c, k) => {
        // La casilla del pago lleva un fondo suave: verde si ha pagado, rosa si no; la espera, ámbar.
        const pago = c.titulo === "Pago";
        if (pago) doc.fondo(x, yf, c.ancho, r.alto, { color: r.espera ? AMBAR_CLARO : r.pago === "SIN PAGAR" ? ROJO_CLARO : String(r.pago).startsWith("Pagado") ? VERDE_CLARO : String(r.pago).startsWith("Señal") ? AMBAR_CLARO : [1, 1, 1] });
        doc.rect(x, yf, c.ancho, r.alto, { grosor: 0.2, gris: 0.4 });
        r.celdas[k].forEach((l, i) => doc.texto(x + 1.3, yf + 5.2 + i * ALTO_LINEA, l, { tam: TAM, negrita: pago && r.pago === "SIN PAGAR" }));
        x += c.ancho;
      });
      yf += r.alto;
    }
    if (!filas.length) doc.texto(MARGEN, ARRIBA_TABLA + ALTO_FILA + 6, "Todavía no hay nadie apuntado.", { tam: 10, gris: 0.35 });
    const pie = `Impreso el ${datos.impreso || ""}` + (paginas.length > 1 ? ` · Página ${pag + 1} de ${paginas.length}` : "");
    doc.texto(MARGEN, ALTO - MARGEN + 4, pie, { tam: 8, gris: 0.4 });
  });
  return doc.generar();
}
