// Exportar listas a un fichero que abre Excel o LibreOffice (CSV con «;» y BOM, como espera Excel en español).
// Funciones puras salvo «descargar»: se prueban con node --test.

/** Una celda de CSV: entre comillas, y si empieza por = + - @ se le antepone un apóstrofo
 *  para que la hoja de cálculo no la ejecute como fórmula. */
export const celdaCsv = (v) => {
  let t = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return `"${t.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
};

/** filas: array de arrays (la primera, la cabecera). */
export const textoCsv = (filas) => "﻿" + filas.map((f) => f.map(celdaCsv).join(";")).join("\r\n") + "\r\n";

/** Nombre del fichero: Qué_Quién_Fecha.csv, sin caracteres que den problemas en Windows. */
export const nombreExportacion = (que, quien, fecha, extension = "csv") => {
  const limpio = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9ñÑ]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return [limpio(que), limpio(quien) || "Todos", fecha].join("_") + "." + extension;
};

/** Descarga el texto como fichero (solo en el navegador). */
export const descargar = (nombre, texto, tipo = "text/csv;charset=utf-8") => {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Abre el PDF en una pestaña nueva para imprimirlo; si el navegador no deja (iPhone instalado, bloqueos), lo descarga. */
export const abrirPdf = (bytes, nombre) => {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const ventana = window.open(url, "_blank");
  if (!ventana) descargar(nombre, bytes, "application/pdf");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
