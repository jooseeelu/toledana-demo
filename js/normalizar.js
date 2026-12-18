// Normalización de datos de contacto. La usan la ficha (al escribir) y el importador del Access.
// Sin dependencias: funciona en el navegador y en Node.
// Cada función devuelve { valor, dudoso, motivo }: si algo no se puede arreglar con seguridad,
// se conserva tal cual y se marca como dudoso para revisarlo a mano (nunca se inventa).

const sinTildes = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "");
const espacios = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const ok = (valor) => ({ valor, dudoso: false, motivo: "" });
const duda = (valor, motivo) => ({ valor, dudoso: true, motivo });

/** Quita el «.0» que dejan las hojas de cálculo en los números («920123456.0»). */
export const sinDecimalCero = (s) => espacios(s).replace(/^(\d+)\.0+$/, "$1");

/** Texto limpio: sin espacios de más. Vacío si es un relleno («-», «.», «NO», «NINGUNO»…). */
export const textoLimpio = (s) => {
  const t = espacios(s);
  return /^(-+|\.+|\?+|x|no|ninguno|ninguna|n\/a|s\/n|0)$/i.test(t) ? "" : t;
};

// --- Teléfono: 9 cifras españolas; si hay varios, el primero y el resto aparte ---
// Teléfonos antiguos de 6 cifras (Vanesa, 4/12/2026): si empiezan por 21, 22, 25 o 35 son de Ávila y se les
// pone el 920 delante. Los demás de 6 cifras se guardan tal cual y van a revisión.
export const PREFIJOS_920 = ["21", "22", "25", "35"];
/** «22 33 44» → «920223344»; si no es uno de esos, null. */
export const con920 = (tel) => {
  const d = String(tel || "").replace(/[\s.()-]/g, "");
  return /^\d{6}$/.test(d) && PREFIJOS_920.includes(d.slice(0, 2)) ? "920" + d : null;
};
export function normalizarTelefono(entrada) {
  const crudo = sinDecimalCero(entrada);
  if (!crudo || /^0+$/.test(crudo)) return { ...ok(""), otros: [] }; // «0» = sin teléfono
  // Separadores entre varios números: «/», «-» con espacios, «y», «;», «,»
  const trozos = crudo.split(/\s*(?:\/|;|,|\by\b|\s-\s|\s{2,})\s*/i).filter(Boolean);
  const numeros = [];
  for (const t of trozos) {
    let d = t.replace(/[\s.()-]/g, "");
    d = d.replace(/^(\+34|0034)/, "");
    if (/^\d{9}$/.test(d) && /^[6789]/.test(d)) numeros.push(d);
    else if (con920(d)) numeros.push(con920(d));
    else if (trozos.length === 1 && /^\d{6}$/.test(d)) return { ...duda(crudo, "Teléfono antiguo de 6 cifras que no empieza por 21, 22, 25 ni 35"), otros: [] };
    else return { ...duda(crudo, "Teléfono con un formato que no se reconoce"), otros: [] };
  }
  if (!numeros.length) return { ...duda(crudo, "Teléfono con un formato que no se reconoce"), otros: [] };
  return { ...ok(numeros[0]), otros: numeros.slice(1) };
}

// --- Correo electrónico: sin espacios y en minúsculas ---
export const normalizarCorreo = (s) => String(s || "").trim().replace(/\s+/g, "").toLowerCase();
export const correoValido = (s) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(s || ""));

// --- DNI y NIE: sin espacios, puntos ni guiones; letra comprobada ---
// Un DNI sin letra («12.345.678», muy común en el Access) no es un error: se guarda con 8 cifras y
// «sinLetra: true». No se calcula la letra: si el número tuviera una errata, la letra la escondería.
const LETRAS = "TRWAGMYFPDXBNJZSQVHLCKE";
export function normalizarDni(entrada) {
  const d = sinDecimalCero(entrada).toUpperCase().replace(/[\s.\-_/]/g, "");
  if (!d) return ok("");
  let m = d.match(/^(\d{1,8})([A-Z])$/);
  if (m) {
    const numero = m[1].padStart(8, "0");
    return LETRAS[Number(numero) % 23] === m[2] ? ok(numero + m[2]) : duda(d, "La letra del DNI no corresponde al número");
  }
  m = d.match(/^([XYZ])(\d{7})([A-Z])$/);
  if (m) {
    const n = Number({ X: "0", Y: "1", Z: "2" }[m[1]] + m[2]);
    return LETRAS[n % 23] === m[3] ? ok(d) : duda(d, "La letra del NIE no corresponde al número");
  }
  if (/^\d{7,8}$/.test(d)) return { ...ok(d.padStart(8, "0")), motivo: "DNI sin letra", sinLetra: true };
  return duda(d, "DNI o NIE con un formato que no se reconoce");
}

// --- Localidad: «ÁVILA», «AVILA», «(ÁVILA)» → «Ávila»; «ARÉVALO (ÁVILA)» → «Arévalo» ---
const MINUSCULAS = new Set(["de", "del", "la", "las", "los", "el", "y", "en"]);
const CONOCIDAS = { avila: "Ávila", arevalo: "Arévalo", cardenosa: "Cardeñosa", madrid: "Madrid", segovia: "Segovia" };
export const tipoTitulo = (s) =>
  espacios(s).toLowerCase().split(" ").map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(" ");

