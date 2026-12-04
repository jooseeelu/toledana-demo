// Cálculo de posiciones en la hoja de pegatinas. Todo en milímetros.
// Funciones puras (sin Vue ni navegador) para poder probarlas con `node --test`.

// Perfil por defecto: hoja de la asociación, ref. 20895 (A4, 2 columnas × 11 filas de 105 × 25 mm, sin huecos).
// Márgenes deducidos de las medidas; se afinan con «ajuste» tras imprimir una hoja de prueba.
export const PERFIL_PROVISIONAL = Object.freeze({
  id: "a4-2x11",
  nombre: "Ref. 20895 · 105 × 25 mm (22 por hoja A4)",
  pagina: { ancho: 210, alto: 297 },
  columnas: 2,
  filas: 11,
  etiqueta: { ancho: 105, alto: 25 },
  margen: { superior: 11, izquierdo: 0 }, // 297 − 11 × 25 = 22 mm → 11 arriba y 11 abajo; 2 × 105 = 210 → sin margen lateral
  hueco: { columnas: 0, filas: 0 },
  ajuste: { x: 0, y: 0 }, // calibración fina de cada impresora
  orden: "columnas", // confirmado: se cuenta hacia abajo por la izquierda (1 a 11) y luego la derecha (12 a 22). «filas» = 1 y 2 en la primera fila
});

export const totalCasillas = (perfil) => perfil.columnas * perfil.filas;

// Casilla (empezando en 1) → columna y fila (empezando en 1).
export function columnaFila(perfil, casilla) {
  const total = totalCasillas(perfil);
  if (!Number.isInteger(casilla) || casilla < 1 || casilla > total) {
    throw new RangeError(`La casilla debe ser un número entre 1 y ${total}`);
  }
  const i = casilla - 1;
  if (perfil.orden === "columnas") return { columna: Math.floor(i / perfil.filas) + 1, fila: (i % perfil.filas) + 1 };
  return { columna: (i % perfil.columnas) + 1, fila: Math.floor(i / perfil.columnas) + 1 };
}

// Casilla → esquina superior izquierda (x, y) y tamaño de la etiqueta, en mm desde la esquina de la página.
export function posicionCasilla(perfil, casilla) {
  const { columna, fila } = columnaFila(perfil, casilla);
  const x = perfil.margen.izquierdo + (columna - 1) * (perfil.etiqueta.ancho + perfil.hueco.columnas) + perfil.ajuste.x;
  const y = perfil.margen.superior + (fila - 1) * (perfil.etiqueta.alto + perfil.hueco.filas) + perfil.ajuste.y;
  return { x: redondear(x), y: redondear(y), ancho: perfil.etiqueta.ancho, alto: perfil.etiqueta.alto, columna, fila };
}

// Reparte `cantidad` etiquetas a partir de la casilla `inicio`, saltando las ya usadas.
// Lo que no cabe sigue en hojas nuevas (enteras). Devuelve [{ hoja, casilla }] con hoja empezando en 1.
export function repartirEnCasillas(perfil, usadas, inicio, cantidad) {
  const total = totalCasillas(perfil);
  const ocupadas = new Set(usadas);
  const resultado = [];
  for (let c = Math.max(1, inicio); c <= total && resultado.length < cantidad; c++) {
    if (!ocupadas.has(c)) resultado.push({ hoja: 1, casilla: c });
  }
  let hoja = 2;
  while (resultado.length < cantidad) {
    for (let c = 1; c <= total && resultado.length < cantidad; c++) resultado.push({ hoja, casilla: c });
    hoja++;
  }
  return resultado;
}

// Primera casilla libre de la hoja en curso (o null si está llena).
export function primeraLibre(perfil, usadas) {
  const ocupadas = new Set(usadas);
  for (let c = 1; c <= totalCasillas(perfil); c++) if (!ocupadas.has(c)) return c;
  return null;
}

const redondear = (n) => Math.round(n * 1000) / 1000;

// Comprueba unas medidas antes de guardarlas. Devuelve la lista de problemas (vacía si están bien).
export function erroresPerfil(p) {
  const e = [];
  const n = (v) => typeof v === "number" && Number.isFinite(v);
  if (!Number.isInteger(p.columnas) || p.columnas < 1 || p.columnas > 6) e.push("Las columnas deben ser un número entero entre 1 y 6.");
  if (!Number.isInteger(p.filas) || p.filas < 1 || p.filas > 30) e.push("Las filas deben ser un número entero entre 1 y 30.");
  if (!n(p.etiqueta?.ancho) || p.etiqueta.ancho < 20 || !n(p.etiqueta?.alto) || p.etiqueta.alto < 10) e.push("La etiqueta debe medir al menos 20 mm de ancho y 10 mm de alto.");
  for (const v of [p.margen?.superior, p.margen?.izquierdo, p.hueco?.columnas, p.hueco?.filas]) if (!n(v) || v < 0) { e.push("Los márgenes y huecos no pueden ser negativos ni quedar vacíos."); break; }
  if (!n(p.ajuste?.x) || !n(p.ajuste?.y) || Math.abs(p.ajuste.x) > 10 || Math.abs(p.ajuste.y) > 10) e.push("El ajuste fino debe estar entre −10 y 10 mm.");
  if (!e.length) {
    const ancho = p.margen.izquierdo + p.columnas * p.etiqueta.ancho + (p.columnas - 1) * p.hueco.columnas;
    const alto = p.margen.superior + p.filas * p.etiqueta.alto + (p.filas - 1) * p.hueco.filas;
    if (ancho > p.pagina.ancho + 0.01 || alto > p.pagina.alto + 0.01) e.push(`Con estas medidas las etiquetas no caben en la hoja (${Math.round(ancho)} × ${Math.round(alto)} mm en un papel de ${p.pagina.ancho} × ${p.pagina.alto} mm).`);
  }
  return e;
}
