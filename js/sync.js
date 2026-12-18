// Único módulo que guarda en el servidor. Las pantallas solo cambian el estado (store);
// aquí se detecta qué ha cambiado y se envía, campo a campo.
//
// - Al entrar se descarga todo (son pocos miles de registros). Después se piden solo los cambios
//   (registros con «updated» posterior). El servidor avisa al momento (tiempo real de PocketBase);
//   por si se pierde un aviso, se pregunta cada minuto y se recarga todo cada media hora.
// - Nunca se borra nada desde aquí: borrar es mandar a la papelera (campo «en_papelera»).
// - Los pagos solo se crean, se anotan o se anulan: se envían únicamente los campos tocados,
//   y el servidor rechaza cualquier cambio de importe o de años.
// - Lo que calcula el servidor («pagado hasta», quién registró el pago) se recibe, no se envía.
// - Si algo falla, se avisa y se vuelve a cargar lo que hay de verdad en el servidor.
import { watch } from "vue";
import { store, vaciarDatos, avisar } from "./store.js";
import { sesion, pedir, entrar, cerrarSesion, puede } from "./api.js";

// Cómo se guarda cada lista del store en su colección (en este orden: las relaciones primero).
const COLECCIONES = [
  {
    col: "familias", lista: "familias",
    campos: ["numero", "calle", "portal", "piso", "cp", "localidad", "en_barrio", "telefono", "observaciones", "fecha_alta", "baja", "fecha_baja", "cuota_especial", "colaborador", "en_papelera"],
    deServidor: ["pagado_hasta", "origen"],
  },
  {
    col: "personas", lista: "personas",
    campos: ["familia", "rol", "nombre", "apellidos", "dni", "nacimiento", "telefono", "correo", "profesion", "en_papelera"],
    deServidor: ["origen"],
  },
  {
    col: "monitores", lista: "monitores",
    campos: ["nombre", "telefono", "numero_socio", "nota", "en_papelera"],
    deServidor: ["origen"],
  },
  {
    col: "talleres", lista: "talleres",
    campos: ["nombre", "nota", "en_papelera"],
    deServidor: ["origen"],
  },
  {
    col: "grupos", lista: "grupos",
    campos: ["taller", "numero", "dias", "hora_inicio", "hora_fin", "sala", "aforo", "precio", "periodo", "monitores", "nota", "viene_de", "en_papelera"],
    deServidor: ["origen"],
  },
  {
    // Para apuntarse hay que tener pagada la cuota del año: lo comprueba también el servidor.
    col: "inscripciones", lista: "inscripciones",
    campos: ["grupo", "persona", "familia", "estado", "fecha", "nota", "carnet_entregado", "motivo_baja", "fecha_baja", "viene_de", "carnet_sellado"],
    deServidor: ["origen"],
  },
  {
    col: "visitas", lista: "visitas",
    campos: ["tipo", "titulo", "fecha", "fecha_fin", "hora", "punto", "destino", "descripcion", "ocultar_web", "guias", "plazas", "precio", "nota", "en_papelera"],
    deServidor: ["origen"],
  },
  {
    // Solo reservan los socios al día: lo comprueba también el servidor. Una reserva no se borra, se cancela.
    col: "reservas", lista: "reservas",
    campos: ["visita", "familia", "persona", "acompanantes", "personas", "lista", "estado", "no_fue", "fecha_pago", "avisada", "fecha", "nota"],
    deServidor: ["origen"],
  },
  {
    // Notas del equipo: quién la escribió y quién la marcó como hecha lo pone el servidor.
    col: "notas", lista: "notas",
    campos: ["texto", "recordar", "fijada", "hecha", "en_papelera"],
    deServidor: ["autor", "hecha_por", "created"],
  },
  {
    col: "pagos", lista: "pagos",
    campos: ["familia", "tipo", "desde", "hasta", "importe", "forma", "fecha", "origen", "referencia", "nota", "anulado", "motivo_anulacion"],
    soloAlEditar: ["anulado", "motivo_anulacion"], // un pago nuevo no puede llegar anulado
    deServidor: ["registrado_por", "socio_borrado", "grupo_conservado"],
    renombrar: { referencia: "inscripcion" },
  },
  {
    col: "pagos_monitores", lista: "pagosMonitores",
    campos: ["monitor", "importe", "forma", "fecha", "mes", "clases", "taller", "nota", "anulado", "motivo_anulacion"],
    soloAlEditar: ["anulado", "motivo_anulacion"],
    deServidor: ["registrado_por"],
  },
  {
    col: "cola_impresion", lista: "cola",
    campos: ["tipo", "familia", "referencia", "anios", "estado", "impreso_en"],
    renombrar: { referencia: "inscripcion" },
    extra: (r) => ({ fecha: String(r.created || "").slice(0, 10) }),
  },
  {
    // Solicitudes de la web: las crea el servidor; desde aquí solo se cambia el estado (solo el administrador las ve).
    col: "solicitudes", lista: "solicitudes",
    campos: ["estado"],
    deServidor: ["nombre", "apellidos", "telefono", "correo", "direccion", "personas", "ya_socio", "comentario", "created"],
    soloEditar: true,
  },
  {
    // Lo dudoso de las importaciones: lo crea el importador; desde aquí solo se marca como revisado.
    col: "revisiones", lista: "revisiones",
    campos: ["resuelta", "resolucion"],
    deServidor: ["origen", "tipo", "referencia", "detalle", "datos", "created"],
    soloEditar: true,
  },
];
const POR_LISTA = Object.fromEntries(COLECCIONES.map((d) => [d.lista, d]));

