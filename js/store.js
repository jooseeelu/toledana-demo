// Estado único de la aplicación y reglas de negocio. Las pantallas solo cambian este estado.
// En modo demostración los datos son inventados y no se guarda nada; con servidor, sync.js guarda los cambios.
import { reactive, computed, ref } from "vue";
import { ocupaPlaza, vaAEspera } from "./plazas.js";
import { cuatrimestreEnCurso, esDelCuatrimestre, cuatrimestresDe, claveCuatrimestre, deClave, compararCuatrimestres, cuatrimestreSiguiente, nombreCuatrimestre, planCuatrimestre } from "./periodos.js";
import { generarDemo } from "./demo.js";
import { puede } from "./api.js";
import { NO_PUEDE } from "./permisos.js";
import { PERFIL_PROVISIONAL, repartirEnCasillas } from "./etiquetas.js";
import { filtrosVacios } from "./filtros.js";
import { anioActual, hoyMadrid, horaMinutoMadrid, nuevoId, normal, soloDigitos, fechaCorta } from "./util.js";
import { normalizarTelefono, normalizarDni, normalizarCp, normalizarLocalidad, normalizarFecha, con920, normalizarCorreo, correoValido } from "./normalizar.js";

export const ANIO = anioActual();

export const store = reactive({
  modo: "cargando", // cargando | demo | servidor (lo pone app.js al arrancar)
  familias: [],
  personas: [],
  pagos: [], // histórico: { tipo: "cuota_socio" (desde–hasta) | "taller" (inscripcion) }, nunca se sobrescribe
  monitores: [], // { nombre, telefono, nota }: quien da los talleres (cada grupo tiene uno)
  pagosMonitores: [], // histórico: { monitor, importe, forma, fecha, mes: "2026-10", taller, nota, anulado, motivo_anulacion }
  talleres: [],
  grupos: [], // { taller, numero, dias, hora_inicio, hora_fin, sala, aforo, precio, periodo, monitores: [ids], nota }
  inscripciones: [], // { grupo, persona, familia, estado: confirmado | preinscrito | lista_espera | baja, nota, motivo_baja, fecha_baja }
  visitas: [], // { titulo, fecha, hora, punto, guias, plazas, precio, nota }
  // { visita, familia, persona, acompanantes: "Felipe Martín, Ana Gil", personas, lista: apuntada | espera | cancelada,
  //   estado: pagado | no_pagado (si está todo pagado), no_fue, fecha_pago, avisada: "2026-12-03 10:30" (lo antiguo, solo «10:30»), fecha, nota }
  reservas: [],
  notas: [], // notas del equipo: { texto, recordar: "2026-12-10", fijada, hecha, autor, hecha_por, created }
  revisiones: [], // lo dudoso de las importaciones: { origen, tipo, referencia, detalle, datos: { familia_id… }, resuelta, resolucion }
  solicitudes: [], // peticiones para hacerse socio desde la web: { nombre, apellidos, telefono, …, estado: nueva | alta | descartada, created }
  cola: [], // { tipo: carnet_socio | carnet_actividad, familia, inscripcion?, anios?, estado: pendiente | impreso }
  ajustes: {
    cuota: 5,
    aniosActivo: 1, // ya no se usa: «socio activo» = ha pagado el año en curso (Vanesa, 4/12/2026)
    carnetAlDarDeAlta: true, // el carnet de socio se imprime al dar de alta; al pagar se sella el año en el dorso (Vanesa, 3/12/2026)
    carnetAlPagar: true, // ya no se usa: el carnet de taller se sella cada cuatrimestre y solo se hace la primera vez (Vanesa, 4/12/2026)
    mensajes: {}, // textos de WhatsApp cambiados en Ajustes: { cuota: "Hola, {nombre}…" } (si no, los de whatsapp.js)
    filtrosGuardados: [], // [{ id, nombre, filtros }] filtros de la lista de socios con nombre (compartidos por los gestores)
  },
  perfil: structuredClone(PERFIL_PROVISIONAL),
  hoja: { usadas: [1, 2, 3, 4, 5, 6] }, // hoja de pegatinas en curso
  reparto: null, // etiquetas de reparto preparadas desde Socios: { familias: [ids], descripcion } (no se guarda)
  filtros: filtrosVacios(ANIO),
  avisos: [],
  anotaciones: [], // acciones sensibles pendientes de anotar en el registro del servidor (las envía sync.js)
  gestores: [], // personas con acceso (solo con servidor)
});

// Lo que está en la papelera no se ve en las pantallas normales.
const viva = (x) => !x.en_papelera;
export const familiasVivas = computed(() => store.familias.filter(viva));

