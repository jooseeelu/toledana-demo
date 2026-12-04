// Hoja de una visita guiada, en PDF (A4 vertical), para llevarla el día de la visita.
// Arriba, los datos (día, hora, punto de encuentro, guías, precio) y cuántos van. Después, las apuntadas
// (quién va con sus acompañantes, nº de socio, teléfono, personas, si ha pagado, si se le avisó y una casilla
// para marcar si ha venido) y, al final, la lista de espera.
// Función pura: recibe los datos ya preparados y devuelve los bytes del PDF (se prueba con `node --test`).
import { crearPdf } from "./pdf.js";
import { recortar } from "./asistencia.js";

const ANCHO = 210, ALTO = 297, MARGEN = 12;
const ALTO_FILA = 7.5, TAM = 9;
const ARRIBA_TABLA = 52;

const COLUMNAS = [
  { titulo: "Nº", ancho: 8, valor: (r, n) => String(n) },
  { titulo: "Quién va", ancho: 70, valor: (r) => r.quienes },
  { titulo: "Socio", ancho: 13, valor: (r) => String(r.numero ?? "") },
  { titulo: "Teléfono", ancho: 24, valor: (r) => r.telefono || "" },
  { titulo: "Pers.", ancho: 10, valor: (r) => String(r.personas || 1) },
  { titulo: "Pago", ancho: 22, valor: (r) => r.pago },
  { titulo: "Avisada", ancho: 24, valor: (r) => r.avisada || "" },
  { titulo: "¿Vino?", ancho: 15, valor: () => "" },
];

export const filasPorPaginaVisita = () => Math.floor((ALTO - MARGEN - ARRIBA_TABLA - ALTO_FILA - 8) / ALTO_FILA);

/**
 * datos: { titulo, lineas: [texto…], resumen: texto, apuntadas: [fila], espera: [fila], impreso }
 * fila: { quienes, numero, telefono, personas, pago: "Pagado" | "SIN PAGAR" | "No fue", avisada: "03/12 10:30" }
 */
export function pdfHojaVisita(datos) {
  // Todo en una sola lista: las apuntadas y, si hay, un rótulo y la lista de espera (numerada aparte).
  const filas = (datos.apuntadas || []).map((r, i) => ({ ...r, n: i + 1 }));
  if ((datos.espera || []).length) {
    filas.push({ rotulo: `Lista de espera (${datos.espera.length})` });
    datos.espera.forEach((r, i) => filas.push({ ...r, n: i + 1, pago: "En espera" }));
  }
  const porPagina = filasPorPaginaVisita();
  const paginas = Math.max(1, Math.ceil(filas.length / porPagina));
  const doc = crearPdf({ ancho: ANCHO, alto: ALTO, titulo: `Hoja de la visita · ${datos.titulo}` });

  const cabeceraTabla = (y) => {
    let x = MARGEN;
    for (const c of COLUMNAS) {
      doc.rect(x, y, c.ancho, ALTO_FILA, { grosor: 0.3 });
      doc.texto(x + 1.3, y + 5.2, c.titulo, { tam: 8, negrita: true });
      x += c.ancho;
    }
  };

  for (let pag = 0; pag < paginas; pag++) {
    doc.pagina();
    doc.texto(MARGEN, MARGEN + 6, recortar(datos.titulo, ANCHO - 2 * MARGEN, 15), { tam: 15, negrita: true });
    (datos.lineas || []).slice(0, 4).forEach((l, i) => doc.texto(MARGEN, MARGEN + 13 + i * 5, recortar(l, ANCHO - 2 * MARGEN, 10), { tam: 10, gris: 0.2 }));
    if (datos.resumen) doc.texto(MARGEN, MARGEN + 35, recortar(datos.resumen, ANCHO - 2 * MARGEN, 10), { tam: 10, negrita: true });
    cabeceraTabla(ARRIBA_TABLA);

    filas.slice(pag * porPagina, (pag + 1) * porPagina).forEach((r, i) => {
      const y = ARRIBA_TABLA + ALTO_FILA * (i + 1);
      if (r.rotulo) {
        doc.texto(MARGEN + 1, y + 5.4, r.rotulo, { tam: 10, negrita: true });
        return;
      }
      let x = MARGEN;
      for (const c of COLUMNAS) {
        doc.rect(x, y, c.ancho, ALTO_FILA, { grosor: 0.2, gris: 0.4 });
        const v = c.valor(r, r.n);
        doc.texto(x + 1.3, y + 5.2, recortar(v, c.ancho - 2.6, TAM), { tam: TAM, negrita: v === "SIN PAGAR" });
        x += c.ancho;
      }
    });
    if (!filas.length) doc.texto(MARGEN, ARRIBA_TABLA + ALTO_FILA + 6, "Todavía no hay nadie apuntado.", { tam: 10, gris: 0.35 });
    const pie = `Impreso el ${datos.impreso || ""}` + (paginas > 1 ? ` · Página ${pag + 1} de ${paginas}` : "");
    doc.texto(MARGEN, ALTO - MARGEN + 4, pie, { tam: 8, gris: 0.4 });
  }
  return doc.generar();
}
