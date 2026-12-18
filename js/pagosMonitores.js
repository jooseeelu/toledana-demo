// Cuentas de los pagos a monitores (Vanesa, 13/12/2026): qué meses le faltan por pagar a cada monitor
// («hay monitores que un mes no cobran y luego cobran dos meses de golpe») y cuánto se ha pagado por meses.
// Funciones puras, sin dependencias (se prueban con `node --test`).

const mesClave = (a, m) => `${a}-${String(m).padStart(2, "0")}`;

/**
 * Meses del curso que ya tocaría haber pagado, de octubre al último mes debido. Se paga a primeros de mes
 * el anterior: hasta el día 15 se debe hasta el mes anterior; desde el 16, también el que está en curso.
 * El curso va de octubre a mayo; de junio a septiembre se mira el curso que acaba de terminar.
 * hoy: "2026-12-13" → ["2026-10", "2026-11"].
 */
export const mesesDebidos = (hoy) => {
  const a = Number(hoy.slice(0, 4)), m = Number(hoy.slice(5, 7)), d = Number(hoy.slice(8, 10));
  const inicio = m >= 10 ? a : a - 1; // año en que empezó el curso
  // Último mes debido
  let ua = a, um = m;
  if (d <= 15) { um -= 1; if (um === 0) { um = 12; ua -= 1; } }
  if (mesClave(ua, um) < mesClave(inicio, 10)) return []; // a primeros de octubre aún no se debe nada
  if (um >= 6 && um <= 9) { ua = inicio + 1; um = 5; } // verano: hasta mayo
  const fin = mesClave(ua, um);
  const meses = [];
  for (let ya = inicio, mm = 10; mesClave(ya, mm) <= fin; mm === 12 ? (ya++, mm = 1) : mm++) {
    if (mm >= 6 && mm <= 9) break;
    meses.push(mesClave(ya, mm));
  }
  return meses;
};

/**
 * Lo que le falta por pagar a un monitor: [{ mes, talleres: [id…] }]. «talleres» vacío = ese mes no tiene ningún pago.
 * Si a un monitor se le paga cada taller por separado (algún pago lleva ese taller), cada taller cuenta aparte;
 * un pago sin taller vale por todos sus talleres. Los anulados no cuentan.
 */
export const faltasDe = (pagos, debidos) => {
  const validos = pagos.filter((p) => !p.anulado && p.mes);
  const separados = [...new Set(validos.map((p) => p.taller).filter(Boolean))];
  const faltas = [];
  for (const mes of debidos) {
    const delMes = validos.filter((p) => p.mes === mes);
    if (!delMes.length) { faltas.push({ mes, talleres: [] }); continue; }
    if (delMes.some((p) => !p.taller)) continue;
    const talleres = separados.filter((t) => !delMes.some((p) => p.taller === t));
    if (talleres.length) faltas.push({ mes, talleres });
  }
  return faltas;
};
/** «noviembre (Zumba), diciembre»: para mostrarlo. nombreTaller: id → nombre. */
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const textoFaltas = (faltas, nombreTaller = (t) => t) =>
  faltas.map((f) => MESES[Number(f.mes.slice(5, 7)) - 1] + (f.talleres.length ? ` (${f.talleres.map(nombreTaller).join(", ")})` : "")).join(", ");
/** Meses (de los debidos) en los que falta algo por pagar. */
export const mesesSinPagar = (pagos, debidos) => faltasDe(pagos, debidos).map((f) => f.mes);

/**
 * Pagos ya apuntados de ese mes y ese taller, para avisar antes de pagar dos veces (Vanesa, 18/12/2026).
 * Un pago sin taller vale por todos; y si se va a pagar «todos», cuenta cualquiera de ese mes.
 */
export const pagosRepetidos = (pagos, { mes, taller }) => pagos.filter((p) => !p.anulado && mes && p.mes === mes && (!taller || !p.taller || p.taller === taller));

/** Lo pagado a todos los monitores en un año, por el mes que se paga: { meses: [{ mes, total, cuantos }], total }. */
export const totalesPorMes = (pagos, anio) => {
  const porMes = new Map();
  let total = 0;
  for (const p of pagos) {
    if (p.anulado || !String(p.mes || "").startsWith(anio + "-")) continue;
    const c = Math.round((Number(p.importe) || 0) * 100);
    const x = porMes.get(p.mes) || { mes: p.mes, centimos: 0, cuantos: 0 };
    x.centimos += c; x.cuantos++; total += c;
    porMes.set(p.mes, x);
  }
  return { meses: [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes)).map(({ mes, centimos, cuantos }) => ({ mes, total: centimos / 100, cuantos })), total: total / 100 };
};

/** Años que tienen algún pago (por el mes que se paga), el más reciente primero. */
export const aniosConPagos = (pagos) => [...new Set(pagos.filter((p) => !p.anulado && p.mes).map((p) => Number(p.mes.slice(0, 4))))].sort((a, b) => b - a);