// --- Índices (se recalculan solos cuando cambian los datos) ---
const agrupar = (lista, clave) => {
  const m = new Map();
  for (const x of lista) { const k = x[clave]; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
};
const porId = (lista) => new Map(lista.map((x) => [x.id, x]));
const ORDEN_ROL = { titular: 0, conyuge: 1, hijo: 2, otro: 3 };

export const familiaPorId = computed(() => porId(store.familias));
export const personaPorId = computed(() => porId(store.personas));
export const tallerPorId = computed(() => porId(store.talleres));
export const grupoPorId = computed(() => porId(store.grupos));
export const visitaPorId = computed(() => porId(store.visitas));
export const inscripcionPorId = computed(() => porId(store.inscripciones));

export const personasDe = computed(() => {
  const m = agrupar(store.personas.filter(viva), "familia");
  for (const l of m.values()) l.sort((a, b) => ORDEN_ROL[a.rol] - ORDEN_ROL[b.rol]);
  return m;
});
export const pagosDe = computed(() => {
  const m = agrupar(store.pagos.filter((p) => p.tipo === "cuota_socio" && !p.anulado), "familia");
  for (const l of m.values()) l.sort((a, b) => b.hasta - a.hasta || b.fecha.localeCompare(a.fecha));
  return m;
});
export const pagosAnuladosDe = computed(() => agrupar(store.pagos.filter((p) => p.tipo === "cuota_socio" && p.anulado), "familia"));
export const pagoDeInscripcion = computed(() => new Map(store.pagos.filter((p) => p.tipo === "taller" && !p.anulado).map((p) => [p.inscripcion, p])));
export const talleresVivos = computed(() => store.talleres.filter(viva).slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
// --- Cuatrimestres (octubre–enero y febrero–mayo) ---
// Cada grupo es de un cuatrimestre (su «periodo»). Las pantallas de talleres enseñan los del cuatrimestre elegido:
// por defecto el que está en curso; en Talleres se puede mirar otro (el anterior o el siguiente ya preparado).
const gruposVivos = computed(() => store.grupos.filter((g) => viva(g) && !tallerPorId.value.get(g.taller)?.en_papelera));
export const cuatrimestreEnCursoAhora = computed(() => cuatrimestreEnCurso(hoyMadrid(), gruposVivos.value.map((g) => g.periodo)));
export const cuatrimestreElegido = ref(""); // clave «2027-2»; vacío = el que está en curso (no se guarda)
export const cuatrimestre = computed(() => deClave(cuatrimestreElegido.value) || cuatrimestreEnCursoAhora.value);
/** Cuatrimestres que tienen grupos (y el que está en curso), del más antiguo al más nuevo. */
export const cuatrimestresConGrupos = computed(() => {
  const m = new Map([[claveCuatrimestre(cuatrimestreEnCursoAhora.value), cuatrimestreEnCursoAhora.value]]);
  for (const g of gruposVivos.value) for (const c of cuatrimestresDe(g.periodo)) m.set(claveCuatrimestre(c), c);
  return [...m.values()].sort(compararCuatrimestres);
});
export const gruposDelCuatrimestre = computed(() => gruposVivos.value.filter((g) => esDelCuatrimestre(g.periodo, cuatrimestre.value)));
export const esDelCuatrimestreVisto = (g) => esDelCuatrimestre(g.periodo, cuatrimestre.value);
export const gruposDe = computed(() => agrupar(gruposDelCuatrimestre.value, "taller"));
// Para contar plazas no salen las familias de baja o borradas (ver plazas.js); en la ficha de la familia sí se ven.
const grupoPasado = (g) => { const cs = cuatrimestresDe(g?.periodo || ""); return cs.length > 0 && cs.every((c) => compararCuatrimestres(c, cuatrimestreEnCursoAhora.value) < 0); };
const inscripcionCuenta = (i) => ocupaPlaza({ familia: familiaPorId.value.get(i.familia), persona: personaPorId.value.get(i.persona), pasado: grupoPasado(grupoPorId.value.get(i.grupo)) });
const reservaCuenta = (r) => { const v = visitaPorId.value.get(r.visita); return ocupaPlaza({ familia: familiaPorId.value.get(r.familia), pasado: !!v && (v.fecha_fin || v.fecha) < hoyMadrid() }); };
export const inscripcionesDe = computed(() => agrupar(store.inscripciones.filter((i) => i.estado !== "baja" && inscripcionCuenta(i)), "grupo"));
export const inscripcionesDeFamilia = computed(() => agrupar(store.inscripciones.filter((i) => i.estado !== "baja"), "familia"));
// Reservas de cada visita (sin las canceladas), por orden de llegada.
export const reservasDe = computed(() => {
  const m = agrupar(store.reservas.filter((r) => r.lista !== "cancelada" && reservaCuenta(r)), "visita");
  for (const l of m.values()) l.sort((a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")));
  return m;
});
export const visitasVivas = computed(() => store.visitas.filter(viva));
// Las excursiones (Sevilla, los Fiordos leoneses…) son visitas con tipo «excursion»: tienen lo mismo.
export const esExcursion = (v) => v?.tipo === "excursion";
export const deTipo = (tipo) => computed(() => visitasVivas.value.filter((v) => esExcursion(v) === (tipo === "excursion")));
/** Palabras para hablar de una visita o de una excursión. */
export const palabrasDe = (v) => (esExcursion(v)
  ? { una: "una excursión", la: "la excursión", La: "La excursión", esta: "esta excursión", nombre: "excursión", Nombre: "Excursión", plural: "excursiones", Plural: "Excursiones", lista: "excursiones", permiso: "excursiones", permisoDatos: "excursiones" }
  : { una: "una visita", la: "la visita", La: "La visita", esta: "esta visita", nombre: "visita", Nombre: "Visita", plural: "visitas", Plural: "Visitas", lista: "visitas", permiso: "visitas", permisoDatos: "visitas_datos" });
export const textoDeBusqueda = computed(() => {
  const m = new Map();
  for (const f of familiasVivas.value) {
    const ps = personasDe.value.get(f.id) || [];
    m.set(f.id, normal([f.numero, f.calle, f.telefono, ...ps.flatMap((p) => [p.nombre, p.apellidos, p.dni, p.correo])].join(" ")));
  }
  return m;
});

// --- Consultas de familia ---
export const titular = (f) => (personasDe.value.get(f.id) || [])[0] || { nombre: "(sin titular)", apellidos: "", rol: "titular" };
export const nombreCompleto = (p) => (p ? `${p.nombre} ${p.apellidos}`.trim() : "");
export const direccion = (f) => [f.calle + (f.portal ? ", " + f.portal : ""), f.piso].filter(Boolean).join(", ");
// Orden de las listas (Vanesa, 4/12/2026): por nº de socio, por apellidos o por domicilio (calle y número,
// como va el repartidor de la revista).
export const ORDENES = { numero: "Por nº de socio", apellidos: "Por apellidos", domicilio: "Por calle (domicilio)" };
const compararTexto = (a, b) => normal(a || "").localeCompare(normal(b || ""), "es", { numeric: true });
const numeroPortal = (p) => { const m = /\d+/.exec(String(p || "")); return m ? Number(m[0]) : Infinity; };
export const ordenarFamilias = (familias, orden = "numero") => {
  const lista = familias.slice();
  if (orden === "apellidos") {
    const clave = new Map(lista.map((f) => { const t = titular(f) || {}; return [f.id, [t.apellidos, t.nombre]]; }));
    return lista.sort((a, b) => compararTexto(clave.get(a.id)[0], clave.get(b.id)[0]) || compararTexto(clave.get(a.id)[1], clave.get(b.id)[1]) || a.numero - b.numero);
  }
  if (orden === "domicilio") {
    return lista.sort((a, b) => compararTexto(a.localidad, b.localidad) || compararTexto(a.calle, b.calle)
      || numeroPortal(a.portal) - numeroPortal(b.portal) || compararTexto(a.portal, b.portal) || compararTexto(a.piso, b.piso) || a.numero - b.numero);
  }
  return lista.sort((a, b) => a.numero - b.numero);
};
export const cpLocalidad = (f) => `${f.cp} - ${f.localidad.toUpperCase()}`;
export const ultimoPago = (f) => (pagosDe.value.get(f.id) || [])[0] || null;
export const formaDe = (f) => ultimoPago(f)?.forma || "sin_dato";
export const cuotaDe = (f) => f.cuota_especial || store.ajustes.cuota;
// Socio activo = ha pagado el año en curso (Vanesa, 4/12/2026: «si paga en el año que estamos es socio activo»).
export const primerAnioActivo = computed(() => ANIO);
export const esActivo = (f) => (f.pagado_hasta || 0) >= primerAnioActivo.value;
export const alDia = (f) => (f.pagado_hasta || 0) >= ANIO;
export const contextoFiltros = computed(() => ({ anioActual: ANIO, primerAnioActivo: primerAnioActivo.value, formaDe }));

export const buscar = (familias, texto) => {
  const t = normal(texto);
  if (!t) return familias;
  const digitos = soloDigitos(t);
  if (digitos && digitos === t.replace(/\s/g, "") && digitos.length <= 4) {
    // Un número corto es un nº de socio: solo ese (Vanesa, 4/12/2026: «si busco 48 me salen muchos, no solo el socio 48»).
    // Para buscar por teléfono, el número entero (5 cifras o más).
    return familias.filter((f) => String(f.numero) === digitos);
  }
  const partes = t.split(/\s+/);
  return familias.filter((f) => { const s = textoDeBusqueda.value.get(f.id) || ""; return partes.every((p) => s.includes(p)); });
};

// Si lo buscado es el nombre de otra persona de la familia (no la titular), la devuelve con su papel,
// para enseñar «Ramón Peña Ferrer · cónyuge» en lugar de solo el nombre de la titular.
export const NOMBRE_ROL = { titular: "titular", conyuge: "cónyuge", hijo: "hijo/a", otro: "otra persona" };
export const personaBuscada = (f, texto) => {
  const partes = normal(texto).split(/\s+/).filter((p) => p && !/^\d+$/.test(p));
  if (!partes.length) return null;
  const ps = personasDe.value.get(f.id) || [];
  const casa = (p) => { const s = normal(`${p.nombre} ${p.apellidos} ${p.dni || ""}`); return partes.every((x) => s.includes(x)); };
  if (ps[0] && casa(ps[0])) return null;
  const p = ps.slice(1).find(casa);
  return p ? { ...p, papel: NOMBRE_ROL[p.rol] || "" } : null;
};

// --- Consultas de talleres ---
export const nombreGrupo = (g) => `Grupo ${g.numero} · ${g.dias}`;
export const horario = (g) => `${g.hora_inicio} a ${g.hora_fin}`;
// Precio 0: gratis con el carnet de socio (Labores y punto, Camina con nosotros). No se cobra ni cuenta como «sin pagar».
export const esGratis = (g) => !g?.precio;
export const ocupacion = (g) => {
  const lista = inscripcionesDe.value.get(g.id) || [];
  const dentro = lista.filter((i) => i.estado !== "lista_espera");
  const sinPagar = esGratis(g) ? 0 : dentro.filter((i) => !pagoDeInscripcion.value.get(i.id)).length;
  // Aforo 0 = sin límite de plazas (Camina con nosotros): nunca está lleno.
  const sinLimite = !g.aforo;
  return { dentro: dentro.length, aforo: g.aforo || 0, sinLimite, libres: sinLimite ? 0 : Math.max(0, g.aforo - dentro.length), lleno: !sinLimite && dentro.length >= g.aforo, espera: lista.length - dentro.length, sinPagar };
};
export const ocupacionTaller = (t) => {
  const r = { dentro: 0, aforo: 0, libres: 0, espera: 0, sinPagar: 0, grupos: 0, sinLimite: false };
  for (const g of gruposDe.value.get(t.id) || []) {
    const o = ocupacion(g);
    r.dentro += o.dentro; r.aforo += o.aforo; r.libres += o.libres; r.espera += o.espera; r.sinPagar += o.sinPagar; r.grupos++;
    if (o.sinLimite) r.sinLimite = true;
  }
  r.lleno = !r.sinLimite && r.grupos > 0 && r.libres === 0;
  return r;
};

// --- Monitores ---
export const monitorPorId = computed(() => porId(store.monitores));
export const monitoresVivos = computed(() => store.monitores.filter(viva).slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
export const nombreMonitor = (id) => monitorPorId.value.get(id)?.nombre || "";
/** Grupos (vivos, de talleres vivos) que da un monitor. */
export const gruposDeMonitor = (id) => gruposDelCuatrimestre.value.filter((g) => (g.monitores || []).includes(id))
  .sort((a, b) => (tallerPorId.value.get(a.taller)?.nombre || "").localeCompare(tallerPorId.value.get(b.taller)?.nombre || "", "es") || a.numero - b.numero);
/** Pagos a un monitor, el más reciente primero (también los anulados, que se ven tachados). */
export const pagosDeMonitor = (id) => store.pagosMonitores.filter((p) => p.monitor === id)
  .sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.mes || "").localeCompare(String(a.mes || "")));
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** «2026-10» → «octubre de 2026». */
export const nombreMes = (mes) => (/^\d{4}-\d{2}$/.test(mes || "") ? `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}` : "");
/** Resumen de cada monitor para la lista: qué talleres da y cuánto se le ha pagado este año. */
export const resumenMonitor = (m) => {
  const grupos = gruposDeMonitor(m.id);
  const talleres = [...new Set(grupos.map((g) => tallerPorId.value.get(g.taller)?.nombre).filter(Boolean))];
  const pagos = pagosDeMonitor(m.id).filter((p) => !p.anulado);
  const delAnio = pagos.filter((p) => p.fecha.startsWith(String(ANIO)));
  return { grupos: grupos.length, talleres, pagadoAnio: Math.round(delAnio.reduce((s, p) => s + p.importe, 0) * 100) / 100, ultimo: pagos[0] || null };
};
export const monitoresDeTaller = (t) => [...new Set((gruposDe.value.get(t.id) || []).flatMap((g) => (g.monitores || []).map(nombreMonitor)).filter(Boolean))];
/** «Lucía Herrero» o «Elena Ruiz y Javier Moreno» (los monitores de un grupo). */
export const nombresMonitores = (g) => { const n = (g?.monitores || []).map(nombreMonitor).filter(Boolean); return n.length > 1 ? n.slice(0, -1).join(", ") + " y " + n.at(-1) : n[0] || ""; };

// --- Búsqueda en talleres ---
const partesDe = (texto) => normal(texto).split(/\s+/).filter(Boolean);
/** Talleres cuyo nombre, monitor, días o sala casan con lo escrito. */
export const buscarTalleres = (talleres, texto) => {
  const partes = partesDe(texto);
  if (!partes.length) return talleres;
  return talleres.filter((t) => {
    const s = normal([t.nombre, ...monitoresDeTaller(t), ...(gruposDe.value.get(t.id) || []).map((g) => `${g.dias} ${g.sala}`)].join(" "));
    return partes.every((p) => s.includes(p));
  });
};
// «Preinscrito» ya no se usa (Vanesa, 13/12/2026: «no va así»). Solo puede quedar en lo importado antes: era alguien
// del curso pasado que no vino a apuntarse; se ve así para que se le dé de baja.
export const ESTADO_INSCRIPCION = { confirmado: "Apuntada", preinscrito: "No vino a apuntarse", lista_espera: "En lista de espera" };
/** Personas apuntadas en algún taller (o en espera) cuyo nombre o nº de socio casa con lo escrito, con todos sus talleres. */
export const buscarAlumnos = (texto, limite = 20) => {
  const partes = partesDe(texto);
  if (!partes.length || normal(texto).length < 2) return [];
  const casa = (p, f) => {
    const s = normal(`${p.nombre} ${p.apellidos}`);
    return partes.every((x) => (/^\d+$/.test(x) ? String(f.numero) === x : s.includes(x)));
  };
  const porPersona = new Map();
  for (const i of store.inscripciones) {
    if (i.estado === "baja" || !inscripcionCuenta(i)) continue;
    const g = grupoPorId.value.get(i.grupo), t = g && tallerPorId.value.get(g.taller);
    if (!g || !t || g.en_papelera || t.en_papelera || !esDelCuatrimestreVisto(g)) continue;
    const p = personaPorId.value.get(i.persona), f = familiaPorId.value.get(i.familia);
    if (!p || !f || !casa(p, f)) continue;
    if (!porPersona.has(p.id)) porPersona.set(p.id, { id: p.id, nombre: nombreCompleto(p), numero: f.numero, grupos: [] });
    porPersona.get(p.id).grupos.push({ id: i.id, grupo: g.id, taller: t.nombre, numero: g.numero, dias: g.dias, estado: i.estado, pagado: esGratis(g) || !!pagoDeInscripcion.value.get(i.id) });
  }
  return [...porPersona.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).slice(0, limite);
};

// --- Consultas de visitas ---
// Las cifras cuentan solo las apuntadas (con plaza); la lista de espera va aparte.
export const enEspera = (x) => x.lista === "espera";
const pagosPorReserva = computed(() => {
  const m = agrupar(store.pagos.filter((p) => (p.tipo === "visita" || p.tipo === "excursion") && p.inscripcion), "inscripcion");
  for (const l of m.values()) l.sort((a, b) => a.fecha.localeCompare(b.fecha));
  return m;
});
const suma = (pagos) => Math.round(pagos.reduce((s, p) => s + p.importe, 0) * 100) / 100;
const DEVUELTO = "Dinero devuelto";
/**
 * Las cuentas de una reserva: lo pagado (puede ser una señal y luego el resto), el total y lo que falta.
 * Lo marcado como pagado antes del 18/12/2026 no tiene importe: sale pagado y sin cantidad, no se inventa.
 */
export const cuentaReserva = (r) => {
  const todos = pagosPorReserva.value.get(r.id) || [], pagos = todos.filter((p) => !p.anulado);
  const pagado = suma(pagos), total = Math.round((visitaPorId.value.get(r.visita)?.precio || 0) * (r.personas || 1) * 100) / 100;
  return { pagos, pagado, total, falta: r.estado === "pagado" ? 0 : Math.max(0, Math.round((total - pagado) * 100) / 100),
    devuelto: suma(todos.filter((p) => p.anulado && String(p.motivo_anulacion).startsWith(DEVUELTO))) };
};
export const resumenVisita = (v) => {
  const r = { reservas: 0, personas: 0, pagado: 0, no_pagado: 0, senal: 0, cobrado: 0, no_fue: 0, avisadas: 0, espera: 0, personasEspera: 0, libres: 0 };
  for (const x of reservasDe.value.get(v.id) || []) {
    if (enEspera(x)) { r.espera++; r.personasEspera += x.personas || 1; continue; }
    r.reservas++; r.personas += x.personas || 1;
    const c = cuentaReserva(x);
    r.cobrado += c.pagado;
    // Quien no fue y no pagó no debe nada; quien pagó y no fue sigue contando como pagado.
    if (x.no_fue) r.no_fue++;
    if (x.estado === "pagado") r.pagado++; else if (!x.no_fue) { r.no_pagado++; if (c.pagado) r.senal++; }
    if (x.avisada) r.avisadas++;
  }
  r.libres = Math.max(0, (v.plazas || 0) - r.personas);
  return r;
};
/** «Concepción García + Felipe Martín»; si solo se sabe cuántos son, «+ 1 acompañante». */
export const nombresAcompanantes = (x) => String(x.acompanantes || "").split(",").map((s) => s.trim()).filter(Boolean);
export const quienesVan = (x, nombre) => {
  const otros = nombresAcompanantes(x);
  const sinNombre = Math.max(0, (x.personas || 1) - 1 - otros.length);
  return [nombre, ...otros].join(" + ") + (sinNombre ? ` + ${sinNombre === 1 ? "1 acompañante" : sinNombre + " acompañantes"}` : "");
};
/** «el 03/12/2026 a las 10:30» (o solo «a las 10:30» en lo antiguo). */
export const textoAviso = (avisada) => {
  const s = String(avisada || "");
  if (!s) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})$/.exec(s);
  return m ? `el ${m[3]}/${m[2]}/${m[1]} a las ${m[4]}` : `a las ${s}`;
};

// --- Etiquetas: qué lleva cada una (según las fotos de los carnets) ---
export const lineasEtiqueta = (item) => {
  const f = familiaPorId.value.get(item.familia);
  if (!f) return [];
  if (item.tipo === "carnet_actividad") {
    const insc = inscripcionPorId.value.get(item.inscripcion);
    const grupo = insc && grupoPorId.value.get(insc.grupo);
    const taller = grupo && tallerPorId.value.get(grupo.taller);
    const alumno = insc && personaPorId.value.get(insc.persona);
    const t = titular(f);
    return [
      `Taller: ${(taller?.nombre || "").toUpperCase()} – ${f.numero}`,
      `Alumno: ${nombreCompleto(alumno).toUpperCase()}`,
      `Socio: ${alumno?.id === t.id ? "El mismo" : nombreCompleto(t).toUpperCase()}`,
      `Domicilio: ${direccion(f)}`,
    ];
  }
  return [String(f.numero), nombreCompleto(titular(f)).toUpperCase(), direccion(f), cpLocalidad(f)];
};
export const descripcionCola = (item) => {
  const f = familiaPorId.value.get(item.familia);
  if (item.tipo === "carnet_actividad") {
    const insc = inscripcionPorId.value.get(item.inscripcion);
    const grupo = insc && grupoPorId.value.get(insc.grupo);
    return { titulo: `${f.numero} · ${nombreCompleto(personaPorId.value.get(insc?.persona))}`, detalle: `Carnet de ${tallerPorId.value.get(grupo?.taller)?.nombre || "taller"}` };
  }
  return { titulo: `${f.numero} · ${nombreCompleto(titular(f))}`, detalle: `Carnet de socio${item.anios ? " " + item.anios : ""}` };
};

// --- Avisos en pantalla ---
/** Comprobación del papel antes de una acción (el servidor también lo comprueba). Si no puede, avisa. */
const permitido = (cosa) => { if (puede(cosa)) return true; avisar(NO_PUEDE[cosa], "error"); return false; };
const NO = (cosa) => ({ ok: false, motivo: NO_PUEDE[cosa] });

export const avisar = (texto, tipo = "ok") => {
  const id = nuevoId();
  store.avisos.push({ id, texto, tipo });
  setTimeout(() => { const i = store.avisos.findIndex((a) => a.id === id); if (i >= 0) store.avisos.splice(i, 1); }, 5000);
};

// --- Registro de acciones sensibles (imprimir, exportar, borrar…) ---
export const anotar = (accion, detalle = "") => { if (store.modo === "servidor") store.anotaciones.push({ accion, detalle: String(detalle) }); };

// --- Acciones ---
export const pendientes = computed(() => store.cola.filter((c) => c.estado === "pendiente"));

const encolar = (datos) => store.cola.push({ id: nuevoId(), estado: "pendiente", fecha: hoyMadrid(), ...datos });
export const encolarCarnet = (familiaId) => encolar({ tipo: "carnet_socio", familia: familiaId });
/** Volver a imprimir el carnet de un taller (Vanesa: «por si lo ha perdido»). No cobra nada otra vez. */
export const encolarCarnetTaller = (inscripcionId) => {
  const i = inscripcionPorId.value.get(inscripcionId);
  if (!i) return;
  if (store.cola.some((c) => c.tipo === "carnet_actividad" && c.inscripcion === inscripcionId && c.estado === "pendiente")) {
    avisar("Ese carnet ya está en la cola de impresión.", "info");
    return;
  }
  encolar({ tipo: "carnet_actividad", familia: i.familia, inscripcion: inscripcionId });
  avisar("Carnet del taller añadido a la cola de impresión. Imprímelo desde «Imprimir etiquetas».");
};

// Pago de la cuota de socio: nunca toca pagos anteriores; añade uno nuevo con el importe vigente.
// El importe por año viene del diálogo de cobro (por defecto, la cuota de la familia); hay quien paga más
// porque quiere y personas mayores que siguen con 4 €. Lo cobrado se guarda tal cual en el pago.
export const IMPORTE_MAXIMO_ANUAL = 100;
export const importeAnualValido = (x) => Number.isFinite(x) && x > 0 && x <= IMPORTE_MAXIMO_ANUAL && Math.round(x * 100) === x * 100;
// Fecha de un cobro: la de hoy si no se dice otra; no puede ser futura ni anterior a 2000.
export const fechaCobroValida = (fecha) => /^\d{4}-\d{2}-\d{2}$/.test(fecha || "") && fecha >= "2000-01-01" && fecha <= hoyMadrid();
export const registrarPago = (familiaId, { desde, hasta, forma, carnet, importeAnual, fecha }) => {
  if (!permitido("general")) return;
  const f = familiaPorId.value.get(familiaId);
  const anios = hasta - desde + 1;
  const porAnio = importeAnual ?? cuotaDe(f);
  if (!importeAnualValido(porAnio)) throw new RangeError("Importe no válido");
  store.pagos.push({ id: nuevoId(), familia: familiaId, tipo: "cuota_socio", desde, hasta, importe: Math.round(porAnio * anios * 100) / 100, forma, fecha: fechaCobroValida(fecha) ? fecha : hoyMadrid(), origen: "app" });
  recalcularPagadoHasta(f);
  // Normalmente no hay carnet nuevo (se sella el año en el dorso); solo si lo piden al cobrar.
  if (carnet) encolar({ tipo: "carnet_socio", familia: familiaId, anios: anios > 1 ? `${desde} y ${hasta}` : String(desde) });
  avisar(carnet ? "Pago guardado. El carnet está en la cola de impresión." : "Pago guardado. Recuerda sellar el año en el carnet.");
};

// «Pagado hasta» sale de los pagos de cuota no anulados (el servidor hace la misma cuenta y es quien manda).
export const recalcularPagadoHasta = (f) => {
  f.pagado_hasta = store.pagos.reduce((m, p) => (p.familia === f.id && p.tipo === "cuota_socio" && !p.anulado ? Math.max(m, p.hasta || 0) : m), 0);
};

// Un pago nunca se borra ni se cambia: se anula con un motivo y queda en el histórico.
export const anularPago = (pagoId, motivo) => {
  if (!permitido("anular")) return;
  const p = store.pagos.find((x) => x.id === pagoId);
  if (!p || p.anulado) return;
  p.anulado = true;
  p.motivo_anulacion = motivo.trim();
  const f = familiaPorId.value.get(p.familia);
  if (f) recalcularPagadoHasta(f);
  avisar("Pago anulado. Sigue en el histórico, tachado.");
};

// --- Papelera: lo borrado se puede recuperar durante 30 días ---
export const DIAS_PAPELERA = 30;
const ETIQUETA_PAPELERA = { familias: "Familia", personas: "Persona", talleres: "Taller", grupos: "Grupo", monitores: "Monitor", visitas: "Visita", notas: "Nota" };
export const enPapelera = computed(() => [
  ...store.familias.filter((x) => x.en_papelera).map((x) => ({ tipo: "familias", x, texto: `Socio nº ${x.numero} · ${direccion(x)}` })),
  ...store.personas.filter((x) => x.en_papelera).map((x) => ({ tipo: "personas", x, texto: nombreCompleto(x) })),
  ...store.talleres.filter((x) => x.en_papelera).map((x) => ({ tipo: "talleres", x, texto: x.nombre })),
  ...store.monitores.filter((x) => x.en_papelera).map((x) => ({ tipo: "monitores", x, texto: x.nombre })),
  ...store.grupos.filter((x) => x.en_papelera).map((x) => ({ tipo: "grupos", x, texto: `${tallerPorId.value.get(x.taller)?.nombre || "Taller"} · Grupo ${x.numero} · ${x.dias}` })),
  ...store.notas.filter((x) => x.en_papelera).map((x) => ({ tipo: "notas", x, texto: x.texto.length > 70 ? x.texto.slice(0, 70) + "…" : x.texto })),
  ...store.visitas.filter((x) => x.en_papelera).map((x) => ({ tipo: "visitas", x, texto: `${x.titulo} · ${x.fecha.slice(8, 10)}/${x.fecha.slice(5, 7)}/${x.fecha.slice(0, 4)}` })),
].map((e) => ({ ...e, etiqueta: ETIQUETA_PAPELERA[e.tipo], dias: diasQueQuedan(e.x.en_papelera) })).sort((a, b) => a.dias - b.dias));
export const diasQueQuedan = (fecha) => {
  const t = new Date(String(fecha).replace(" ", "T")).getTime();
  return Number.isNaN(t) ? DIAS_PAPELERA : Math.max(0, Math.ceil(DIAS_PAPELERA - (Date.now() - t) / 86400000));
};
export const mandarAPapelera = (tipo, id) => {
  if (tipo !== "notas" && !permitido("papelera")) return;
  const x = store[tipo].find((r) => r.id === id);
  if (!x || x.en_papelera) return;
  x.en_papelera = new Date().toISOString().replace("T", " "); // el servidor pone su propia fecha
  avisar(`Enviado a la papelera. Se puede recuperar durante ${DIAS_PAPELERA} días.`);
};
export const recuperarDePapelera = (tipo, id) => {
  if (tipo !== "notas" && !permitido("papelera")) return;
  const x = store[tipo].find((r) => r.id === id);
  if (!x || !x.en_papelera) return;
  x.en_papelera = "";
  avisar("Recuperado de la papelera.");
};

// --- Alta y cambios de familias y personas ---
export const siguienteNumero = () => store.familias.reduce((m, f) => Math.max(m, f.numero || 0), 0) + 1;
/**
 * Números de socio libres por debajo del último (Vanesa, 13/12/2026: «para recuperarlos y que no se suban mucho»).
 * Cuentan como ocupados los de la papelera: quedan libres cuando se vacía (a los 30 días).
 */
export const numerosLibres = computed(() => {
  const usados = new Set(store.familias.map((f) => f.numero));
  const libres = [];
  for (let n = 1; n < siguienteNumero(); n++) if (!usados.has(n)) libres.push(n);
  return libres;
});
export const familiaVacia = () => ({ numero: siguienteNumero(), calle: "", portal: "", piso: "", cp: "05003", localidad: "Ávila", en_barrio: true, telefono: "", observaciones: "", fecha_alta: hoyMadrid(), baja: false, fecha_baja: "", cuota_especial: 0, colaborador: false });
export const personaVacia = (rol = "titular") => ({ rol, nombre: "", apellidos: "", dni: "", nacimiento: "", telefono: "", correo: "", profesion: "" });

/** Aviso, mientras se escribe, si ese nº de socio ya es de otra familia (también si está en la papelera). */
export const avisoNumero = (numero, idActual = null) => {
  const n = Number(numero);
  if (!Number.isInteger(n) || n < 1) return "";
  const otra = store.familias.find((f) => f.numero === n && f.id !== idActual);
  if (!otra) return "";
  const libre = numerosLibres.value[0];
  return `El nº ${n} ya es de la familia de ${nombreCompleto(titular(otra))}`
    + (otra.en_papelera ? " (en la papelera: queda libre cuando se vacíe, a los 30 días)" : "")
    + `. Elige otro${libre ? `: el primero libre es el ${libre}` : ""} o el siguiente, el ${siguienteNumero()}.`;
};

/** Comprueba y limpia los datos de una familia. Devuelve { errores: {campo: texto}, datos }. */
export const revisarFamilia = (d, idActual = null) => {
  const errores = {}, datos = { ...d };
  const n = Number(d.numero);
  if (!Number.isInteger(n) || n < 1) errores.numero = "Escribe un número de socio (1 o más).";
  else if (avisoNumero(n, idActual)) errores.numero = avisoNumero(n, idActual);
  datos.numero = n;
  if (!String(d.calle || "").trim()) errores.calle = "Escribe la calle.";
  const tel = normalizarTelefono(d.telefono);
  if (tel.dudoso) errores.telefono = "Revisa el teléfono: tiene que tener 9 cifras.";
  datos.telefono = tel.valor;
  if (tel.otros?.length) datos.observaciones = [d.observaciones, "Otros teléfonos: " + tel.otros.join(", ")].filter(Boolean).join("\n");
  const cp = normalizarCp(d.cp);
  if (cp.dudoso) errores.cp = "El código postal tiene 5 cifras.";
  datos.cp = cp.valor;
  datos.localidad = normalizarLocalidad(d.localidad).valor;
  for (const c of ["fecha_alta", "fecha_baja"]) {
    const fe = normalizarFecha(d[c]);
    if (fe.dudoso) errores[c] = "Fecha que no se entiende. Escríbela como 07/03/2026.";
    datos[c] = fe.valor;
  }
  if (d.baja && !datos.fecha_baja) datos.fecha_baja = hoyMadrid();
  if (!d.baja) datos.fecha_baja = "";
  datos.cuota_especial = Number(d.cuota_especial) || 0;
  for (const c of ["calle", "portal", "piso", "observaciones"]) datos[c] = String(datos[c] || "").trim();
  return { errores, datos };
};

/** Comprueba y limpia los datos de una persona. Un DNI con la letra mal no se acepta; otros documentos sí. */
export const revisarPersona = (d) => {
  const errores = {}, datos = { ...d };
  if (!String(d.nombre || "").trim()) errores.nombre = "Escribe el nombre.";
  const dni = normalizarDni(d.dni);
  if (dni.dudoso && /no corresponde/.test(dni.motivo)) errores.dni = dni.motivo + ". Revísalo.";
  datos.dni = dni.valor;
  const tel = normalizarTelefono(d.telefono);
  if (tel.dudoso) errores.telefono = "Revisa el teléfono: tiene que tener 9 cifras.";
  datos.telefono = tel.valor;
  const nac = normalizarFecha(d.nacimiento);
  if (nac.dudoso) errores.nacimiento = "Fecha que no se entiende. Escríbela como 07/03/1950.";
  datos.nacimiento = nac.valor;
  // Correo: solo en la persona titular (José Luis, 4/12/2026)
  datos.correo = d.rol === "titular" ? normalizarCorreo(d.correo) : "";
  if (datos.correo && !correoValido(datos.correo)) errores.correo = "Revisa el correo: tiene que ser como nombre@ejemplo.es.";
  for (const c of ["nombre", "apellidos", "profesion"]) datos[c] = String(datos[c] || "").trim();
  return { errores, datos };
};

const DUPLICADO_DNI = (dni, personaId) => dni && store.personas.find((p) => !p.en_papelera && p.dni === dni && p.id !== personaId);
/** Aviso (no error) si el DNI ya está en otra persona. */
export const avisoDni = (dni, personaId = null) => {
  const otra = DUPLICADO_DNI(dni, personaId);
  if (!otra) return "";
  const fam = familiaPorId.value.get(otra.familia);
  return `Ese DNI ya lo tiene ${nombreCompleto(otra)}${fam ? " (socio nº " + fam.numero + ")" : ""}.`;
};

export const crearFamilia = (datosFamilia, datosTitular) => {
  if (!permitido("socios")) return null;
  const id = nuevoId();
  store.familias.push({ id, ...datosFamilia, pagado_hasta: 0, en_papelera: "", origen: "" });
  store.personas.push({ id: nuevoId(), familia: id, ...datosTitular, rol: "titular", en_papelera: "" });
  if (store.ajustes.carnetAlDarDeAlta) encolarCarnet(id);
  avisar(`Familia nº ${datosFamilia.numero} dada de alta.` + (store.ajustes.carnetAlDarDeAlta ? " Su carnet está en la cola de impresión." : "") + " Ahora puedes cobrarle la cuota.");
  return id;
};
export const cambiarFamilia = (id, datos) => {
  const f = familiaPorId.value.get(id);
  if (!f || !permitido("socios")) return;
  for (const [k, v] of Object.entries(datos)) if (f[k] !== v) f[k] = v;
  avisar("Datos guardados.");
};
/** Correo de la persona titular, desde «Cambiar datos» de la familia. Devuelve el error (texto) o "". */
export const cambiarCorreoTitular = (familiaId, correo) => {
  const t = (personasDe.value.get(familiaId) || []).find((p) => p.rol === "titular");
  if (!puede("socios")) return NO_PUEDE.socios;
  if (!t) return "La familia no tiene titular: añádela en «Personas de la familia».";
  const c = normalizarCorreo(correo);
  if (c && !correoValido(c)) return "Revisa el correo: tiene que ser como nombre@ejemplo.es.";
  if ((t.correo || "") !== c) t.correo = c;
  return "";
};
export const guardarPersona = (familiaId, personaId, datos) => {
  if (!permitido("socios")) return;
  if (personaId) {
    const p = personaPorId.value.get(personaId);
    for (const [k, v] of Object.entries(datos)) if (p[k] !== v) p[k] = v;
    avisar("Datos de la persona guardados.");
  } else {
    store.personas.push({ id: nuevoId(), familia: familiaId, ...datos, en_papelera: "" });
    avisar(`${datos.nombre} añadida a la familia.`);
  }
};

// Para apuntarse a un taller hay que tener pagada la cuota de socio del año (confirmado por Vanesa, 3/12/2026).
export const puedeApuntarse = (f) => (f.baja ? { ok: false, motivo: `La familia nº ${f.numero} está de baja. Para apuntarse hay que darla de alta otra vez en su ficha.` } : alDia(f) ? { ok: true } : { ok: false, motivo: `La familia nº ${f.numero} no ha pagado la cuota de socio de ${ANIO}. Para apuntarse a un taller hay que tener pagada la cuota del año.` });

export const inscribir = (grupoId, personaId, { aunqueEsteCompleto = false } = {}) => {
  if (!puede("general")) return NO("general");
  const p = personaPorId.value.get(personaId), f = familiaPorId.value.get(p.familia), g = grupoPorId.value.get(grupoId);
  const permiso = puedeApuntarse(f);
  if (!permiso.ok) return permiso;
  if ((inscripcionesDe.value.get(grupoId) || []).some((i) => i.persona === personaId)) return { ok: false, motivo: `${nombreCompleto(p)} ya está en este grupo.` };
  const o = ocupacion(g);
  const lleno = vaAEspera({ libres: o.libres, esperando: o.espera, sinLimite: o.sinLimite }) && !aunqueEsteCompleto;
  store.inscripciones.push({ id: nuevoId(), grupo: grupoId, persona: personaId, familia: f.id, estado: lleno ? "lista_espera" : "confirmado", fecha: hoyMadrid(), nota: "", carnet_entregado: false });
  avisar(lleno ? `${o.lleno ? "El grupo está lleno" : "Hay gente esperando"}: ${nombreCompleto(p)} queda en lista de espera.` : `${nombreCompleto(p)} apuntada al grupo.`);
  return { ok: true };
};

/**
 * «Del curso pasado» (Vanesa, 13/12/2026): quienes estaban en el grupo del que se copió este y todavía no se han
 * apuntado aquí. Tienen un día para apuntarse antes que nadie (no se les guarda la plaza); los que no vengan
 * se apuntan después como cualquiera.
 */
export const delCursoPasado = (grupoId) => {
  const g = grupoPorId.value.get(grupoId);
  if (!g?.viene_de) return [];
  const yaCopiadas = new Set(store.inscripciones.filter((i) => i.viene_de).map((i) => i.viene_de));
  const yaEstan = new Set((inscripcionesDe.value.get(grupoId) || []).map((i) => i.persona));
  return (inscripcionesDe.value.get(g.viene_de) || [])
    .filter((i) => i.estado !== "lista_espera" && !yaCopiadas.has(i.id) && !yaEstan.has(i.persona))
    .map((i) => { const p = personaPorId.value.get(i.persona), f = familiaPorId.value.get(i.familia); return { id: i.id, persona: i.persona, familia: i.familia, nombre: nombreCompleto(p), pila: p?.nombre || "", numero: f?.numero, telefono: f?.telefono || "", alDia: f ? alDia(f) : false }; })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
};
/** Apunta a alguien del curso pasado en el grupo nuevo (con «viene_de», como al preparar el cuatrimestre). */
export const renovarInscripcion = (grupoId, anteriorId) => {
  const antes = inscripcionPorId.value.get(anteriorId), g = grupoPorId.value.get(grupoId);
  if (!antes || !g || g.viene_de !== antes.grupo) return { ok: false, motivo: "Esa persona no estaba en el grupo del curso pasado." };
  const p = personaPorId.value.get(antes.persona);
  if ((inscripcionesDe.value.get(grupoId) || []).some((i) => i.persona === antes.persona)) return { ok: false, motivo: `${nombreCompleto(p)} ya está en este grupo.` };
  const lleno = ocupacion(g).lleno;
  store.inscripciones.push({ id: nuevoId(), grupo: grupoId, persona: antes.persona, familia: antes.familia, estado: lleno ? "lista_espera" : "confirmado", fecha: hoyMadrid(),
    nota: antes.nota || "", carnet_entregado: false, carnet_sellado: false, viene_de: antes.id });
  avisar(lleno ? `El grupo está lleno: ${nombreCompleto(p)} queda en lista de espera.` : `${nombreCompleto(p)} apuntada al grupo (estaba el curso pasado).`);
  return { ok: true };
};

// --- Talleres, grupos y monitores: crear y cambiar ---
const HORA =/^([01]\d|2[0-3]):[0-5]\d$/;
const limpio = (s, max) => String(s ?? "").trim().slice(0, max);

/** Comprueba el nombre de un taller (no puede repetirse entre los que hay). */
export const revisarTaller = (d, idActual = null) => {
  const errores = {}, datos = { nombre: limpio(d.nombre, 100), nota: limpio(d.nota, 1000) };
  if (!datos.nombre) errores.nombre = "Escribe el nombre del taller.";
  else if (talleresVivos.value.some((t) => t.id !== idActual && normal(t.nombre) === normal(datos.nombre))) errores.nombre = `Ya hay un taller que se llama «${datos.nombre}».`;
  return { errores, datos };
};
export const guardarTaller = (id, datos) => {
  if (!permitido("talleres")) return null;
  if (id) {
    const t = tallerPorId.value.get(id);
    for (const [k, v] of Object.entries(datos)) if (t[k] !== v) t[k] = v;
    avisar("Taller guardado.");
    return id;
  }
  const nuevo = nuevoId();
  store.talleres.push({ id: nuevo, ...datos, origen: "", en_papelera: "" });
  avisar(`Taller «${datos.nombre}» creado. Ahora añade sus grupos.`);
  return nuevo;
};
/** Un taller solo se borra si no le quedan grupos (así no se pierde a nadie apuntado). */
export const borrarTaller = (id) => {
  if (!puede("talleres") || !puede("papelera")) return NO("talleres");
  const n = gruposVivos.value.filter((g) => g.taller === id).length;
  if (n) return { ok: false, motivo: `Este taller tiene ${n === 1 ? "1 grupo" : n + " grupos"} (contando los de otros cuatrimestres). Borra antes los grupos.` };
  mandarAPapelera("talleres", id);
  return { ok: true };
};

/** Datos de partida de un grupo nuevo: los del último grupo del taller (suelen parecerse). */
export const grupoVacio = (tallerId) => {
  const gs = gruposDe.value.get(tallerId) || [];
  const ultimo = gs.reduce((m, g) => (!m || g.numero > m.numero ? g : m), null);
  const otro = gruposDelCuatrimestre.value[0] || store.grupos.find(viva);
  return { taller: tallerId, numero: (ultimo?.numero || 0) + 1, dias: "", hora_inicio: "", hora_fin: "", sala: ultimo?.sala || "",
    aforo: ultimo?.aforo || 15, precio: ultimo?.precio ?? otro?.precio ?? 60, periodo: ultimo?.periodo || nombreCuatrimestre(cuatrimestre.value), monitores: [...(ultimo?.monitores || [])], monitorNuevo: "", nota: "" };
};
/** Comprueba los datos de un grupo. Devuelve { errores: {campo: texto}, datos }. */
export const revisarGrupo = (d, idActual = null) => {
  const errores = {};
  const datos = { taller: d.taller, numero: Number(d.numero), dias: limpio(d.dias, 100), hora_inicio: limpio(d.hora_inicio, 5), hora_fin: limpio(d.hora_fin, 5),
    sala: limpio(d.sala, 100), aforo: Number(d.aforo), precio: Number(d.precio), periodo: limpio(d.periodo, 100), monitores: [...new Set(d.monitores || [])].slice(0, 10), monitorNuevo: limpio(d.monitorNuevo, 100), nota: limpio(d.nota, 2000) };
  if (!Number.isInteger(datos.numero) || datos.numero < 1) errores.numero = "Pon un número de grupo (1 o más).";
  else if ((gruposDe.value.get(d.taller) || []).some((g) => g.id !== idActual && g.numero === datos.numero)) errores.numero = `Ya hay un grupo ${datos.numero} en este taller.`;
  if (!datos.dias) errores.dias = "Escribe qué días es (por ejemplo: Lunes y miércoles).";
  if (!HORA.test(datos.hora_inicio)) errores.hora_inicio = "Pon la hora de empezar.";
  if (!HORA.test(datos.hora_fin)) errores.hora_fin = "Pon la hora de terminar.";
  else if (!errores.hora_inicio && datos.hora_fin <= datos.hora_inicio) errores.hora_fin = "Tiene que terminar después de empezar.";
  if (!Number.isInteger(datos.aforo) || datos.aforo < 0 || datos.aforo > 500) errores.aforo = "Pon cuántas plazas hay (de 1 a 500), o marca «Sin límite de plazas».";
  if (!Number.isFinite(datos.precio) || datos.precio < 0 || datos.precio > 1000 || Math.round(datos.precio * 100) !== datos.precio * 100) errores.precio = "Pon el precio en euros (0 si es gratis con el carnet de socio).";
  return { errores, datos };
};
// «Otro monitor»: si se escribe un nombre, se da de alta (o se usa el que ya se llame así) y se añade al grupo.
export const guardarGrupo = (id, { monitorNuevo, ...datos }) => {
  if (!permitido("talleres")) return null;
  if (monitorNuevo) { const m = crearMonitor(monitorNuevo); if (m && !datos.monitores.includes(m)) datos.monitores = [...datos.monitores, m]; }
  if (id) {
    const g = grupoPorId.value.get(id);
    for (const [k, v] of Object.entries(datos)) if (g[k] !== v) g[k] = v;
    avisar("Grupo guardado.");
    return id;
  }
  const nuevo = nuevoId();
  store.grupos.push({ id: nuevo, ...datos, origen: "", en_papelera: "" });
  avisar(`Grupo ${datos.numero} creado. Ya se puede apuntar gente.`);
  return nuevo;
};
/**
 * Prepara el cuatrimestre siguiente al que está en curso: copia los grupos (días, hora, sala, plazas, precio, monitores)
 * y, si se quiere, sus alumnos (salen sin pagar hasta que paguen) y su lista de espera. Se puede repetir sin duplicar.
 */
export const siguienteCuatrimestre = computed(() => cuatrimestreSiguiente(cuatrimestreEnCursoAhora.value));
export const planSiguienteCuatrimestre = (opciones) => planCuatrimestre({ grupos: gruposVivos.value, inscripciones: store.inscripciones.filter(inscripcionCuenta),
  origen: cuatrimestreEnCursoAhora.value, destino: siguienteCuatrimestre.value, nuevoId, ...opciones });
export const prepararCuatrimestre = (opciones) => {
  if (!permitido("talleres")) return null;
  const destino = siguienteCuatrimestre.value;
  const plan = planSiguienteCuatrimestre(opciones);
  store.grupos.push(...plan.grupos);
  store.inscripciones.push(...plan.inscripciones);
  anotar("Preparó el cuatrimestre", `${nombreCuatrimestre(destino)} · ${plan.grupos.length} grupos · ${plan.inscripciones.length} alumnos`);
  cuatrimestreElegido.value = claveCuatrimestre(destino);
  const espera = plan.inscripciones.filter((i) => i.estado === "lista_espera").length, alumnos = plan.inscripciones.length - espera;
  avisar(`Preparado «${nombreCuatrimestre(destino)}»: ${plan.grupos.length === 1 ? "1 grupo" : plan.grupos.length + " grupos"}, ${alumnos === 1 ? "1 alumno" : alumnos + " alumnos"}`
    + (espera ? ` y ${espera === 1 ? "1 persona" : espera + " personas"} en espera.` : "."));
  return plan;
};

/** Un grupo solo se borra si no tiene a nadie apuntado ni en espera. */
export const borrarGrupo = (id) => {
  if (!puede("talleres") || !puede("papelera")) return NO("talleres");
  const n = (inscripcionesDe.value.get(id) || []).length;
  if (n) return { ok: false, motivo: `En este grupo hay ${n === 1 ? "1 persona" : n + " personas"} (apuntadas o en espera). Dales de baja antes de borrarlo.` };
  mandarAPapelera("grupos", id);
  return { ok: true };
};
export const crearMonitor = (nombre, telefono = "") => {
  const n = limpio(nombre, 100);
  if (!n) return null;
  const igual = monitoresVivos.value.find((m) => normal(m.nombre) === normal(n));
  if (igual) return igual.id;
  const id = nuevoId();
  store.monitores.push({ id, nombre: n, telefono: normalizarTelefono(telefono).valor || "", numero_socio: 0, nota: "", origen: "", en_papelera: "" });
  avisar(`Monitor «${n}» añadido.`);
  return id;
};

// --- Monitores: datos y pagos ---
export const revisarMonitor = (d, idActual = null) => {
  const errores = {}, datos = { nombre: limpio(d.nombre, 100), telefono: "", nota: limpio(d.nota, 1000) };
  if (!datos.nombre) errores.nombre = "Escribe el nombre del monitor.";
  else if (monitoresVivos.value.some((m) => m.id !== idActual && normal(m.nombre) === normal(datos.nombre))) errores.nombre = `Ya hay un monitor que se llama «${datos.nombre}».`;
  const tel = normalizarTelefono(d.telefono);
  if (tel.dudoso) errores.telefono = "Revisa el teléfono: tiene que tener 9 cifras.";
  datos.telefono = tel.valor || "";
  // Todos los monitores son socios (Vanesa, 18/12/2026); si aún no se sabe el número, se puede dejar vacío.
  datos.numero_socio = Number(d.numero_socio) || 0;
  if (datos.numero_socio && !familiasVivas.value.some((f) => f.numero === datos.numero_socio)) errores.numero_socio = "No hay ningún socio con ese número.";
  return { errores, datos };
};
export const guardarMonitor = (id, datos) => {
  if (!permitido("monitores")) return null;
  if (id) {
    const m = monitorPorId.value.get(id);
    for (const [k, v] of Object.entries(datos)) if (m[k] !== v) m[k] = v;
    avisar("Datos del monitor guardados.");
    return id;
  }
  const nuevo = nuevoId();
  store.monitores.push({ id: nuevo, ...datos, origen: "", en_papelera: "" });
  avisar(`Monitor «${datos.nombre}» añadido.`);
  return nuevo;
};
/** Un monitor solo se borra si ya no da ningún grupo (sus pagos se quedan mientras esté en la papelera). */
export const borrarMonitor = (id) => {
  if (!puede("papelera")) return NO("papelera");
  const n = gruposDeMonitor(id).length;
  if (n) return { ok: false, motivo: `Da ${n === 1 ? "1 grupo" : n + " grupos"}. Pon otro monitor en esos grupos antes de borrarlo.` };
  mandarAPapelera("monitores", id);
  return { ok: true };
};
export const IMPORTE_MAXIMO_MONITOR = 10000;
export const revisarPagoMonitor = (d) => {
  const errores = {};
  const datos = { importe: Number(d.importe), forma: d.forma, fecha: d.fecha, mes: d.mes || "", clases: 0, taller: d.taller || "", nota: limpio(d.nota, 500) };
  if (d.tipo === "clases") {
    datos.clases = Number(d.clases);
    if (!Number.isInteger(datos.clases) || datos.clases < 1 || datos.clases > 200) errores.clases = "Pon cuántas clases (1 o más).";
  }
  if (!Number.isFinite(datos.importe) || datos.importe <= 0 || datos.importe > IMPORTE_MAXIMO_MONITOR || Math.round(datos.importe * 100) !== datos.importe * 100) errores.importe = "Escribe cuánto se le paga (más de 0 €).";
  if (!["efectivo", "transferencia", "bizum"].includes(datos.forma)) errores.forma = "Elige cómo se le paga.";
  if (!fechaCobroValida(datos.fecha)) errores.fecha = "Pon una fecha de hoy o anterior.";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(datos.mes)) errores.mes = "Elige de qué mes es el pago.";
  return { errores, datos };
};
/** Pago a un monitor: se añade al histórico (nunca se cambia uno anterior). Devuelve su id. */
export const registrarPagoMonitor = (monitorId, datos) => {
  if (!permitido("monitores")) return null;
  const id = nuevoId();
  store.pagosMonitores.push({ id, monitor: monitorId, ...datos, anulado: false, motivo_anulacion: "" });
  avisar("Pago al monitor guardado. Puedes imprimir el recibí para que lo firme.");
  return id;
};
export const anularPagoMonitor = (id, motivo) => {
  if (!permitido("anular")) return;
  const p = store.pagosMonitores.find((x) => x.id === id);
  if (!p || p.anulado) return;
  p.anulado = true;
  p.motivo_anulacion = String(motivo || "").trim().slice(0, 300);
  avisar("Pago anulado. Sigue en el histórico, tachado.");
};