// Registros únicos: los ajustes y la hoja de pegatinas en curso.
const UNICOS = [
  {
    clave: "ajustes", col: "ajustes", filtro: 'clave="general"', permiso: "ajustes", // los demás los leen, no los guardan
    nuevo: () => ({ clave: "general" }),
    cuerpo: () => ({ valor: { ...store.ajustes } }),
    poner: (r) => { if (r.valor && typeof r.valor === "object") Object.assign(store.ajustes, r.valor); },
    vigilar: () => store.ajustes,
  },
  {
    clave: "hoja", col: "perfiles_hoja", filtro: 'predeterminado=true && en_papelera=""', permiso: "general", // el papel de excursiones no imprime etiquetas
    nuevo: () => ({ nombre: "Hoja de pegatinas", predeterminado: true }),
    cuerpo: () => ({ medidas: { ...store.perfil }, usadas: [...store.hoja.usadas] }),
    poner: (r) => {
      if (r.medidas && typeof r.medidas === "object" && Object.keys(r.medidas).length) store.perfil = r.medidas;
      store.hoja.usadas = Array.isArray(r.usadas) ? r.usadas : [];
    },
    vigilar: () => [store.perfil, store.hoja.usadas],
  },
];

const SOLAPE_MS = 5000;
const RECARGA_COMPLETA_MS = 30 * 60 * 1000;
const clave = (def, id) => `${def.col}/${id}`;
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const mayor = (a, b) => (!a || (b && b > a) ? b : a);
const antesDe = (m, ms) => new Date(new Date(m.replace(" ", "T")).getTime() - ms).toISOString().replace("T", " ");

const remoto = new Map(); // "col/id" → lo último que sabemos que tiene el servidor (con la forma que se envía)
const remotoUnico = {}; // clave → { id, json, updated }
const sucias = new Set(); // listas tocadas aquí desde el último guardado
let version = 0, pendiente = false, temporizador = null, cola = Promise.resolve(), intervalo = null;
let marca = "", ultimaCompleta = 0, hayRemoto = false, tiempoReal = null, tAviso = null, paradas = [], activo = false;

