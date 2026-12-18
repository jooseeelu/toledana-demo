// Periodos de los talleres: los dos cuatrimestres del curso (Vanesa: octubre–enero y febrero–mayo).
// Se elige de una lista en vez de escribirlo (Vanesa, 4/12/2026: «mejor seleccionar»).

/** «Octubre 2026 – Enero 2027» o «Febrero 2027 – Mayo 2027». */
export const textoCuatrimestre = (anioInicio, primero) =>
  primero ? `Octubre ${anioInicio} – Enero ${anioInicio + 1}` : `Febrero ${anioInicio} – Mayo ${anioInicio}`;

/** El cuatrimestre en curso o el siguiente si estamos en verano. Devuelve { anio, primero }. */
const cuatrimestreDe = (iso) => {
  const anio = Number(iso.slice(0, 4)), mes = Number(iso.slice(5, 7));
  if (mes >= 10) return { anio, primero: true };
  if (mes === 1) return { anio: anio - 1, primero: true };
  if (mes <= 5) return { anio, primero: false };
  return { anio, primero: true }; // junio a septiembre: el que empieza en octubre
};
const siguiente = ({ anio, primero }) => (primero ? { anio: anio + 1, primero: false } : { anio, primero: true });
const anterior = ({ anio, primero }) => (primero ? { anio, primero: false } : { anio: anio - 1, primero: true });

/**
 * Opciones para elegir el periodo de un grupo: el cuatrimestre anterior, el actual y los dos siguientes,
 * más «Todo el curso». Si el grupo ya tenía otro texto (importado o escrito antes), se conserva al principio.
 */
export const opcionesPeriodo = (hoy, actual = "") => {
  const c = cuatrimestreDe(hoy);
  const lista = [anterior(c), c, siguiente(c), siguiente(siguiente(c))].map((x) => textoCuatrimestre(x.anio, x.primero));
  const curso = c.primero ? c.anio : c.anio - 1;
  lista.push(`Todo el curso (Octubre ${curso} – Mayo ${curso + 1})`);
  const valor = String(actual || "").trim();
  return valor && !lista.includes(valor) ? [valor, ...lista] : lista;
};

// --- Cuatrimestres: a cuál pertenece cada grupo y paso de uno al siguiente ---
// Un cuatrimestre es { anio, primero }: primero = octubre de «anio» a enero de «anio + 1»;
// segundo (primero = false) = febrero a mayo de «anio».

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const mesNum = (anio, mes) => anio * 12 + (mes - 1); // para comparar meses

export { cuatrimestreDe, siguiente as cuatrimestreSiguiente };
export const claveCuatrimestre = (c) => `${c.anio}-${c.primero ? 1 : 2}`;
export const deClave = (k) => { const m = /^(\d{4})-([12])$/.exec(k || ""); return m ? { anio: Number(m[1]), primero: m[2] === "1" } : null; };
export const nombreCuatrimestre = (c) => textoCuatrimestre(c.anio, c.primero);
const rangoDe = (c) => (c.primero ? [mesNum(c.anio, 10), mesNum(c.anio + 1, 1)] : [mesNum(c.anio, 2), mesNum(c.anio, 5)]);
const delMes = (n) => { const anio = Math.floor(n / 12), mes = (n % 12) + 1; return mes >= 10 ? { anio, primero: true } : mes === 1 ? { anio: anio - 1, primero: true } : mes <= 5 ? { anio, primero: false } : null; };

/**
 * Meses que abarca el texto de un periodo: «Octubre 2026 – Enero 2027», «Todo el curso (Octubre 2026 – Mayo 2027)»,
 * «Noviembre 2026 – Enero 2027»… → [desde, hasta] (en meses). Si no se entiende, null.
 */
export const rangoPeriodo = (texto) => {
  const t = sinTildes(texto);
  const re = new RegExp(`\\b(${MESES.join("|")})\\b(?:[^a-z0-9]*?(\\d{4}))?`, "g");
  const meses = [];
  let m;
  while ((m = re.exec(t))) meses.push({ mes: MESES.indexOf(m[1]) + 1, anio: m[2] ? Number(m[2]) : null });
  if (!meses.length) return null;
  // Un mes sin año toma el del siguiente que lo tenga («Octubre/Noviembre 2026»)
  for (let i = meses.length - 1, anio = null; i >= 0; i--) { if (meses[i].anio) anio = meses[i].anio; else meses[i].anio = anio; }
  const primero = meses[0], ultimo = meses[meses.length - 1];
  if (!primero.anio || !ultimo.anio) return null;
  const desde = mesNum(primero.anio, primero.mes), hasta = mesNum(ultimo.anio, ultimo.mes);
  return hasta >= desde ? [desde, hasta] : null;
};

