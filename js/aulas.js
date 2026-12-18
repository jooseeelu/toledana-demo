// Aulas y plazas de cada taller, según la lista que mandaron los padres de Vanesa (16/12/2026).
// Sirve para elegir la sala de un grupo de una lista (en lugar de escribirla), para rellenar un grupo nuevo
// y para comparar con lo importado de los Excel (herramientas/importar/aulas-talleres.mjs).
// No lleva datos personales. Funciones puras (se prueban con `node --test`).
import { normal } from "./util.js";
import { cuatrimestreEnCurso, rangoPeriodo, cuatrimestresDe, compararCuatrimestres } from "./periodos.js";

const CPS = "Centro Polivalente Sur";
export const SALA = {
  informatica: `Aula de mecanografía e informática (1.ª planta, ${CPS})`,
  pintura: `Aula de pintura (2.ª planta, ${CPS})`,
  plantaBaja: `Planta baja (${CPS})`,
  espejos: `Sala de espejos (planta baja, ${CPS})`,
  salidaCps: `Salida desde el ${CPS}`,
  cervantes: "Colegio Cervantes",
  gimnasioCervantes: "Gimnasio grande (Colegio Cervantes)",
  psicomotricidadYepes: "Sala de psicomotricidad (Colegio Juan de Yepes)",
  gimnasioYepes: "Gimnasio grande (Colegio Juan de Yepes)",
  feria: "Colegio La Feria",
  yepes: "Colegio Juan de Yepes",
};
/** Salas conocidas, para elegirlas de una lista. */
export const SALAS = Object.values(SALA);

/**
 * Aula y plazas de cada taller. «plazas: 0» = sin límite. «grupos»: cuando cada grupo va en un sitio distinto;
 * «dias» es como sale en el grupo («Lunes y miércoles»…) y «hora», la de empezar (si hace falta para distinguirlos).
 * «tambien»: otros nombres con los que puede aparecer el taller.
 */
export const AULAS_TALLERES = [
  { taller: "Mecanografía", sala: SALA.informatica, plazas: 12 },
  { taller: "Informática", sala: SALA.informatica, plazas: 10 },
  { taller: "Patchwork", tambien: ["Pathwork"], sala: SALA.pintura, plazas: 10 },
  { taller: "Pintura", tambien: ["Dibujo y pintura"], sala: SALA.pintura, plazas: 16 },
  { taller: "Guitarra", sala: SALA.informatica, plazas: 10 },
  { taller: "Bolillos", sala: SALA.pintura, plazas: 12 },
  { taller: "Zumba", sala: SALA.yepes, plazas: 30 }, // Vanesa, 17/12/2026: «Zumba Juan de Yepes»
  { taller: "Salsation", sala: SALA.yepes, plazas: 30 }, // es otro taller (Vanesa, 18/12/2026); sala y plazas como Zumba, por confirmar
  { taller: "Corte y confección", sala: SALA.pintura, plazas: 12 },
  { taller: "Labores y punto", tambien: ["Labores"], sala: SALA.pintura, plazas: 16 },
  { taller: "Yoga", sala: SALA.psicomotricidadYepes, plazas: 16 },
  { taller: "Cestería", tambien: ["Mimbre - cestería", "Mimbre"], sala: SALA.plantaBaja, plazas: 10 },
  { taller: "Pilates", grupos: [
    { dias: "Lunes y miércoles", sala: SALA.feria, plazas: 20 },
    { dias: "Martes y jueves", sala: SALA.cervantes, plazas: 22 },
    { dias: "Lunes a jueves", hora: "17:00", sala: SALA.espejos, plazas: 12 },
  ] },
  { taller: "Ganchillo", sala: SALA.pintura, plazas: 12 },
  { taller: "Iniciación a la costura", tambien: ["Costura", "Iniciación costura-máquina"], sala: SALA.pintura, plazas: 10 },
  { taller: "Bailes latinos", tambien: ["Bailes de salón"], grupos: [ // Vanesa, 17/12/2026: «bailes de salón y latinos es lo mismo»
    { dias: "Martes y jueves", sala: SALA.psicomotricidadYepes, plazas: 20 },
    { dias: "Lunes y miércoles", sala: SALA.cervantes, plazas: 25 },
    { dias: "Viernes", sala: SALA.psicomotricidadYepes, plazas: 20 },
  ] },
  { taller: "Sevillanas", sala: SALA.espejos, plazas: 16 },
  { taller: "Gimnasia de mantenimiento", tambien: ["Mantenimiento"], sala: SALA.espejos, plazas: 14 },
  { taller: "Risoterapia", sala: SALA.espejos, plazas: 15 },
  { taller: "Bailes tradicionales", tambien: ["Jotas - bailes tradicionales", "Jotas"], sala: SALA.cervantes, plazas: 25 },
  { taller: "Activa tu mente", sala: SALA.pintura, plazas: 22 },
  { taller: "Camina con nosotros", tambien: ["Caminando"], sala: SALA.salidaCps, plazas: 0 },
  { taller: "Teatro", sala: SALA.cervantes, plazas: 20 },
  { taller: "Bailes en línea", sala: SALA.gimnasioYepes, plazas: 30 },
  { taller: "Taller de manualidades de niños", tambien: ["Manualidades de niños", "Manualidades niños"], sala: SALA.plantaBaja, plazas: 15 },
];