/** Lo que se envía de un objeto del store. */
function aServidor(def, x) {
  const o = {};
  for (const c of def.campos) o[c] = x[def.renombrar?.[c] || c] ?? null;
  return o;
}
/** Objeto del store a partir de un registro del servidor. */
function deServidor(def, r) {
  const o = { id: r.id };
  for (const c of [...def.campos, ...(def.deServidor || [])]) o[def.renombrar?.[c] || c] = r[c];
  return Object.assign(o, def.extra?.(r));
}
/** Tras guardar: lo que devuelve el servidor manda, salvo lo que se haya vuelto a tocar mientras tanto. */
function aplicar(def, x, enviado, r) {
  const o = deServidor(def, r);
  for (const [k, v] of Object.entries(o)) {
    const c = Object.entries(def.renombrar || {}).find(([, s]) => s === k)?.[0] || k;
    if (c in enviado && !igual(x[k], enviado[c])) continue;
    if (!igual(x[k], v)) x[k] = v;
  }
  remoto.set(clave(def, r.id), aServidor(def, o));
}

async function enParalelo(tareas, n = 6) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, tareas.length) }, async () => { while (i < tareas.length) await tareas[i++](); }));
}

async function empujar() {
  if (!activo) return;
  pendiente = false;
  if (!sucias.size) return finEmpuje();
  const tipos = new Set(sucias);
  sucias.clear();
  const errores = [];
  let enviados = 0;
  sesion.guardando++;
  try {
    for (const def of COLECCIONES) {
      if (!tipos.has(def.lista)) continue;
      const tareas = [];
      for (const x of store[def.lista]) {
        const k = clave(def, x.id), local = aServidor(def, x), rem = remoto.get(k);
        if (!rem) {
          if (def.soloEditar) continue; // no se crean desde la web
          const cuerpo = { id: x.id, ...local };
          for (const c of def.soloAlEditar || []) delete cuerpo[c];
          tareas.push(async () => {
            try { aplicar(def, x, cuerpo, await pedir("POST", `api/collections/${def.col}/records`, cuerpo)); enviados++; } catch (e) { errores.push(e); }
          });
        } else {
          const cambios = {};
          for (const c of def.campos) if (!igual(local[c], rem[c])) cambios[c] = local[c];
          if (!Object.keys(cambios).length) continue;
          tareas.push(async () => {
            try { aplicar(def, x, cambios, await pedir("PATCH", `api/collections/${def.col}/records/${x.id}`, cambios)); enviados++; } catch (e) { errores.push(e); }
          });
        }
      }
      await enParalelo(tareas);
      if (errores.length) break; // si falla una familia, no se envía lo que depende de ella
    }
    for (const u of UNICOS) {
      if (errores.length || !tipos.has(u.clave) || (u.permiso && !puede(u.permiso))) continue;
      const cuerpo = u.cuerpo(), json = JSON.stringify(cuerpo), r = remotoUnico[u.clave];
      if (r && r.json === json) continue;
      try {
        const d = r ? await pedir("PATCH", `api/collections/${u.col}/records/${r.id}`, cuerpo)
          : await pedir("POST", `api/collections/${u.col}/records`, { ...u.nuevo(), ...cuerpo });
        remotoUnico[u.clave] = { id: d.id, json, updated: d.updated };
        enviados++;
      } catch (e) { errores.push(e); }
    }
  } finally {
    sesion.guardando--;
  }
  if (errores.length) {
    sesion.errorGuardado = errores[0].message;
    avisar(`No se pudo guardar: ${errores[0].message} Se vuelve a cargar lo que hay guardado.`, "error");
    if (activo) await traer().catch(() => {});
  } else {
    sesion.errorGuardado = "";
  }
  finEmpuje();
  return enviados;
}
function finEmpuje() { if (hayRemoto && !pendiente) { hayRemoto = false; refrescar(true); } }

