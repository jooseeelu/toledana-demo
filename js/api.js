// Conexión con el servidor (PocketBase). Sin dependencias: solo fetch.
// Si no hay servidor (p. ej. con «npm run demo»), la web funciona en «modo demo»:
// datos inventados en memoria, sin inicio de sesión y sin guardar nada.
// Aquí solo está la sesión y la petición genérica; lo que se guarda pasa por sync.js.
import { reactive } from "vue";
import { puedeCon } from "./permisos.js";

const CLAVE = "toledana-sesion";

export const sesion = reactive({
  modo: "cargando", // cargando | demo | servidor
  entorno: "demo", // demo (sin servidor) | local | privado (datos reales, solo este ordenador) | produccion (lo dice el servidor)
  usuario: null, // gestor con la sesión abierta
  token: "",
  guardando: 0, // operaciones de guardado en curso
  errorGuardado: "",
  papelDemo: "administrador", // en la demostración se puede probar cada papel («Ver como», en Ajustes)
});

/** Papel de quien usa la app: administrador, tesorero o usuario (en la demo, el elegido). */
export const miPapel = () => (sesion.modo === "demo" ? sesion.papelDemo : sesion.usuario?.papel || "usuario");
/** ¿Puede hacer eso quien usa la app? (cuentas, monitores, talleres, anular, papelera, ajustes, gestores, registro) */
export const puede = (cosa) => puedeCon(miPapel(), cosa);

export const enServidor = () => sesion.modo === "servidor" && !!sesion.usuario;
export const miNombre = () => (sesion.modo === "demo" ? "Demostración" : sesion.usuario?.name || sesion.usuario?.email || "—");
// Entorno de pruebas: datos inventados (todo lo que no sea producción).
// Datos inventados: la demo y el servidor local de pruebas. La copia privada y producción tienen datos reales.
export const esPrueba = () => ["demo", "local"].includes(sesion.entorno);
export const esPrivado = () => sesion.entorno === "privado";

export class ErrorApi extends Error {
  constructor(estado, mensaje, datos) { super(mensaje); this.estado = estado; this.datos = datos; }
}

const TRADUCCIONES = [
  [/at least (\d+) character/i, (m) => `Tiene que tener al menos ${m[1]} caracteres.`],
  [/value must be unique|already (exists|in use)/i, () => "Ya existe (ese dato está repetido)."],
  [/cannot be blank|required/i, () => "Falta un dato obligatorio."],
  [/invalid email|must be a valid email/i, () => "El correo no es válido."],
  [/passwordConfirm|don't match|do not match/i, () => "Las contraseñas no coinciden."],
  [/old ?password/i, () => "La contraseña actual no es correcta."],
];
const traducir = (t) => { for (const [re, f] of TRADUCCIONES) { const m = String(t).match(re); if (m) return f(m); } return t; };

/** Mensaje en lenguaje llano a partir de la respuesta de error de PocketBase. */
function mensajeDe(estado, cuerpo) {
  const campos = cuerpo?.data && Object.values(cuerpo.data).map((c) => c?.message).filter(Boolean);
  if (campos?.length) return [...new Set(campos.map(traducir))].join(" ");
  if (estado === 400 && /authenticate/i.test(cuerpo?.message || "")) return "Correo o contraseña incorrectos, o el acceso está desactivado.";
  if (estado === 403) return "No tienes permiso para hacer esto.";
  if (estado === 404) return "No se ha encontrado o no se puede cambiar.";
  if (estado === 429) return "Demasiados intentos seguidos. Espera un minuto y vuelve a probar.";
  return traducir(cuerpo?.message || `Error ${estado}`);
}

export async function pedir(metodo, ruta, cuerpo) {
  const cab = {};
  if (cuerpo !== undefined) cab["Content-Type"] = "application/json";
  if (sesion.token) cab.Authorization = sesion.token;
  let r;
  try {
    r = await fetch(ruta, { method: metodo, headers: cab, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  } catch {
    throw new ErrorApi(0, "No se pudo conectar con el servidor. Revisa la conexión a internet.");
  }
  let datos = null;
  if (r.status !== 204) { try { datos = await r.json(); } catch { /* sin cuerpo */ } }
  if (!r.ok) {
    if (r.status === 401 && sesion.usuario) cerrarSesion();
    throw new ErrorApi(r.status, mensajeDe(r.status, datos), datos);
  }
  return datos;
}

function guardarSesion() {
  try {
    if (sesion.token) localStorage.setItem(CLAVE, JSON.stringify({ token: sesion.token }));
    else localStorage.removeItem(CLAVE);
  } catch { /* sin almacenamiento */ }
}

/** Averigua si hay servidor y recupera la sesión guardada. */
export async function iniciar() {
  let conf = null;
  try {
    const r = await fetch("api/toledana/config", { headers: { Accept: "application/json" } });
    if (r.ok && /json/.test(r.headers.get("content-type") || "")) conf = await r.json();
  } catch { /* sin servidor */ }
  if (!conf) { sesion.modo = "demo"; sesion.entorno = "demo"; return; }
  sesion.entorno = conf.entorno || "produccion";
  try { sesion.token = JSON.parse(localStorage.getItem(CLAVE) || "{}").token || ""; } catch { sesion.token = ""; }
  if (sesion.token) {
    try {
      const d = await pedir("POST", "api/collections/users/auth-refresh");
      sesion.token = d.token; sesion.usuario = d.record; guardarSesion();
    } catch { sesion.token = ""; sesion.usuario = null; guardarSesion(); }
  }
  sesion.modo = "servidor";
}

export async function entrar(email, clave) {
  const d = await pedir("POST", "api/collections/users/auth-with-password", { identity: email.trim(), password: clave });
  sesion.token = d.token; sesion.usuario = d.record; guardarSesion();
}

export function cerrarSesion() {
  sesion.token = ""; sesion.usuario = null; guardarSesion();
}

/** Contraseña aleatoria fácil de dictar (sin letras que se confundan, como l, 1, O y 0). */
export function claveAleatoria(n = 12) {
  const abc = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const v = new Uint32Array(n); crypto.getRandomValues(v);
  return Array.from(v, (x) => abc[x % abc.length]).join("");
}
