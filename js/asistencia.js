// Lista de alumnos de un grupo de taller, en PDF (A4 vertical), con el generador propio (pdf.js).
// Dos versiones (Vanesa, 4/12/2026):
//   - «completa»: para la asociación. Nombre, nº de socio, teléfono y el pago (importe, forma y fecha).
//   - «monitor»: para dar al monitor. Solo el nombre y si ha pagado (sin importes ni teléfonos).
// Vanesa (4/12/2026, noche): «más grande y sin las columnas esas de día»: letra grande, sin casillas por día.
// Función pura: recibe los datos ya preparados y devuelve los bytes del PDF (se prueba con `node --test`).
import { crearPdf, anchoTexto } from "./pdf.js";

const ANCHO = 210, ALTO = 297, MARGEN = 14;
const ALTO_FILA = 10, TAM = 12.5;
const ARRIBA_TABLA = 44; // la cabecera de la tabla empieza aquí (mm)

// Recorta un texto para que quepa en un ancho (mm), con «…» al final.
export const recortar = (texto, ancho, tam = TAM) => {
  let t = String(texto ?? "");
  if (anchoTexto(t, tam) <= ancho) return t;
  while (t && anchoTexto(t + "…", tam) > ancho) t = t.slice(0, -1);
  return t.trimEnd() + "…";
};

// Columnas de cada versión; ocupan todo el ancho de la hoja (182 mm). «tam»: letra de esa versión.
const COLUMNAS = {
  completa: [
    { titulo: "Nº", ancho: 10, valor: (a, n) => String(n + 1) },
    { titulo: "Nombre", ancho: 72, valor: (a) => a.nombre },
    { titulo: "Socio", ancho: 16, valor: (a) => String(a.numero ?? "") },
    { titulo: "Teléfono", ancho: 27, valor: (a) => a.telefono || "" },
    { titulo: "Pago", ancho: 57, valor: (a) => (a.pago ? `${a.pago.importe} · ${a.pago.forma} · ${a.pago.fecha}` : "SIN PAGAR") },
  ],
  monitor: [
    { titulo: "Nº", ancho: 12, valor: (a, n) => String(n + 1) },
    { titulo: "Nombre", ancho: 135, valor: (a) => a.nombre },
    { titulo: "¿Pagado?", ancho: 35, valor: (a) => (a.pago ? "Sí" : "NO") },
  ],
};
const TAMS = { completa: 11, monitor: 14 };

export const filasPorPagina = () => Math.floor((ALTO - MARGEN - ARRIBA_TABLA - ALTO_FILA - 8) / ALTO_FILA);

/**
 * datos: { titulo, lineas: [texto…] (horario, sala, monitor, periodo), alumnos: [{ nombre, numero, telefono, pago: { importe, forma, fecha } | null }], impreso }
 * version: "completa" | "monitor"
 */
export function pdfAsistencia(datos, version = "completa") {
  const columnas = COLUMNAS[version] || COLUMNAS.completa;
  const tam = TAMS[version] || TAM;
  const porPagina = filasPorPagina();
  const alumnos = datos.alumnos || [];
  const paginas = Math.max(1, Math.ceil(alumnos.length / porPagina));
  const doc = crearPdf({ ancho: ANCHO, alto: ALTO, titulo: `Lista de asistencia · ${datos.titulo}` });

  for (let pag = 0; pag < paginas; pag++) {
    doc.pagina();
    // Cabecera
    doc.texto(MARGEN, MARGEN + 7, recortar(datos.titulo, ANCHO - 2 * MARGEN - 45, 18), { tam: 18, negrita: true });
    doc.texto(ANCHO - MARGEN - 40, MARGEN + 6, version === "monitor" ? "Lista para el monitor" : "Lista completa", { tam: 9, gris: 0.35 });
    (datos.lineas || []).slice(0, 3).forEach((l, i) => doc.texto(MARGEN, MARGEN + 15 + i * 6, recortar(l, ANCHO - 2 * MARGEN, 12), { tam: 12, gris: 0.2 }));
    // Encabezados de la tabla
    let x = MARGEN;
    const yCab = ARRIBA_TABLA;
    for (const c of columnas) {
      doc.rect(x, yCab, c.ancho, ALTO_FILA, { grosor: 0.3 });
      doc.texto(x + 2, yCab + 6.8, c.titulo, { tam: 11, negrita: true });
      x += c.ancho;
    }
    // Filas
    const trozo = alumnos.slice(pag * porPagina, (pag + 1) * porPagina);
    trozo.forEach((a, i) => {
      const n = pag * porPagina + i;
      const y = yCab + ALTO_FILA * (i + 1);
      let cx = MARGEN;
      for (const c of columnas) {
        doc.rect(cx, y, c.ancho, ALTO_FILA, { grosor: 0.2, gris: 0.4 });
        const v = c.valor(a, n);
        const fuerte = (v === "SIN PAGAR" || v === "NO");
        doc.texto(cx + 2, y + 6.8, recortar(v, c.ancho - 4, tam), { tam, negrita: fuerte });
        cx += c.ancho;
      }
    });
    if (!alumnos.length) doc.texto(MARGEN, yCab + ALTO_FILA + 6, "No hay nadie apuntado en este grupo.", { tam: 12, gris: 0.35 });
    // Pie
    const pie = `${alumnos.length === 1 ? "1 persona" : alumnos.length + " personas"} · Impreso el ${datos.impreso || ""}` + (paginas > 1 ? ` · Página ${pag + 1} de ${paginas}` : "");
    doc.texto(MARGEN, ALTO - MARGEN + 4, pie, { tam: 9, gris: 0.4 });
  }
  return doc.generar();
}