function programar(lista) {
  version++;
  if (lista) sucias.add(lista);
  else { for (const d of COLECCIONES) sucias.add(d.lista); for (const u of UNICOS) sucias.add(u.clave); }
  pendiente = true;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { cola = cola.then(empujar); }, 700);
}

/** Envía ya lo pendiente (al ocultar la pestaña, antes de cerrar sesión…). */
export function guardarAhora() {
  if (!pendiente) return cola;
  clearTimeout(temporizador);
  cola = cola.then(empujar);
  return cola;
}

async function todasLasPaginas(ruta) {
  const filas = [];
  const sep = ruta.includes("?") ? "&" : "?";
  for (let pag = 1; ; pag++) {
    let d;
    try {
      d = await pedir("GET", `${ruta}${sep}perPage=500&page=${pag}&skipTotal=1`);
    } catch (e) {
      // Una colección nueva que el servidor aún no tiene (falta reiniciarlo para aplicar la migración): se deja vacía.
      if (e.estado === 404) return filas;
      throw e;
    }
    filas.push(...d.items);
    if (d.items.length < 500) break;
  }
  return filas;
}

/** Vuelca una lista entera del servidor en el store, sin romper las referencias que usan las pantallas. */
function volcarLista(def, filas) {
  const conocidos = new Set([...remoto.keys()].filter((k) => k.startsWith(def.col + "/")));
  const actuales = new Map(store[def.lista].map((x) => [x.id, x]));
  const vistos = new Set();
  const nueva = filas.map((r) => {
    const o = deServidor(def, r);
    remoto.set(clave(def, r.id), aServidor(def, o));
    vistos.add(r.id);
    const x = actuales.get(r.id);
    if (!x) return o;
    for (const [k, v] of Object.entries(o)) if (!igual(x[k], v)) x[k] = v;
    return x;
  });
  // Lo creado aquí que aún no ha llegado al servidor se conserva; lo que el servidor ya no tiene
  // (p. ej. la papelera vaciada a los 30 días) desaparece y no se vuelve a crear.
  for (const x of store[def.lista]) {
    if (vistos.has(x.id)) continue;
    const k = clave(def, x.id);
    if (conocidos.has(k)) remoto.delete(k);
    else nueva.push(x);
  }
  store[def.lista] = nueva;
}

/** Lee TODO del servidor (al entrar, tras un error y cada media hora). */
async function traer(soloSiNadaCambia = false) {
  const v0 = version;
  const inicio = new Date().toISOString().replace("T", " ");
  const [listas, unicos] = await Promise.all([
    Promise.all(COLECCIONES.map((d) => todasLasPaginas(`api/collections/${d.col}/records?sort=created`))),
    Promise.all(UNICOS.map((u) => pedir("GET", `api/collections/${u.col}/records?perPage=1&sort=created&filter=${encodeURIComponent(u.filtro)}`).then((d) => d.items[0] || null))),
  ]);
  if (soloSiNadaCambia && (version !== v0 || pendiente || sesion.guardando)) { hayRemoto = true; return; }
  COLECCIONES.forEach((d, i) => volcarLista(d, listas[i]));
  UNICOS.forEach((u, i) => {
    const r = unicos[i];
    if (!r) { delete remotoUnico[u.clave]; return; }
    u.poner(r);
    remotoUnico[u.clave] = { id: r.id, json: JSON.stringify(u.cuerpo()), updated: r.updated };
  });
  marca = [...listas.flat(), ...unicos.filter(Boolean)].reduce((m, f) => mayor(m, f.updated), "") || inicio;
  ultimaCompleta = Date.now();
  // Los nombres de los gestores hacen falta para saber quién escribió cada nota (si falla, se ve sin nombre).
  cargarGestores().catch(() => {});
}