// --- Notas del equipo (bloc de notas compartido) ---
// Arriba las fijadas; luego las pendientes, de la más nueva a la más antigua. Las hechas van aparte.
const fechaNota = (x) => String(x.created || "");
export const notasPendientes = computed(() => store.notas.filter((x) => viva(x) && !x.hecha)
  .sort((a, b) => Number(!!b.fijada) - Number(!!a.fijada) || fechaNota(b).localeCompare(fechaNota(a))));
export const notasHechas = computed(() => store.notas.filter((x) => viva(x) && x.hecha).sort((a, b) => fechaNota(b).localeCompare(fechaNota(a))));
/** Las que piden recordarse hoy o antes y siguen sin hacer. */
export const notasParaHoy = computed(() => notasPendientes.value.filter((x) => x.recordar && x.recordar <= hoyMadrid()));
/** Nombre de quien escribió la nota (con servidor, de la lista de gestores). */
export const autorNota = (x) => {
  if (x.autorNombre) return x.autorNombre;
  const g = store.gestores.find((u) => u.id === x.autor);
  return g ? g.name || g.email : "";
};
export const crearNota = (texto, recordar = "", autorNombre = "") => {
  const t = limpio(texto, 2000);
  if (!t) return false;
  store.notas.push({ id: nuevoId(), texto: t, recordar: /^\d{4}-\d{2}-\d{2}$/.test(recordar) ? recordar : "", fijada: false, hecha: false,
    autorNombre, hecha_por: "", created: new Date().toISOString().replace("T", " "), en_papelera: "" });
  avisar(recordar ? "Nota guardada. Ese día saldrá en el Inicio." : "Nota guardada.");
  return true;
};
export const cambiarNota = (id, cambios) => {
  const x = store.notas.find((n) => n.id === id);
  if (!x) return;
  if ("texto" in cambios) { const t = limpio(cambios.texto, 2000); if (!t) return; x.texto = t; }
  if ("recordar" in cambios) x.recordar = /^\d{4}-\d{2}-\d{2}$/.test(cambios.recordar) ? cambios.recordar : "";
  if ("fijada" in cambios) x.fijada = !!cambios.fijada;
  if ("hecha" in cambios) x.hecha = !!cambios.hecha;
};

