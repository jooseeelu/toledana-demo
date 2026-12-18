// Utilidades comunes: fechas en hora de Madrid, formatos en español, búsqueda sin tildes e identificadores.

export const ZONA = "Europe/Madrid";

// Fecha de hoy en Madrid como AAAA-MM-DD (no depende de la zona horaria del aparato).
export const hoyMadrid = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export const anioActual = () => Number(hoyMadrid().slice(0, 4));

export const horaMadrid = () =>
  Number(new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, hour: "numeric", hourCycle: "h23" }).format(new Date()));

export const horaMinutoMadrid = () =>
  new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());

// «2026-12-16» → «miércoles, 16 de diciembre de 2026» (sin desfase por zona horaria)
export const fechaDeTexto = (iso, opciones = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", ...opciones }).format(new Date(iso + "T12:00:00Z"));

export const fechaLarga = () =>
  new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

// «2026-03-07» → «07/03/2026»
export const fechaCorta = (iso) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "");

// Cantidades con punto de millar siempre («4.110»). No usar para años.
export const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export const euros = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",")) + " €";

export const plural = (n, uno, varios) => num(n) + " " + (n === 1 ? uno : varios);

// Texto para buscar: minúsculas y sin tildes («Núñez» → «nunez»).
export const normal = (s) =>
  String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export const soloDigitos = (s) => String(s || "").replace(/\D/g, "");

// «600123456» → «600 123 456»
export const telefonoBonito = (t) => {
  const d = soloDigitos(t);
  return d.length === 9 ? d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6) : t || "";
};

// Identificadores nuevos: 15 caracteres [a-z0-9], el mismo formato que usa PocketBase.
const ALFABETO = "abcdefghijklmnopqrstuvwxyz0123456789";
export const nuevoId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  let id = "";
  for (const b of bytes) id += ALFABETO[b % ALFABETO.length];
  return id;
};
