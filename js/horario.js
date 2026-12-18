// Horario semanal de los talleres: qué días tiene cada grupo y dónde va cada bloque en la rejilla.
// Sin pantalla (se prueba con tests). La pantalla está en views/HorarioTalleres.js.

export const DIAS_SEMANA = [
  { n: 1, nombre: "Lunes", corto: "Lun" }, { n: 2, nombre: "Martes", corto: "Mar" }, { n: 3, nombre: "Miércoles", corto: "Mié" },
  { n: 4, nombre: "Jueves", corto: "Jue" }, { n: 5, nombre: "Viernes", corto: "Vie" }, { n: 6, nombre: "Sábado", corto: "Sáb" }, { n: 7, nombre: "Domingo", corto: "Dom" },
];
const RAICES = [["lun", 1], ["mar", 2], ["mie", 3], ["jue", 4], ["vie", 5], ["sab", 6], ["dom", 7]];
const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** «Lunes y miércoles» → [1, 3]; «De lunes a jueves» → [1, 2, 3, 4]; lo que no se entiende → []. */
export const diasDelGrupo = (texto) => {
  const t = sinTildes(texto);
  const encontrados = [];
  const re = /\b(lun|mar|mie|jue|vie|sab|dom)[a-z]*/g;
  let m;
  while ((m = re.exec(t))) encontrados.push({ dia: RAICES.find(([r]) => r === m[1])[1], fin: m.index + m[0].length, ini: m.index });
  if (!encontrados.length) return [];
  // «de lunes a viernes» / «lunes a jueves»: un rango
  if (encontrados.length === 2 && /^\s*a\s*$/.test(t.slice(encontrados[0].fin, encontrados[1].ini)) && encontrados[1].dia > encontrados[0].dia) {
    const dias = [];
    for (let d = encontrados[0].dia; d <= encontrados[1].dia; d++) dias.push(d);
    return dias;
  }
  return [...new Set(encontrados.map((e) => e.dia))].sort((a, b) => a - b);
};

/** «17:30» → 1050 (minutos desde medianoche); lo que no es una hora → null. */
export const minutos = (hora) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hora || "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * Coloca los bloques de un día: los que se pisan van uno al lado del otro.
 * bloques: [{ inicio, fin, ... }] en minutos → los mismos con { carril, carriles }.
 */
export const colocar = (bloques) => {
  const orden = bloques.slice().sort((a, b) => a.inicio - b.inicio || b.fin - a.fin);
  const salida = [];
  let grupo = [], finGrupo = -1, finCarriles = [];
  const cerrar = () => { for (const b of grupo) b.carriles = finCarriles.length; grupo = []; finCarriles = []; };
  for (const b of orden) {
    if (b.inicio >= finGrupo) cerrar();
    let carril = finCarriles.findIndex((f) => f <= b.inicio);
    if (carril < 0) { carril = finCarriles.length; finCarriles.push(b.fin); } else finCarriles[carril] = b.fin;
    const colocado = { ...b, carril };
    grupo.push(colocado); salida.push(colocado);
    finGrupo = Math.max(finGrupo, b.fin);
  }
  cerrar();
  return salida;
};

/**
 * Prepara la semana: grupos → { dias: [{ n, nombre, corto, bloques }], desde, hasta (minutos, en horas enteras), sinHorario: [grupos] }.
 * Siempre de lunes a viernes; sábado y domingo solo si hay algo.
 */
export const prepararSemana = (grupos) => {
  const porDia = new Map(DIAS_SEMANA.map((d) => [d.n, []]));
  const sinHorario = [];
  for (const g of grupos) {
    const dias = diasDelGrupo(g.dias), inicio = minutos(g.hora_inicio), fin = minutos(g.hora_fin);
    if (!dias.length || inicio === null) { sinHorario.push(g); continue; }
    const final = fin !== null && fin > inicio ? fin : inicio + 60;
    for (const d of dias) porDia.get(d).push({ ...g, inicio, fin: final, sinFin: fin === null || fin <= inicio });
  }
  const todos = [...porDia.values()].flat();
  const desde = todos.length ? Math.floor(Math.min(...todos.map((b) => b.inicio)) / 60) * 60 : 9 * 60;
  const hasta = todos.length ? Math.ceil(Math.max(...todos.map((b) => b.fin)) / 60) * 60 : 21 * 60;
  const dias = DIAS_SEMANA.filter((d) => d.n <= 5 || porDia.get(d.n).length).map((d) => ({ ...d, bloques: colocar(porDia.get(d.n)) }));
  return { dias, desde, hasta, sinHorario };
};