/** ¿El grupo con este periodo se da en el cuatrimestre c? Los periodos que no se entienden salen siempre. */
export const esDelCuatrimestre = (periodo, c) => {
  const r = rangoPeriodo(periodo);
  if (!r) return true;
  const [a, b] = rangoDe(c);
  return r[0] <= b && r[1] >= a;
};

/** Cuatrimestres que abarca un periodo (para ofrecerlos en la lista de cuatrimestres). */
export const cuatrimestresDe = (periodo) => {
  const r = rangoPeriodo(periodo);
  if (!r) return [];
  const vistos = new Map();
  for (let n = r[0]; n <= r[1]; n++) { const c = delMes(n); if (c) vistos.set(claveCuatrimestre(c), c); }
  return [...vistos.values()];
};
const orden = (c) => c.anio * 2 + (c.primero ? 1 : 0);
export const compararCuatrimestres = (a, b) => orden(a) - orden(b);

/**
 * El cuatrimestre en curso: el de hoy si tiene grupos; si no (en verano, o antes de preparar el nuevo),
 * el último anterior que los tenga; si no hay ninguno, el de hoy.
 */
export const cuatrimestreEnCurso = (hoy, periodos) => {
  const c = cuatrimestreDe(hoy);
  const todos = periodos.flatMap(cuatrimestresDe);
  if (todos.some((x) => orden(x) === orden(c))) return c;
  const antes = todos.filter((x) => orden(x) < orden(c)).sort(compararCuatrimestres);
  return antes.length ? antes[antes.length - 1] : c;
};

/** ¿El periodo es «Todo el curso»? (al pasar al curso siguiente se copia como «Todo el curso» del nuevo). */
const esTodoElCurso = (periodo) => /todo el curso/i.test(periodo || "");

/**
 * Prepara el cuatrimestre «destino» a partir de «origen» (sin tocar nada: devuelve lo que hay que crear).
 * - Se copian los grupos de origen que no se dan ya en destino (los de «todo el curso» siguen y no se copian).
 * - Si un grupo ya se copió (otro con «viene_de» = él) no se copia otra vez: se puede repetir sin duplicar.
 * - alumnos: se pasan los apuntados (salen sin pagar hasta que paguen; a quien no siga se le da de baja).
 * - espera: se pasa la lista de espera con su orden (Vanesa: vale para todo el curso; en octubre empieza de cero).
 * grupos: los vivos (de talleres vivos); inscripciones: todas. nuevoId: función que da identificadores.
 * Devuelve { grupos, inscripciones, yaEstaban } (yaEstaban = grupos que ya se habían copiado antes).
 */
export const planCuatrimestre = ({ grupos, inscripciones, origen, destino, alumnos = true, espera = true, nuevoId }) => {
  const nombreDestino = nombreCuatrimestre(destino);
  const cursoDestino = destino.primero ? destino.anio : destino.anio - 1;
  const copiados = new Set(grupos.filter((g) => g.viene_de).map((g) => g.viene_de));
  const salida = { grupos: [], inscripciones: [], yaEstaban: 0 };
  for (const g of grupos) {
    if (!esDelCuatrimestre(g.periodo, origen) || esDelCuatrimestre(g.periodo, destino) || !rangoPeriodo(g.periodo)) continue;
    if (copiados.has(g.id)) { salida.yaEstaban++; continue; }
    const periodo = esTodoElCurso(g.periodo) ? `Todo el curso (Octubre ${cursoDestino} – Mayo ${cursoDestino + 1})` : nombreDestino;
    const id = nuevoId();
    salida.grupos.push({ id, taller: g.taller, numero: g.numero, dias: g.dias, hora_inicio: g.hora_inicio, hora_fin: g.hora_fin, sala: g.sala,
      aforo: g.aforo, precio: g.precio, periodo, monitores: [...(g.monitores || [])], nota: g.nota || "", viene_de: g.id, origen: "", en_papelera: "" });
    const suyas = inscripciones.filter((i) => i.grupo === g.id && ((alumnos && (i.estado === "confirmado" || i.estado === "preinscrito")) || (espera && i.estado === "lista_espera")))
      .sort((a, b) => (a.estado === "lista_espera") - (b.estado === "lista_espera") || String(a.fecha || "").localeCompare(String(b.fecha || "")));
    for (const i of suyas) {
      salida.inscripciones.push({ id: nuevoId(), grupo: id, persona: i.persona, familia: i.familia, estado: i.estado, fecha: i.fecha, nota: i.nota || "",
        carnet_entregado: false, carnet_sellado: false, viene_de: i.id });
    }
  }
  return salida;
};