// --- Bajas y lista de espera ---
// Dar de baja no borra nada: la inscripción queda como «baja» y, si pagó, el pago sigue en el histórico.
export const darDeBajaInscripcion = (id, motivo = "") => {
  const i = inscripcionPorId.value.get(id);
  if (!i || i.estado === "baja") return;
  const enEspera = i.estado === "lista_espera";
  i.estado = "baja";
  i.motivo_baja = limpio(motivo, 300);
  i.fecha_baja = hoyMadrid();
  const nombre = nombreCompleto(personaPorId.value.get(i.persona));
  avisar(enEspera ? `${nombre} ya no está en la lista de espera.` : `${nombre} dada de baja del grupo.`);
};
/** La nota de un alumno en un grupo («Nueva este año», «Trae su material»…). */
export const cambiarNotaInscripcion = (id, nota) => {
  const i = inscripcionPorId.value.get(id);
  if (!i) return;
  const nueva = limpio(nota, 2000);
  if (i.nota === nueva) return;
  i.nota = nueva;
  avisar(nueva ? "Nota guardada." : "Nota quitada.");
};
/** De la lista de espera al grupo (aunque esté lleno: lo decide quien gestiona). */
export const pasarAlGrupo = (id) => {
  const i = inscripcionPorId.value.get(id);
  if (!i || i.estado !== "lista_espera") return;
  i.estado = "confirmado";
  avisar(`${nombreCompleto(personaPorId.value.get(i.persona))} pasa al grupo. Ahora puedes cobrarle.`);
};

