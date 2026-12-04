// Pago proporcional de un taller cuando alguien entra con el cuatrimestre empezado (Vanesa, 4/12/2026).
//
// Cuatrimestres: octubre–enero y febrero–mayo (4 meses). Cuota mensual = precio del cuatrimestre ÷ 4 (60 € → 15 €).
// Del mes en que entra se paga solo la parte de los días que le quedan (regla de tres):
//   días que le quedan = días del mes − día en que entra + 1   (el día en que entra también cuenta)
//   parte del mes      = cuota mensual × días que le quedan ÷ días del mes
// y los meses que faltan hasta el final del cuatrimestre, enteros.
// Ejemplo: 15 €/mes, entra el 20 de un mes de 30 días → 11 días → 15 × 11 ÷ 30 = 5,50 €.
// Función pura: se prueba con `node --test`.

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const redondear = (x) => Math.round(x * 100) / 100;
const eur = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",")) + " €";

/** Último mes del cuatrimestre al que pertenece un mes (1–12), o null si es verano (junio–septiembre). */
export const finDeCuatrimestre = (mes) => (mes >= 10 || mes === 1 ? 1 : mes >= 2 && mes <= 5 ? 5 : null);

/**
 * precio: lo que cuesta el cuatrimestre entero; fecha: «AAAA-MM-DD», el día en que empieza a ir.
 * Devuelve { importe, completo, mensual, dias, diasMes, parteMes, mesesEnteros, lineas: [texto…] }.
 */
export function importeProporcional(precio, fecha) {
  const [a, m, d] = String(fecha || "").split("-").map(Number);
  if (!a || !m || !d || !(precio >= 0)) return null;
  const fin = finDeCuatrimestre(m);
  if (fin === null) return { importe: precio, completo: true, lineas: ["Entra antes de que empiece el cuatrimestre: paga el precio entero."] };
  const mensual = precio / 4;
  const diasMes = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const dias = diasMes - d + 1;
  const parteMes = redondear((mensual * dias) / diasMes);
  const mesesEnteros = fin === 1 ? (m === 1 ? 0 : 12 - m + 1) : fin - m;
  const importe = redondear(parteMes + mesesEnteros * mensual);
  const lineas = [
    d === 1 ? `${MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)}: entero, ${eur(parteMes)}`
      : `${MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)}: ${eur(redondear(mensual))} × ${dias} días ÷ ${diasMes} = ${eur(parteMes)}`,
  ];
  if (mesesEnteros) lineas.push(`${mesesEnteros === 1 ? "1 mes entero" : mesesEnteros + " meses enteros"} (hasta ${MESES[fin - 1]}): ${mesesEnteros} × ${eur(redondear(mensual))} = ${eur(redondear(mesesEnteros * mensual))}`);
  return { importe, completo: importe >= precio, mensual, dias, diasMes, parteMes, mesesEnteros, lineas };
}