const limpio = (t) => normal(t).replace(/^taller de /, "").replace(/\s+/g, " ").trim();

/** La entrada de la lista para un taller (por su nombre o los otros nombres), o null. */
export const aulaDelTaller = (nombre) => {
  const n = limpio(nombre);
  if (!n) return null;
  return AULAS_TALLERES.find((a) => [a.taller, ...(a.tambien || [])].some((x) => limpio(x) === n)) || null;
};

// Días de un texto («Lunes y miércoles» → lunes, miercoles). «Lunes a jueves» → de lunes a jueves.
const SEMANA = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];
const diasDe = (t) => {
  const n = normal(t);
  const rango = n.match(/(lunes|martes|miercoles|jueves|viernes|sabado|domingo) a (lunes|martes|miercoles|jueves|viernes|sabado|domingo)/);
  if (rango) return SEMANA.slice(SEMANA.indexOf(rango[1]), SEMANA.indexOf(rango[2]) + 1);
  return SEMANA.filter((d) => new RegExp(`\\b${d}\\b`).test(n));
};
const iguales = (a, b) => { const x = diasDe(a), y = diasDe(b); return x.length > 0 && x.length === y.length && x.every((d) => y.includes(d)); };
const dentro = (a, b) => { const x = diasDe(a), y = diasDe(b); return x.length > 0 && x.every((d) => y.includes(d)); };

/**
 * Sala y plazas que tocan a un grupo: { sala, plazas } o null si el taller no está en la lista o no se sabe
 * cuál de sus grupos es (eso se deja para mirarlo a mano). Primero cuenta la hora (Pilates de 17 a 18, de lunes
 * a jueves, en la sala de espejos) y después los días.
 */
export const aulaDelGrupo = (nombreTaller, { dias = "", hora_inicio = "" } = {}) => {
  const a = aulaDelTaller(nombreTaller);
  if (!a) return null;
  if (!a.grupos) return { sala: a.sala, plazas: a.plazas };
  const conHora = a.grupos.find((g) => g.hora && g.hora === hora_inicio && dentro(dias, g.dias));
  const porDias = a.grupos.filter((g) => !g.hora && iguales(dias, g.dias));
  const g = conHora || (porDias.length === 1 ? porDias[0] : null);
  return g ? { sala: g.sala, plazas: g.plazas } : null;
};

/**
 * Qué grupos del cuatrimestre en curso (y los siguientes) no tienen la sala o las plazas de la lista.
 * Devuelve { cambios: [{ grupo, taller, antes: {sala, aforo}, despues: {sala, aforo}, apuntados }], aMano: [{ grupo, taller, motivo }] }.
 * Los grupos de cuatrimestres pasados no se tocan (son histórico). Lo que no se sabe asignar se deja para mirarlo a mano,
 * y también si la sala guardada es otro sitio (no solo el mismo nombre más corto: «Cervantes» → «Colegio Cervantes» sí se cambia).
 * «apuntados»: Map grupo → personas dentro (sin la lista de espera), para avisar si quedan más que plazas.
 */
export const cambiosDeAulas = (talleres, grupos, hoy, apuntados = new Map()) => {
  const vivos = grupos.filter((g) => !g.en_papelera);
  const enCurso = cuatrimestreEnCurso(hoy, vivos.map((g) => g.periodo || ""));
  const actual = (p) => !rangoPeriodo(p) || cuatrimestresDe(p).some((c) => compararCuatrimestres(c, enCurso) >= 0);
  const tallerDe = new Map(talleres.filter((t) => !t.en_papelera).map((t) => [t.id, t]));
  const cambios = [], aMano = [];
  for (const g of vivos) {
    const t = tallerDe.get(g.taller);
    if (!t || !actual(g.periodo || "")) continue;
    const a = aulaDelGrupo(t.nombre, g);
    if (!a) { aMano.push({ grupo: g, taller: t, motivo: aulaDelTaller(t.nombre) ? "no se sabe cuál de sus grupos es (por los días)" : "no está en la lista de aulas" }); continue; }
    if (g.sala && !normal(a.sala).includes(normal(g.sala).trim())) { aMano.push({ grupo: g, taller: t, motivo: `tiene la sala «${g.sala}» y la lista dice «${a.sala}»` }); continue; }
    if (a.sala !== (g.sala || "") || a.plazas !== Number(g.aforo || 0)) cambios.push({ grupo: g, taller: t, antes: { sala: g.sala || "", aforo: Number(g.aforo || 0) }, despues: { sala: a.sala, aforo: a.plazas }, apuntados: apuntados.get(g.id) || 0 });
  }
  const orden = (x, y) => x.taller.nombre.localeCompare(y.taller.nombre, "es") || x.grupo.numero - y.grupo.numero;
  return { cambios: cambios.sort(orden), aMano: aMano.sort(orden) };
};