// El importe es el precio del grupo salvo que se cobre otro (p. ej. la parte proporcional de quien entra a mitad).
/**
 * ¿Esta persona ya tiene carnet de este taller? (Vanesa, 4/12/2026: el carnet de actividad se sella cada
 * cuatrimestre en la cuadrícula del dorso; solo se hace la primera vez). Cuenta si en este taller, en cualquier
 * cuatrimestre, se le entregó (lo importado con «X») o se le mandó a imprimir.
 */
export const tieneCarnetDeTaller = (inscripcionId) => {
  const i = inscripcionPorId.value.get(inscripcionId), g = i && grupoPorId.value.get(i.grupo);
  if (!g) return false;
  const delTaller = store.inscripciones.filter((x) => x.persona === i.persona && grupoPorId.value.get(x.grupo)?.taller === g.taller);
  const ids = new Set(delTaller.map((x) => x.id));
  return delTaller.some((x) => x.carnet_entregado) || store.cola.some((c) => c.tipo === "carnet_actividad" && ids.has(c.inscripcion) && c.estado !== "descartado");
};
export const cobrarTaller = (inscripcionId, { forma, carnet, importe, fecha, nota }) => {
  if (!permitido("general")) return;
  const insc = inscripcionPorId.value.get(inscripcionId), g = grupoPorId.value.get(insc.grupo);
  const cantidad = Number.isFinite(importe) && importe > 0 ? Math.round(importe * 100) / 100 : g.precio;
  store.pagos.push({ id: nuevoId(), familia: insc.familia, tipo: "taller", inscripcion: insc.id, importe: cantidad, forma, fecha: fechaCobroValida(fecha) ? fecha : hoyMadrid(), origen: "app", ...(nota ? { nota } : {}) });
  if (insc.estado === "preinscrito") insc.estado = "confirmado";
  if (carnet) encolar({ tipo: "carnet_actividad", familia: insc.familia, inscripcion: insc.id });
  avisar(carnet ? "Pago del taller guardado. El carnet está en la cola de impresión." : "Pago del taller guardado. Sella el cuatrimestre en su carnet.");
};
/** Marca o quita «carnet sellado» de un alumno en este cuatrimestre (Vanesa, 4/12/2026: quien paga por transferencia
 *  tiene que pasar a que le sellen el carnet; así se ve a quién le falta). */