/** Trae solo lo que ha cambiado desde la última vez. */
async function traerCambios() {
  if (!marca || Date.now() - ultimaCompleta > RECARGA_COMPLETA_MS) return traer(true);
  const v0 = version;
  const filtro = encodeURIComponent(`updated >= "${antesDe(marca, SOLAPE_MS)}"`);
  const [listas, unicos] = await Promise.all([
    Promise.all(COLECCIONES.map((d) => todasLasPaginas(`api/collections/${d.col}/records?sort=updated&filter=${filtro}`))),
    Promise.all(UNICOS.map((u) => pedir("GET", `api/collections/${u.col}/records?perPage=1&sort=created&filter=${encodeURIComponent(u.filtro)}`).then((d) => d.items[0] || null))),
  ]);
  if (version !== v0 || pendiente || sesion.guardando) { hayRemoto = true; return; }
  COLECCIONES.forEach((def, i) => {
    if (!listas[i].length) return;
    const actuales = new Map(store[def.lista].map((x) => [x.id, x]));
    const nuevas = [];
    for (const r of listas[i]) {
      const o = deServidor(def, r);
      remoto.set(clave(def, r.id), aServidor(def, o));
      const x = actuales.get(r.id);
      if (x) { for (const [k, v] of Object.entries(o)) if (!igual(x[k], v)) x[k] = v; } else nuevas.push(o);
    }
    if (nuevas.length) store[def.lista].push(...nuevas);
    marca = listas[i].reduce((m, f) => mayor(m, f.updated), marca);
  });
  UNICOS.forEach((u, i) => {
    const r = unicos[i];
    if (!r || remotoUnico[u.clave]?.updated === r.updated) return; // sin cambios
    u.poner(r);
    remotoUnico[u.clave] = { id: r.id, json: JSON.stringify(u.cuerpo()), updated: r.updated };
  });
}

/** Trae los cambios de la otra persona si aquí no hay nada pendiente de guardar. */
function refrescar(aunqueOculta = false) {
  if (!activo) return;
  if (pendiente || sesion.guardando) { hayRemoto = true; return; }
  if (document.hidden && !aunqueOculta) return;
  cola = cola.then(() => (pendiente ? (hayRemoto = true) : traerCambios().catch(() => {})));
}

// --- Avisos al momento (tiempo real de PocketBase) ---
// No se usa el contenido del aviso: solo sirve para pedir los cambios enseguida.
function conectarTiempoReal() {
  desconectarTiempoReal();
  if (!("EventSource" in window)) return;
  const es = new EventSource("api/realtime");
  const temas = [...COLECCIONES.map((d) => d.col), ...UNICOS.map((u) => u.col)];
  es.addEventListener("PB_CONNECT", async (ev) => {
    try {
      const { clientId } = JSON.parse(ev.data);
      await pedir("POST", "api/realtime", { clientId, subscriptions: temas.map((t) => `${t}/*`) });
    } catch { /* sin avisos: queda la consulta de cada minuto */ }
    refrescar(true);
  });
  const aviso = () => { clearTimeout(tAviso); tAviso = setTimeout(() => refrescar(true), 400); };
  for (const t of temas) es.addEventListener(`${t}/*`, aviso);
  tiempoReal = es;
}
function desconectarTiempoReal() { if (tiempoReal) { tiempoReal.close(); tiempoReal = null; } clearTimeout(tAviso); }

// --- Registro de acciones sensibles: lo que las pantallas dejan en store.anotaciones ---
let anotando = false;
async function enviarAnotaciones() {
  if (anotando || !activo) return;
  anotando = true;
  try {
    while (store.anotaciones.length && activo) {
      const a = store.anotaciones[0];
      try {
        await pedir("POST", "api/collections/acciones/records", { usuario: sesion.usuario.id, nombre: sesion.usuario.name || sesion.usuario.email, accion: a.accion, detalle: a.detalle.slice(0, 1000) });
      } catch { /* el registro nunca bloquea; se reintenta con la siguiente */ break; }
      store.anotaciones.shift();
    }
  } finally { anotando = false; }
}

