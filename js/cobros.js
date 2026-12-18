// Cuánto se ha cobrado, repartido por forma de pago (Vanesa, 5/12/2026: «filtrar los que han pagado por
// transferencia / efectivo, para llevar el cálculo de lo que han cobrado de cada taller»). Sin dependencias.
export const FORMAS_COBRO = [
  { clave: "transferencia", nombre: "Transferencia" },
  { clave: "bizum", nombre: "Bizum" },
  { clave: "efectivo", nombre: "Efectivo" },
  { clave: "sin_dato", nombre: "Sin dato" },
];
const CONOCIDAS = new Set(FORMAS_COBRO.map((f) => f.clave));
export const formaDeCobro = (pago) => (CONOCIDAS.has(pago.forma) ? pago.forma : "sin_dato");

/**
 * Suma los pagos que no estén anulados. Se suma en céntimos para que no salgan decimales raros.
 * Devuelve { total, cuantos, formas: { transferencia: { total, cuantos }, … } }.
 */
export const resumenCobros = (pagos) => {
  const formas = Object.fromEntries(FORMAS_COBRO.map((f) => [f.clave, { centimos: 0, cuantos: 0 }]));
  let centimos = 0, cuantos = 0;
  for (const p of pagos) {
    if (p.anulado) continue;
    const c = Math.round((Number(p.importe) || 0) * 100), f = formas[formaDeCobro(p)];
    f.centimos += c; f.cuantos++; centimos += c; cuantos++;
  }
  return { total: centimos / 100, cuantos,
    formas: Object.fromEntries(Object.entries(formas).map(([k, v]) => [k, { total: v.centimos / 100, cuantos: v.cuantos }])) };
};