export const marcarSellado = (inscripcionId, sellado) => {
  const i = inscripcionPorId.value.get(inscripcionId);
  if (!i || !!i.carnet_sellado === !!sellado) return;
  i.carnet_sellado = !!sellado;
};
/**
 * Corregir el pago de un taller (Vanesa, 4/12/2026: «por si se equivocan de día de pago al ponerlo»). Un pago no se
 * cambia nunca: se anula el que estaba mal (con el motivo) y se guarda uno nuevo con los datos buenos. Los dos quedan
 * en el histórico y en el registro.
 */
const FORMAS_PAGO = ["transferencia", "bizum", "efectivo"];
const NOMBRE_FORMA = { transferencia: "transferencia", bizum: "Bizum", efectivo: "efectivo", sin_dato: "sin dato" };
/** Anula el pago que estaba mal y guarda el bueno. Devuelve { ok, motivo, cambios }. */
const corregir = (p, { forma, importe, fecha, motivo }, { maximo = 1000, formas = FORMAS_PAGO } = {}) => {
  const cantidad = Math.round(Number(importe) * 100) / 100;
  if (!(cantidad > 0 && cantidad <= maximo)) return { ok: false, motivo: "Escribe una cantidad mayor que 0." };
  if (!fechaCobroValida(fecha)) return { ok: false, motivo: "Pon una fecha de hoy o anterior." };
  if (!formas.includes(forma)) return { ok: false, motivo: "Elige cómo ha pagado." };
  if (forma === p.forma && cantidad === p.importe && fecha === p.fecha) return { ok: false, motivo: "No has cambiado nada." };
  const cambios = [p.fecha !== fecha && `fecha ${fechaCorta(p.fecha)} → ${fechaCorta(fecha)}`, p.forma !== forma && `forma ${NOMBRE_FORMA[p.forma] || p.forma} → ${NOMBRE_FORMA[forma]}`,
    p.importe !== cantidad && `importe ${p.importe} € → ${cantidad} €`].filter(Boolean).join(", ");
  const porque = limpio(motivo, 200);
  p.anulado = true;
  p.motivo_anulacion = limpio(`Corregido (${cambios})${porque ? ": " + porque : ""}`, 300);
  store.pagos.push({ id: nuevoId(), familia: p.familia, tipo: p.tipo, inscripcion: p.inscripcion, importe: cantidad, forma, fecha, origen: "app",
    nota: limpio(`Corrige un pago anterior (${cambios}).${p.nota ? " " + p.nota : ""}`, 500) });
  avisar("Pago corregido. El anterior queda en el histórico, anulado.");
  return { ok: true, cambios };
};
export const corregirPagoTaller = (pagoId, datos) => {
  if (!puede("anular")) return NO("anular");
  const p = store.pagos.find((x) => x.id === pagoId);
  if (!p || p.anulado || p.tipo !== "taller") return { ok: false, motivo: "Ese pago ya no está." };
  const res = corregir(p, datos);
  if (!res.ok) return res;
  const i = inscripcionPorId.value.get(p.inscripcion), g = i && grupoPorId.value.get(i.grupo), t = g && tallerPorId.value.get(g.taller);
  anotar("Corrigió un pago de taller", `${nombreCompleto(personaPorId.value.get(i?.persona))} · ${t?.nombre || ""}, grupo ${g?.numero ?? ""} · ${res.cambios}`);
  return { ok: true };
};

// Marcar avisada guarda el día y la hora del aviso (Vanesa: «fecha y hora del aviso»).
export const cambiarReserva = (reservaId, cambios) => {
  const r = store.reservas.find((x) => x.id === reservaId);
  if (cambios.avisada === true) cambios = { ...cambios, avisada: `${hoyMadrid()} ${horaMinutoMadrid()}` };
  Object.assign(r, cambios);
};

// --- Pagos de visitas y excursiones (Vanesa, 18/12/2026) ---
// «Que conste el día que ha pagado y la cantidad»; en las excursiones se paga primero una señal y luego el resto.
// Son pagos como los demás: no se cambian ni se borran, se anulan. Los lleva quien lleva la visita o la excursión.
const reservaPorId = (id) => store.reservas.find((x) => x.id === id);
const permisoReserva = (r) => palabrasDe(visitaPorId.value.get(r.visita)).permiso;
const queReserva = (r) => `${visitaPorId.value.get(r.visita)?.titulo || ""} · socio nº ${familiaPorId.value.get(r.familia)?.numero ?? ""}`;
/** Guarda un pago. «completo»: con esto queda todo pagado; si no, es una señal (salvo que ya llegue al total). */
export const cobrarReserva = (reservaId, { importe, fecha, forma = "sin_dato", completo = true }) => {
  const r = reservaPorId(reservaId), p = r && permisoReserva(r);
  if (!r) return { ok: false, motivo: "Esa reserva ya no está." };
  if (!puede(p)) return NO(p);
  const cantidad = Math.round(Number(importe) * 100) / 100;
  if (!(cantidad > 0 && cantidad <= 20000)) return { ok: false, motivo: "Escribe una cantidad mayor que 0." };
  if (!fechaCobroValida(fecha)) return { ok: false, motivo: "Pon una fecha de hoy o anterior." };
  const antes = cuentaReserva(r), todo = completo || (antes.total > 0 && antes.pagado + cantidad >= antes.total);
  store.pagos.push({ id: nuevoId(), familia: r.familia, tipo: esExcursion(visitaPorId.value.get(r.visita)) ? "excursion" : "visita", inscripcion: r.id, importe: cantidad, forma, fecha, origen: "app",
    nota: todo ? (antes.pagado ? "Resto" : "") : "Señal" });
  if (todo) Object.assign(r, { estado: "pagado", fecha_pago: fecha });
  avisar(todo ? "Pago guardado." : "Señal guardada. Falta el resto.");
  return { ok: true };
};
export const corregirPagoReserva = (pagoId, datos) => {
  const p = store.pagos.find((x) => x.id === pagoId), r = p && reservaPorId(p.inscripcion);
  if (!r || p.anulado) return { ok: false, motivo: "Ese pago ya no está." };
  if (!puede(permisoReserva(r))) return NO(permisoReserva(r));
  const antes = cuentaReserva(r).pagado;
  const res = corregir(p, datos, { maximo: 20000, formas: [...FORMAS_PAGO, "sin_dato"] });
  if (!res.ok) return res;
  const ahora = cuentaReserva(r);
  // Si al corregir baja la cantidad y ya no llega al total, vuelve a faltar dinero; si llega, queda pagado.
  if (ahora.total > 0 && ahora.pagado >= ahora.total) r.estado = "pagado";
  else if (ahora.pagado < antes) r.estado = "no_pagado";
  r.fecha_pago = r.estado === "pagado" ? ahora.pagos.at(-1).fecha : "";
  anotar("Corrigió un pago de " + (p.tipo === "excursion" ? "excursión" : "visita"), `${queReserva(r)} · ${res.cambios}`);
  return { ok: true };
};
/** Deja la reserva sin pagar: por error al apuntarlo o porque se devuelve el dinero. Los pagos quedan anulados en el histórico. */
export const quitarPagoReserva = (reservaId, { devuelto = false, motivo = "" } = {}) => {
  const r = reservaPorId(reservaId);
  if (!r || !permitido(permisoReserva(r))) return false;
  const { pagos, pagado } = cuentaReserva(r), porque = limpio(motivo, 200);
  const texto = devuelto ? DEVUELTO + (porque ? ": " + porque : "") : porque || "Apuntado por error";
  for (const p of pagos) Object.assign(p, { anulado: true, motivo_anulacion: texto });
  Object.assign(r, { estado: "no_pagado", fecha_pago: "" });
  anotar(devuelto ? "Devolvió el dinero de una reserva" : "Quitó el pago de una reserva", `${queReserva(r)}${pagado ? ` · ${pagado} €` : ""}${porque ? " · " + porque : ""}`);
  return true;
};
/** No fue. Lo pagado se conserva («tiene que constar como pagado»), salvo que se le devuelva por enfermedad. */
export const marcarNoFue = (reservaId, noFue, { devolver = false } = {}) => {
  const r = reservaPorId(reservaId);
  if (!r) return;
  if (devolver) quitarPagoReserva(reservaId, { devuelto: true, motivo: "no fue por enfermedad" });
  r.no_fue = !!noFue;
  avisar(!noFue ? "Quitada la marca de «No fue»." : devolver ? "Anotado: no fue y se le devuelve el dinero." : "Anotado: no fue.");
};
/** Canceladas de una visita, para ver quién tenía pagado. */
export const canceladasDe = (visitaId) => store.reservas.filter((r) => r.visita === visitaId && r.lista === "cancelada" && familiaPorId.value.get(r.familia));