const alOcultar = () => { if (document.hidden) guardarAhora(); else refrescar(); };
const alSalir = (e) => { if (pendiente || sesion.guardando) { guardarAhora(); e.preventDefault(); e.returnValue = ""; } };
const alEnfocar = () => refrescar();

/** Carga inicial y puesta en marcha del guardado automático. */
export async function arrancarSync() {
  pararSync();
  vaciarDatos();
  activo = true;
  await traer();
  paradas = [
    ...COLECCIONES.map((d) => watch(() => store[d.lista], () => programar(d.lista), { deep: true })),
    ...UNICOS.map((u) => watch(u.vigilar, () => programar(u.clave), { deep: true })),
    watch(() => store.anotaciones.length, enviarAnotaciones),
  ];
  window.addEventListener("focus", alEnfocar);
  document.addEventListener("visibilitychange", alOcultar);
  window.addEventListener("beforeunload", alSalir);
  intervalo = setInterval(() => refrescar(), 60000);
  conectarTiempoReal();
  enviarAnotaciones();
}

export function pararSync() {
  activo = false;
  paradas.forEach((p) => p()); paradas = [];
  clearTimeout(temporizador); clearInterval(intervalo);
  desconectarTiempoReal();
  window.removeEventListener("focus", alEnfocar);
  document.removeEventListener("visibilitychange", alOcultar);
  window.removeEventListener("beforeunload", alSalir);
  pendiente = false; hayRemoto = false; marca = ""; ultimaCompleta = 0; sucias.clear(); remoto.clear();
  for (const k of Object.keys(remotoUnico)) delete remotoUnico[k];
}

/** Salir: guarda lo pendiente, para el guardado automático y borra los datos de esta pantalla. */
export async function salir() {
  await guardarAhora();
  pararSync();
  vaciarDatos();
  cerrarSesion();
}

// --- Gestores (personas con acceso) y registro: van directos al servidor ---
const RUTA_USUARIOS = "api/collections/users/records";

export async function cargarGestores() {
  store.gestores = (await pedir("GET", `${RUTA_USUARIOS}?perPage=200&sort=name&skipTotal=1`)).items;
}
export async function crearGestor({ nombre, email, clave, papel = "usuario" }) {
  await pedir("POST", RUTA_USUARIOS, { name: nombre.trim(), email: email.trim(), password: clave, passwordConfirm: clave, emailVisibility: true, verified: true, activo: true, papel });
  await cargarGestores();
}
export async function cambiarAcceso(id, activoNuevo) {
  await pedir("PATCH", `${RUTA_USUARIOS}/${id}`, { activo: activoNuevo });
  await cargarGestores();
}
/** Papel de una persona con acceso (solo un administrador; el servidor no deja quedarse sin administradores). */
export async function cambiarPapel(id, papel) {
  await pedir("PATCH", `${RUTA_USUARIOS}/${id}`, { papel });
  if (sesion.usuario?.id === id) sesion.usuario = { ...sesion.usuario, papel };
  await cargarGestores();
}
export async function ponerClave(id, clave) {
  await pedir("PATCH", `${RUTA_USUARIOS}/${id}`, { password: clave, passwordConfirm: clave });
}
export async function cambiarMiClave(actual, nueva) {
  await pedir("PATCH", `${RUTA_USUARIOS}/${sesion.usuario.id}`, { oldPassword: actual, password: nueva, passwordConfirm: nueva });
  await entrar(sesion.usuario.email, nueva); // cambiar la contraseña cierra la sesión anterior
}
export async function cargarRegistro(cuantas = 100) {
  return (await pedir("GET", `api/collections/acciones/records?perPage=${cuantas}&sort=-created&skipTotal=1`)).items;
}

// Para las pruebas y el diagnóstico: cuántos registros conoce del servidor.
export const resumenSync = () => ({ remoto: remoto.size, unicos: Object.keys(remotoUnico), marca, pendiente });