export function normalizarLocalidad(entrada) {
  let t = espacios(entrada);
  if (!t) return ok("");
  // Quitar la provincia entre paréntesis o tras una coma: «ARÉVALO (ÁVILA)», «CARDEÑOSA (ÁV)», «NAVALUENGA, ÁVILA»
  t = t.replace(/^\((.*)\)$/, "$1"); // «(ÁVILA)» → «ÁVILA»
  const sinProvincia = t.replace(/\s*\((?:[ÁA]VILA|[ÁA]V\.?)\)\s*$/i, "").replace(/\s*,\s*[ÁA]VILA\s*$/i, "");
  t = espacios(sinProvincia) || t;
  const clave = sinTildes(t).toLowerCase().replace(/[.\s]+$/g, "");
  if (CONOCIDAS[clave]) return ok(CONOCIDAS[clave]);
  if (/[^A-Za-zÀ-ÿ\s'.-]/.test(t)) return duda(tipoTitulo(t), "Localidad con caracteres raros");
  return ok(tipoTitulo(t));
}

// --- Código postal: 5 cifras (las hojas de cálculo se comen el 0 inicial de Ávila: 5003 → 05003) ---
export function normalizarCp(entrada) {
  const d = sinDecimalCero(entrada).replace(/\s/g, "");
  if (!d) return ok("");
  if (/^\d{4}$/.test(d)) return ok("0" + d);
  if (/^\d{5}$/.test(d)) return ok(d);
  return duda(d, "Código postal que no tiene 5 cifras");
}

// --- Fechas: Date, «2026-03-07», «07/03/2026» o «7-3-26» → «2026-03-07» ---
export function normalizarFecha(entrada) {
  if (entrada === null || entrada === undefined || entrada === "") return ok("");
  if (entrada instanceof Date && !Number.isNaN(entrada.getTime())) return ok(entrada.toISOString().slice(0, 10));
  const t = espacios(entrada);
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return fechaValida(+m[1], +m[2], +m[3], t);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) {
    let anio = +m[3];
    if (m[3].length === 2) anio += anio > 30 ? 1900 : 2000;
    return fechaValida(anio, +m[2], +m[1], t);
  }
  return duda(t, "Fecha que no se entiende");
}
function fechaValida(a, m, d, original) {
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d || a < 1900 || a > 2100) return duda(original, "Fecha imposible");
  return ok(`${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
}

// --- Sí / no del Access («SI», «NO», verdadero, -1…) ---
export function normalizarSiNo(entrada) {
  if (entrada === true || entrada === -1 || entrada === 1) return ok(true);
  if (entrada === false || entrada === 0) return ok(false);
  const t = sinTildes(espacios(entrada)).toUpperCase();
  if (["SI", "S", "TRUE", "VERDADERO", "-1", "1"].includes(t)) return ok(true);
  if (["NO", "N", "FALSE", "FALSO", "0"].includes(t)) return ok(false);
  return duda(false, "No se sabe si es del barrio");
}

// --- Forma de pago del Access: casi siempre «ANUAL» (con erratas); también «COLABORADOR» y «BAJA» ---
export function normalizarFormaAccess(entrada) {
  const t = sinTildes(espacios(entrada)).toUpperCase().replace(/[^A-Z]/g, "");
  if (!t) return ok("anual");
  if (t === "BAJA" || t.startsWith("BAJA")) return ok("baja");
  if (t.includes("COLAB")) return ok("colaborador"); // «COLABORADOR», «ANUAL (COLABORADOR)»…
  // «ANUAL» y erratas parecidas (ANUJAL, ANAUL, ANUL…): misma longitud aproximada y empieza por AN
  if (t.startsWith("AN") && t.length >= 4 && t.length <= 7) return ok("anual");
  return duda("anual", `Forma de pago desconocida («${espacios(entrada)}»)`);
}

// --- Nombres de hijos escritos en una sola casilla: «PEDRO, ANA Y LUIS» ---
export function separarNombres(entrada) {
  const t = textoLimpio(entrada);
  if (!t) return { nombres: [], dudosos: [] };
  const trozos = t.split(/\s*(?:,|;|\/|\n|\r|\s+y\s+|\s+e\s+|\s+-\s+)\s*/i).map(espacios).filter(Boolean);
  const nombres = [], dudosos = [];
  for (const p of trozos) {
    const palabras = p.split(" ");
    // Un nombre: solo letras, de 1 a 4 palabras (los compuestos como «MARÍA JOSÉ» valen)
    if (/^[A-Za-zÀ-ÿ'.\s]+$/.test(p) && palabras.length <= 4 && p.replace(/[^A-Za-zÀ-ÿ]/g, "").length >= 2) nombres.push(p);
    else dudosos.push(p);
  }
  return { nombres, dudosos };
}

/** Nombre propio en formato legible: «MARIA JOSE» → «Maria Jose» (no se añaden tildes que no estaban). */
export const nombrePropio = (s) => tipoTitulo(textoLimpio(s));