// --- Visitas: crear, cambiar, apuntar ---
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
export const visitaVacia = (tipo = "visita") => {
  const ex = tipo === "excursion";
  const ultima = visitasVivas.value.filter((v) => esExcursion(v) === ex).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
  if (ex) return { tipo, titulo: "", destino: "", fecha: "", fecha_fin: "", hora: ultima?.hora || "07:00", punto: ultima?.punto || "", guias: 0, plazas: ultima?.plazas || 55, precio: 0, descripcion: "", ocultar_web: false, nota: "" };
  return { tipo, titulo: "", destino: "", fecha: "", fecha_fin: "", hora: ultima?.hora || "10:30", punto: "", guias: ultima?.guias ?? 2, plazas: ultima?.plazas || 40, precio: ultima?.precio ?? 3, descripcion: "", ocultar_web: false, nota: "" };
};
/** Comprueba los datos de una visita. Devuelve { errores: {campo: texto}, datos }. */
export const revisarVisita = (d) => {
  const errores = {};
  const ex = d.tipo === "excursion";
  const datos = { tipo: ex ? "excursion" : "visita", titulo: limpio(d.titulo, 150), fecha: limpio(d.fecha, 10), fecha_fin: ex ? limpio(d.fecha_fin, 10) : "",
    hora: limpio(d.hora, 5), punto: limpio(d.punto, 200), destino: limpio(d.destino, 150), descripcion: limpio(d.descripcion, 300), ocultar_web: !!d.ocultar_web,
    guias: ex ? 0 : Number(d.guias), plazas: Number(d.plazas), precio: Number(d.precio), nota: limpio(d.nota, 2000) };
  if (!datos.titulo) errores.titulo = ex ? "Escribe adónde se va." : "Escribe qué se visita.";
  if (!FECHA_ISO.test(datos.fecha) || datos.fecha < "2000-01-01") errores.fecha = ex ? "Elige el día de salida." : "Elige el día de la visita.";
  if (datos.fecha_fin && (!FECHA_ISO.test(datos.fecha_fin) || datos.fecha_fin < datos.fecha)) errores.fecha_fin = "La vuelta no puede ser antes de la salida.";
  if (datos.fecha_fin === datos.fecha) datos.fecha_fin = "";
  if (datos.hora && !HORA.test(datos.hora)) errores.hora = "Pon la hora como 10:30.";
  if (!Number.isInteger(datos.guias) || datos.guias < 0 || datos.guias > 20) errores.guias = "Entre 0 y 20.";
  if (!Number.isInteger(datos.plazas) || datos.plazas < 1 || datos.plazas > 500) errores.plazas = "Pon cuántas plazas hay (1 o más).";
  if (!Number.isFinite(datos.precio) || datos.precio < 0 || datos.precio > (ex ? 5000 : 100) || Math.round(datos.precio * 100) !== datos.precio * 100) errores.precio = "Pon el precio por persona (0 si es gratis).";
  return { errores, datos };
};
export const guardarVisita = (id, datos) => {
  const P = palabrasDe(datos);
  if (!permitido(P.permisoDatos)) return null;
  if (id) {
    const v = visitaPorId.value.get(id);
    for (const [k, val] of Object.entries(datos)) if (k !== "tipo" && v[k] !== val) v[k] = val;
    avisar(`${P.Nombre} guardada.`);
    return id;
  }
  const nueva = nuevoId();
  store.visitas.push({ id: nueva, ...datos, origen: "", en_papelera: "" });
  avisar(`${P.Nombre} «${datos.titulo}» creada. Ahora apunta a la gente.`);
  return nueva;
};
/** Una visita solo se borra si no queda nadie apuntado ni en espera (así no se pierde a nadie). */
export const borrarVisita = (id) => {
  if (!puede("papelera")) return NO("papelera");
  const n = (reservasDe.value.get(id) || []).length;
  if (n) return { ok: false, motivo: `${palabrasDe(visitaPorId.value.get(id)).esta.replace(/^e/, "E")} tiene ${n === 1 ? "1 reserva" : n + " reservas"}. Cancélalas antes de borrarla.` };
  mandarAPapelera("visitas", id);
  return { ok: true };
};
/**
 * Apunta a una familia (y a la persona que va) a una visita. Si no quedan plazas para todos, entra en la
 * lista de espera (reserva). Solo socios al día, como en los talleres (lo comprueba también el servidor).
 */
export const reservarVisita = (visitaId, { familia, persona, acompanantes = [], nota = "" }) => {
  const v = visitaPorId.value.get(visitaId), f = familiaPorId.value.get(familia), P = palabrasDe(v);
  if (!puede(P.permiso)) return NO(P.permiso);
  if (f.baja) return { ok: false, motivo: `La familia nº ${f.numero} está de baja.` };
  if (!alDia(f)) return { ok: false, motivo: `La familia nº ${f.numero} no ha pagado la cuota de socio de ${ANIO}. Para apuntarse a ${P.una} hay que tener pagada la cuota del año.` };
  if ((reservasDe.value.get(visitaId) || []).some((x) => x.familia === familia && (!persona || !x.persona || x.persona === persona))) {
    return { ok: false, motivo: `Esta familia ya está apuntada a ${P.esta}. Para añadir a alguien, cambia su reserva.` };
  }
  const nombres = acompanantes.map((s) => limpio(s, 80)).filter(Boolean).slice(0, 19);
  const personas = 1 + nombres.length;
  const res = resumenVisita(v);
  const espera = vaAEspera({ libres: res.libres, esperando: res.espera, personas });
  store.reservas.push({ id: nuevoId(), visita: visitaId, familia, persona: persona || "", acompanantes: nombres.join(", "), personas,
    lista: espera ? "espera" : "apuntada", estado: "no_pagado", no_fue: false, fecha_pago: "", avisada: "", fecha: hoyMadrid(), nota: limpio(nota, 1000), origen: "" });
  const quien = persona ? nombreCompleto(personaPorId.value.get(persona)) : `La familia nº ${f.numero}`;
  avisar(espera ? `${res.libres < personas ? `No quedan plazas para ${personas === 1 ? "1 persona" : personas + " personas"}` : "Hay gente esperando"}: ${quien} queda en la lista de espera.` : `${quien} apuntada a ${P.la}.`);
  return { ok: true, espera };
};
/** Cambia los acompañantes o la nota de una reserva (las personas se cuentan solas). */
export const cambiarAcompanantes = (reservaId, acompanantes, nota) => {
  const r = store.reservas.find((x) => x.id === reservaId);
  const nombres = acompanantes.map((s) => limpio(s, 80)).filter(Boolean).slice(0, 19);
  const eran = r.personas || 1;
  r.acompanantes = nombres.join(", ");
  r.personas = 1 + nombres.length;
  if (nota !== undefined) r.nota = limpio(nota, 1000);
  // Si ya había pagado y ahora van más, falta cobrar a los nuevos.
  const c = cuentaReserva(r), falta = r.estado === "pagado" && r.personas > eran && c.pagado > 0 && c.total > c.pagado;
  if (falta) Object.assign(r, { estado: "no_pagado", fecha_pago: "" });
  avisar(falta ? "Reserva guardada. Van más personas: falta cobrar el resto." : "Reserva guardada.");
};
/** De la lista de espera a apuntada (aunque no queden plazas: lo decide quien gestiona). */
export const pasarAApuntadas = (reservaId) => {
  const r = store.reservas.find((x) => x.id === reservaId);
  if (!r || r.lista !== "espera") return;
  r.lista = "apuntada";
  avisar("Pasa a apuntadas. Ahora puedes marcar si ha pagado.");
};
/** Cancelar no borra: la reserva queda en el histórico como «cancelada». */
export const cancelarReserva = (reservaId, { devolver = false } = {}) => {
  const r = reservaPorId(reservaId);
  if (!r || r.lista === "cancelada") return;
  const estaba = r.lista, { pagado } = cuentaReserva(r);
  if (devolver) quitarPagoReserva(reservaId, { devuelto: true, motivo: "canceló por enfermedad" });
  else if (pagado || r.estado === "pagado") anotar("Canceló una reserva ya pagada, sin devolver", `${queReserva(r)}${pagado ? ` · ${pagado} €` : ""}`);
  r.lista = "cancelada";
  avisar(estaba === "espera" ? "Quitada de la lista de espera." : "Reserva cancelada: su plaza queda libre.");
};

// --- Impresión de etiquetas ---
// Etiqueta de reparto de la revista: titular y dirección (como las del Access).
export const lineasReparto = (f) => [nombreCompleto(titular(f)).toUpperCase(), direccion(f), cpLocalidad(f)];

// Tras comprobar que el PDF salió bien: las casillas quedan usadas y los carnets, impresos.
// Si se usaron hojas nuevas, la hoja en curso pasa a ser la última (con lo que se imprimió en ella).
export const confirmarImpresion = ({ colaIds = [], inicio, cantidad }) => {
  const reparto = repartirEnCasillas(store.perfil, store.hoja.usadas, inicio, cantidad);
  const hojas = reparto[reparto.length - 1]?.hoja || 1;
  if (hojas === 1) store.hoja.usadas = [...new Set([...store.hoja.usadas, ...reparto.map((r) => r.casilla)])].sort((a, b) => a - b);
  else store.hoja.usadas = reparto.filter((r) => r.hoja === hojas).map((r) => r.casilla);
  const ahora = new Date().toISOString();
  for (const c of store.cola) if (colaIds.includes(c.id)) Object.assign(c, { estado: "impreso", impreso_en: ahora });
  return { hojas };
};
export const impresosRecientes = computed(() => store.cola.filter((c) => c.estado === "impreso").sort((a, b) => String(b.impreso_en || b.fecha).localeCompare(String(a.impreso_en || a.fecha))).slice(0, 15));
export const volverAImprimir = (id) => { const c = store.cola.find((x) => x.id === id); if (c) Object.assign(c, { estado: "pendiente", impreso_en: "" }); };
export const quitarDeCola = (id) => { const c = store.cola.find((x) => x.id === id); if (c) c.estado = "descartado"; };

