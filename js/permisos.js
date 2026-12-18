// Papeles de las personas con acceso (Vanesa, 17/12/2026; cambia lo del 13/12). Lo impone el servidor (reglas de
// las colecciones y pb_hooks); aquí solo se decide qué se enseña, para no ofrecer lo que el servidor va a rechazar.
//  - administrador: todo. Es el único que cambia los datos de los socios (familias, personas, nº de socio)
//    y el único que da acceso a otras personas.
//  - tesorero (el contable): todo lo demás, pero no cambia los datos de los socios ni crea familias.
//  - usuario: apunta a talleres, cobra talleres y cuotas, sella carnets, saca etiquetas y lleva las visitas.
//    No cambia datos de socios, ni ve los monitores ni lo cobrado en total. En las visitas apunta y cobra, pero no las
//    crea ni las cambia, y no ve nada de las excursiones (Vanesa, 18/12/2026).
//  - excursiones: solo las excursiones (crearlas, apuntar a la gente y marcar quién la ha pagado). De los socios
//    ve si tienen pagada la cuota, pero no la cobra (Vanesa: que las cuotas solo las cobren los de siempre).
// Función pura (se prueba con `node --test`).

export const PAPELES = ["administrador", "tesorero", "usuario", "excursiones"];
export const NOMBRE_PAPEL = { administrador: "Administrador", tesorero: "Tesorero (contable)", usuario: "Usuario", excursiones: "Excursiones" };
export const AYUDA_PAPEL = {
  administrador: "Todo. Es el único que cambia los datos de los socios (y el nº de socio), da de alta familias y da acceso a otras personas.",
  tesorero: "Todo menos cambiar los datos de los socios o dar de alta familias: talleres, cobros, cuentas, monitores, anular y borrar.",
  usuario: "Apunta a talleres, cobra talleres y cuotas, sella carnets, saca etiquetas y apunta y cobra en las visitas. No crea visitas, no ve las excursiones ni cambia datos de socios.",
  excursiones: "Solo las excursiones: crearlas, apuntar a la gente y marcar quién ha pagado. Ve si un socio tiene la cuota pagada, pero no la cobra.",
};

const GENERAL = ["administrador", "tesorero", "usuario"];
const GESTION = ["administrador", "tesorero"];
// Qué puede hacer cada papel.
const QUIEN = {
  socios: ["administrador"], // dar de alta familias y cambiar datos de socios y personas (también el nº y la baja)
  general: GENERAL, // talleres (ver y apuntar), cobrar cuotas y talleres, etiquetas, notas del equipo, el inicio
  visitas: GENERAL, // visitas guiadas: verlas, apuntar, cobrar y avisar
  visitas_datos: GESTION, // crear visitas guiadas y cambiar sus datos
  excursiones: ["administrador", "tesorero", "excursiones"], // todo lo de las excursiones
  cuentas: GESTION, // ver lo cobrado (totales por taller y grupo)
  monitores: GESTION, // pantalla Monitores, sus pagos y el recibí
  talleres: GESTION, // crear, cambiar y borrar talleres y grupos; preparar el cuatrimestre siguiente
  anular: GESTION, // anular o corregir pagos
  papelera: GESTION, // mandar a la papelera y recuperar (las notas del equipo, cualquiera)
  ajustes: GESTION, // cambiar los ajustes
  registro: GESTION, // ver el registro de acciones
  gestores: ["administrador"], // dar y quitar acceso, cambiar papeles, poner contraseñas
};
export const COSAS = Object.keys(QUIEN);

/** ¿Puede alguien con ese papel hacer eso? Un papel desconocido o vacío cuenta como usuario. */
export const puedeCon = (papel, cosa) => (QUIEN[cosa] || []).includes(PAPELES.includes(papel) ? papel : "usuario");

// Mensaje si se intenta algo que el papel no permite.
export const NO_PUEDE = {
  socios: "Los datos de los socios solo los cambia el administrador.",
  general: "Con el papel de excursiones solo se llevan las excursiones.",
  visitas: "Las visitas guiadas no las lleva el papel de excursiones.",
  visitas_datos: "Solo el administrador o el tesorero crean o cambian visitas.",
  excursiones: "No tienes acceso a las excursiones.",
  cuentas: "Lo cobrado solo lo ven el tesorero y el administrador.",
  monitores: "Los monitores y sus pagos solo los llevan el tesorero y el administrador.",
  talleres: "Solo el administrador o el tesorero crean o cambian talleres y grupos.",
  anular: "Solo el administrador o el tesorero anulan o corrigen pagos.",
  papelera: "Solo el administrador o el tesorero borran (mandan a la papelera) o recuperan.",
  ajustes: "Solo el administrador o el tesorero cambian los ajustes.",
  registro: "El registro de acciones solo lo ven el administrador y el tesorero.",
  gestores: "Solo el administrador da acceso a otras personas.",
};