// Deja el estado vacío (al cerrar sesión o antes de cargar lo del servidor).
export const vaciarDatos = () => {
  for (const k of ["familias", "personas", "pagos", "monitores", "pagosMonitores", "talleres", "grupos", "inscripciones", "visitas", "reservas", "notas", "cola", "revisiones", "solicitudes", "anotaciones", "gestores"]) store[k] = [];
  store.hoja.usadas = [];
  store.reparto = null;
  store.filtros = filtrosVacios(ANIO);
};

// Versión de pruebas con servidor: unas cuantas familias inventadas para probar (las guarda sync.js).
export const cargarDatosDePrueba = (limite = 120) => {
  const d = generarDemo({ anioActual: ANIO, crearId: nuevoId });
  const familias = d.familias.slice(0, limite);
  const ids = new Set(familias.map((f) => f.id));
  store.familias.push(...familias);
  store.personas.push(...d.personas.filter((p) => ids.has(p.familia)));
  store.pagos.push(...d.pagos.filter((p) => ids.has(p.familia)));
  anotar("Cargó datos inventados de prueba", `${familias.length} familias`);
  avisar(`Cargadas ${familias.length} familias inventadas. Se están guardando en el servidor.`);
};

export const cargarDemo = () => {
  const d = generarDemo({ anioActual: ANIO, crearId: nuevoId });
  const pagosTaller = d.inscripciones.filter((i) => i.pago).map((i) => ({ id: nuevoId(), familia: i.familia, tipo: "taller", inscripcion: i.id, ...i.pago, origen: "app" }));
  Object.assign(store, {
    familias: d.familias, personas: d.personas, pagos: [...d.pagos, ...pagosTaller],
    monitores: d.monitores, pagosMonitores: d.pagosMonitores, talleres: d.talleres, grupos: d.grupos, inscripciones: d.inscripciones.map(({ pago, ...i }) => i),
    visitas: d.visitas, reservas: d.reservas,
  });
  store.pagos.push(...pagosDeReservasDemo());
  // Unos cuantos carnets pendientes para enseñar la cola
  const recientes = d.pagos.filter((p) => p.hasta >= ANIO && p.origen === "app").slice(0, 7);
  store.cola = recientes.map((p) => ({ id: nuevoId(), tipo: "carnet_socio", familia: p.familia, anios: p.desde === p.hasta ? String(p.desde) : `${p.desde} y ${p.hasta}`, estado: "pendiente", fecha: p.fecha }));
  for (const p of pagosTaller.slice(0, 3)) store.cola.push({ id: nuevoId(), tipo: "carnet_actividad", familia: p.familia, inscripcion: p.inscripcion, estado: "pendiente", fecha: p.fecha });
  store.revisiones = revisionesDeEjemplo(d.familias);
  store.notas = notasDeEjemplo();
  store.solicitudes = solicitudesDeEjemplo();
};

// Pagos de ejemplo de visitas y excursiones; en las excursiones, algunas solo han dejado la señal.
const pagosDeReservasDemo = () => store.reservas.flatMap((r, n) => {
  const v = visitaPorId.value.get(r.visita), ex = esExcursion(v), total = v.precio * r.personas;
  if (!total || r.lista !== "apuntada") return [];
  const pago = (importe, nota, fecha) => ({ id: nuevoId(), familia: r.familia, tipo: ex ? "excursion" : "visita", inscripcion: r.id, importe, forma: n % 3 ? "efectivo" : "transferencia", fecha, origen: "app", nota, anulado: false, motivo_anulacion: "" });
  if (r.estado === "pagado") return [pago(total, "", r.fecha_pago || r.fecha)];
  return ex && n % 2 ? [pago(Math.min(total, 50 * r.personas), "Señal", r.fecha)] : [];
});

// Solicitudes de la web de ejemplo (inventadas).
const solicitudesDeEjemplo = () => [
  { id: nuevoId(), nombre: "Lucía", apellidos: "Ejemplo Inventado", telefono: "600000001", correo: "lucia@ejemplo.test", direccion: "Calle Inventada 4, 2º B", personas: 3, ya_socio: false, comentario: "Me interesa el taller de yoga.", estado: "nueva", created: hoyMadrid() },
  { id: nuevoId(), nombre: "Ramón", apellidos: "Prueba Ficticia", telefono: "600000002", correo: "", direccion: "Plaza Imaginaria 1", personas: 1, ya_socio: true, comentario: "", estado: "nueva", created: hoyMadrid() },
];

// Notas de ejemplo para la demo (inventadas).
const notasDeEjemplo = () => {
  const hoy = hoyMadrid(), dia = (n) => { const d = new Date(hoy + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const n = (texto, extra = {}) => ({ id: nuevoId(), texto, recordar: "", fijada: false, hecha: false, autorNombre: "Demostración", hecha_por: "", created: dia(extra.hace || 0) + " 10:00:00.000Z", en_papelera: "", ...extra });
  return [
    n("Encargar más cartulinas para los carnets: quedan pocas.", { fijada: true, hace: -3 }),
    n("Llamar al autobús para la visita de los belenes y confirmar la hora.", { recordar: dia(0), hace: -1 }),
    n("La monitora de Pilates pregunta si el grupo de la tarde puede empezar a las 17:30.", { hace: -2 }),
    n("Preguntar en el Ayuntamiento por la sala grande para enero.", { recordar: dia(5) }),
    n("Mandar la lista de la revista a la imprenta.", { hecha: true, hace: -6 }),
  ];
};

// Unas «cosas para revisar» de ejemplo, como las que deja el importador del Access (familias inventadas).
const revisionesDeEjemplo = (familias) => {
  const f = (i) => familias[i];
  const r = (tipo, i, detalle) => ({ id: nuevoId(), origen: "access", tipo, referencia: "nº " + f(i).numero, detalle, datos: { familia_id: f(i).id }, resuelta: false, resolucion: "" });
  [[10, "223344"], [25, "251020"], [41, "283344"]].forEach(([i, t]) => { f(i).telefono = t; });
  return [
    r("numero_repetido", 3, `El nº de socio ${f(3).numero} aparece en 2 fichas. Se han importado todas; decide si son la misma familia o hay que cambiar algún número.`),
    r("telefono_6_cifras", 10, "Teléfono antiguo de 6 cifras (seguramente le falta el 920 delante): «223344». Se ha guardado tal cual."),
    r("telefono_6_cifras", 25, "Teléfono antiguo de 6 cifras (seguramente le falta el 920 delante): «251020». Se ha guardado tal cual."),
    r("telefono_6_cifras", 41, "Teléfono antiguo de 6 cifras (seguramente le falta el 920 delante): «283344». Se ha guardado tal cual."),
    r("dni_dudoso", 17, "La letra del DNI no corresponde al número: «12345678A». Se ha guardado tal cual."),
    r("hijos_dudosos", 30, "No se han podido separar los nombres de los hijos: «2 NIÑOS». El texto completo está en las observaciones."),
    r("telefono_dudoso", 52, "Teléfono con un formato que no se reconoce: «LLAMAR A SU HIJA». Se ha guardado tal cual."),
    { ...r("sin_anio", 64, "La ficha no tiene año de pago: no se ha creado ningún pago."), resuelta: true, resolucion: "Llamé y pagó en 2019." },
  ];
};

// --- Filtros guardados de la lista de socios (van en los ajustes, que se guardan en el servidor) ---
export const MAX_FILTROS_GUARDADOS = 20;
export const guardarFiltro = (nombre, filtros) => {
  const n = String(nombre || "").trim().slice(0, 60);
  if (!n) return { ok: false, motivo: "Escribe un nombre para el filtro." };
  const lista = store.ajustes.filtrosGuardados || (store.ajustes.filtrosGuardados = []);
  const { texto, ...sinTexto } = filtros; // la búsqueda escrita no se guarda
  const igual = lista.find((x) => normal(x.nombre) === normal(n));
  if (igual) { igual.filtros = { ...sinTexto }; avisar(`Filtro «${n}» actualizado.`); return { ok: true }; }
  if (lista.length >= MAX_FILTROS_GUARDADOS) return { ok: false, motivo: `Como mucho ${MAX_FILTROS_GUARDADOS} filtros guardados. Borra alguno antes.` };
  lista.push({ id: nuevoId(), nombre: n, filtros: { ...sinTexto } });
  avisar(`Filtro «${n}» guardado.`);
  return { ok: true };
};
export const borrarFiltro = (id) => {
  const lista = store.ajustes.filtrosGuardados || [];
  const i = lista.findIndex((x) => x.id === id);
  if (i >= 0) { const [x] = lista.splice(i, 1); avisar(`Filtro «${x.nombre}» borrado.`); }
};

// --- Revisiones ---
// --- Solicitudes de la web ---
export const solicitudesNuevas = computed(() => store.solicitudes.filter((s) => s.estado === "nueva"));
export const cambiarSolicitud = (id, estado) => {
  if (!permitido("socios")) return;
  const s = store.solicitudes.find((x) => x.id === id);
  if (!s) return;
  s.estado = estado;
  avisar(estado === "descartada" ? "Solicitud descartada. Puedes recuperarla durante 30 días." : estado === "alta" ? "Solicitud atendida." : "Vuelve a estar entre las nuevas.");
};
/** Familia que ya tiene ese teléfono (para no darla de alta dos veces). */
export const familiaDeTelefono = (telefono) => {
  const cifras = (t) => String(t || "").replace(/\D/g, "").slice(-9);
  const t = cifras(telefono);
  if (t.length < 9) return null;
  const p = store.personas.find((x) => !x.en_papelera && cifras(x.telefono) === t);
  return store.familias.find((f) => !f.en_papelera && (cifras(f.telefono) === t || f.id === p?.familia)) || null;
};

export const revisionesPendientes = computed(() => store.revisiones.filter((r) => !r.resuelta));
export const revisionesDeFamilia = (familiaId) => store.revisiones.filter((r) => !r.resuelta && (r.datos?.familia_id === familiaId || r.datos?.familias_id?.includes(familiaId)));
export const resolverRevision = (id, resolucion = "") => {
  const r = store.revisiones.find((x) => x.id === id);
  if (!r) return;
  r.resuelta = true;
  r.resolucion = String(resolucion).trim().slice(0, 1000);
  avisar("Marcado como revisado.");
};
export const reabrirRevision = (id) => {
  const r = store.revisiones.find((x) => x.id === id);
  if (r) { r.resuelta = false; avisar("Vuelve a estar pendiente."); }
};
/** Revisiones de teléfono pendientes cuyo teléfono (de la familia) se arregla poniendo el 920 delante. */
export const telefonosPara920 = computed(() => revisionesPendientes.value.filter((r) => (r.tipo === "telefono_6_cifras" || r.tipo === "telefono_dudoso"))
  .map((r) => ({ r, f: familiaPorId.value.get(r.datos?.familia_id) })).filter(({ f }) => f && con920(f.telefono)).map((x) => ({ ...x, nuevo: con920(x.f.telefono) })));
export const ponerPrefijo920 = () => {
  if (!permitido("socios")) return 0;
  const lista = telefonosPara920.value;
  for (const { r, f } of lista) {
    const antes = f.telefono;
    f.telefono = con920(antes);
    r.resuelta = true;
    r.resolucion = `Se puso el 920 delante: «${antes}» → ${f.telefono} (los que empiezan por 21, 22, 25 o 35).`;
  }
  if (lista.length) anotar("Puso el 920 delante a teléfonos de 6 cifras", `${lista.length} familias`);
  avisar(lista.length === 1 ? "1 teléfono corregido." : `${lista.length} teléfonos corregidos.`);
  return lista.length;
};
export const resolverTipo = (tipo, resolucion = "") => {
  const lista = revisionesPendientes.value.filter((r) => r.tipo === tipo);
  for (const r of lista) { r.resuelta = true; r.resolucion = String(resolucion).trim().slice(0, 1000); }
  avisar(`${lista.length} marcadas como revisadas.`);
};
