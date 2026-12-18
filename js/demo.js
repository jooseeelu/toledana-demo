// Generador de datos INVENTADOS en español para la demostración. Ningún dato sale de los ficheros reales.
// Es determinista (misma semilla → mismos datos) para que la demo se vea igual cada vez.
// Solo se imitan cifras agregadas del análisis (cuántas familias pagaron cada año), nunca personas.
import { aulaDelGrupo } from "./aulas.js";

const semillaAleatoria = (semilla) => () => {
  semilla |= 0; semilla = (semilla + 0x6d2b79f5) | 0;
  let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const MUJERES = ["María", "Carmen", "Josefa", "Isabel", "Ana", "Pilar", "Dolores", "Teresa", "Rosa", "Mercedes", "Concepción", "Lucía", "Elena", "Laura", "Marta", "Cristina", "Raquel", "Sonia", "Beatriz", "Ángeles", "Asunción", "Inmaculada", "Encarnación", "Rocío", "Nuria", "Silvia", "Patricia", "Julia", "Felisa", "Agustina", "Milagros", "Esperanza"];
const HOMBRES = ["Antonio", "José", "Manuel", "Francisco", "Juan", "Pedro", "Jesús", "Ángel", "Luis", "Javier", "Carlos", "Miguel", "Rafael", "Fernando", "Alberto", "Pablo", "Jorge", "Andrés", "Ramón", "Vicente", "Félix", "Julián", "Santiago", "Tomás", "Emilio", "Agustín", "Gregorio", "Eusebio", "Valentín", "Teodoro"];
const NINOS = ["Lucía", "Martina", "Sofía", "Paula", "Daniela", "Hugo", "Mateo", "Martín", "Pablo", "Álvaro", "Leo", "Alejandro", "Irene", "Sara", "Diego", "Marcos", "Adrián", "Carla", "Noa", "Valeria", "Nicolás", "Claudia"];
const APELLIDOS = ["García", "Fernández", "González", "Rodríguez", "López", "Martínez", "Sánchez", "Pérez", "Gómez", "Martín", "Jiménez", "Hernández", "Díaz", "Moreno", "Muñoz", "Álvarez", "Romero", "Gutiérrez", "Navarro", "Torres", "Domínguez", "Vázquez", "Gil", "Ramírez", "Serrano", "Blanco", "Molina", "Morales", "Suárez", "Ortega", "Delgado", "Castro", "Ortiz", "Rubio", "Marín", "Sanz", "Núñez", "Iglesias", "Medina", "Garrido", "Cortés", "Castillo", "Santos", "Lozano", "Guerrero", "Cano", "Prieto", "Méndez", "Calvo", "Gallego", "Herrera", "Márquez", "León", "Peña", "Flores", "Cabrera", "Vega", "Fuentes", "Carrasco", "Caballero", "Nieto", "Aguilar", "Pascual", "Herrero", "Montero", "Lorenzo", "Ibáñez", "Ferrer", "Durán", "Benito", "Mora", "Arias", "Crespo", "Pastor", "Soto", "Velasco", "Parra", "Esteban", "Bravo", "Merino", "Pardo", "Izquierdo", "Rivas", "Arroyo", "Redondo", "Sierra", "Segura", "Soriano"];
const CALLES_BARRIO = ["Calle de los Almendros", "Calle del Olmo", "Calle de la Fuente Vieja", "Avenida del Río", "Calle del Molino", "Plaza del Mercado Chico", "Calle de la Ermita", "Calle de los Tilos", "Calle del Lavadero", "Travesía del Horno", "Calle de las Acacias", "Paseo de la Alameda"];
const CALLES_FUERA = ["Calle Mayor", "Calle de la Estación", "Ronda Norte", "Calle de los Rosales", "Calle del Pinar", "Avenida de Castilla", "Calle de la Huerta", "Calle del Cerro", "Plaza de España", "Calle Real", "Calle de San Roque", "Calle del Sol"];
const LOCALIDADES_FUERA = [["05001", "Ávila"], ["05002", "Ávila"], ["05003", "Ávila"], ["05005", "Ávila"], ["05200", "Arévalo"], ["05230", "Las Navas del Marqués"], ["28001", "Madrid"], ["40001", "Segovia"]];
const PISOS = ["", "", "Bajo", "1º A", "1º B", "2º A", "2º C", "3º D", "4º B", "Bajo B", "5º A"];

// Familias por «último año pagado»: mismas proporciones que el Access (cifras agregadas del análisis).
const POR_ANIO = { 2028: 2, 2027: 66, 2026: 1142, 2025: 278, 2024: 242, 2023: 146, 2022: 120, 2021: 90, 2020: 95, 2019: 188, 2018: 110, 2017: 151, 2016: 100, 2015: 105, 2014: 135, 2013: 110, 2012: 140, 2011: 128, 2010: 128, 2009: 127, 2008: 127, 2007: 127, 2006: 127, 2005: 126 };

const LETRAS_DNI = "TRWAGMYFPDXBNJZSQVHLCKE";

export function generarDemo({ semilla = 20261203, anioActual = 2026, crearId }) {
  const azar = semillaAleatoria(semilla);
  const uno = (lista) => lista[Math.floor(azar() * lista.length)];
  const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
  const si = (p) => azar() < p;
  const dni = () => { const n = entre(1000000, 79999999); return String(n).padStart(8, "0") + LETRAS_DNI[n % 23]; };
  const telefono = () => uno(["6", "6", "6", "7", "9"]) + String(entre(10000000, 99999999));
  const fecha = (anio, mesMax = 12) => `${anio}-${String(entre(1, mesMax)).padStart(2, "0")}-${String(entre(1, 28)).padStart(2, "0")}`;

  const anios = [];
  for (const [anio, n] of Object.entries(POR_ANIO)) for (let i = 0; i < n; i++) anios.push(Number(anio));
  for (let i = anios.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [anios[i], anios[j]] = [anios[j], anios[i]]; }

  const familias = [], personas = [], pagos = [];
  let numero = 5;
  anios.forEach((pagadoHasta, i) => {
    numero += si(0.18) ? 2 : 1;
    const id = crearId();
    const enBarrio = si(0.42);
    const [cp, localidad] = enBarrio ? ["05004", "Ávila"] : uno(LOCALIDADES_FUERA);
    const alta = Math.min(pagadoHasta, entre(1985, 2024));
    const apellidos = uno(APELLIDOS) + " " + uno(APELLIDOS);
    const titularMujer = si(0.55);
    familias.push({
      id, numero, en_barrio: enBarrio,
      calle: uno(enBarrio ? CALLES_BARRIO : CALLES_FUERA), portal: String(entre(1, 60)), piso: uno(PISOS),
      cp, localidad,
      telefono: si(0.91) ? telefono() : "",
      fecha_alta: fecha(alta),
      pagado_hasta: pagadoHasta,
      observaciones: si(0.04) ? uno(["Prefiere que le llamen por la tarde.", "Recoge el carnet su hija.", "Pagó en la fiesta del barrio."]) : "",
      baja: false,
    });
    const nombreTitular = uno(titularMujer ? MUJERES : HOMBRES);
    const correo = si(0.3) ? `${nombreTitular}.${apellidos.split(" ")[0]}${entre(1, 99)}@ejemplo.es`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() : "";
    personas.push({ id: crearId(), familia: id, rol: "titular", nombre: nombreTitular, apellidos, dni: si(0.89) ? dni() : "", nacimiento: fecha(entre(1935, 1990)), correo });
    if (si(0.63)) personas.push({ id: crearId(), familia: id, rol: "conyuge", nombre: uno(titularMujer ? HOMBRES : MUJERES), apellidos: uno(APELLIDOS) + " " + uno(APELLIDOS), dni: si(0.7) ? dni() : "", nacimiento: fecha(entre(1935, 1990)) });
    const hijos = si(0.35) ? entre(1, 3) : 0;
    for (let h = 0; h < hijos; h++) personas.push({ id: crearId(), familia: id, rol: "hijo", nombre: uno(NINOS), apellidos, dni: "", nacimiento: fecha(entre(1995, 2020)) });

    // Pagos: el último (como lo importaríamos del Access) y, a veces, alguno anterior.
    const cuota = (anio) => (anio >= 2025 ? 5 : 4);
    const forma = (anio) => (anio >= anioActual ? (si(0.4) ? "transferencia" : si(0.3) ? "bizum" : "efectivo") : "sin_dato");
    if (pagadoHasta > anioActual) {
      pagos.push({ id: crearId(), familia: id, tipo: "cuota_socio", desde: anioActual, hasta: pagadoHasta, importe: cuota(anioActual) * (pagadoHasta - anioActual + 1), forma: forma(anioActual), fecha: fecha(anioActual, 11), origen: "app" });
    } else {
      pagos.push({ id: crearId(), familia: id, tipo: "cuota_socio", desde: pagadoHasta, hasta: pagadoHasta, importe: cuota(pagadoHasta), forma: forma(pagadoHasta), fecha: fecha(pagadoHasta, pagadoHasta === anioActual ? 11 : 12), origen: pagadoHasta >= anioActual ? "app" : "importado" });
    }
    if (pagadoHasta >= anioActual && si(0.5)) {
      pagos.push({ id: crearId(), familia: id, tipo: "cuota_socio", desde: anioActual - 1, hasta: anioActual - 1, importe: cuota(anioActual - 1), forma: "sin_dato", fecha: fecha(anioActual - 1), origen: "importado" });
    }
  });

  // Algunas familias pagan más porque quieren (6 €) y hay «colaboradores» (se les puede pedir ayuda).
  // En la demo se marcan unas familias cualquiera (nunca los números reales).
  for (let i = 0; i < 5; i++) uno(familias).cuota_especial = 6;
  for (let i = 0; i < 13; i++) uno(familias).colaborador = true;

  const talleres = generarTalleres({ azar, uno, entre, si, anioActual, crearId, familias, personas, fecha });
  const visitas = generarVisitas({ azar, uno, entre, si, anioActual, crearId, familias, personas });
  return { familias, personas, pagos, ...talleres, ...visitas };
}

// --- Talleres: grupos con aforo, alumnos (siempre de familias socias) y pagos del cuatrimestre ---
// La sala y las plazas salen de la lista de aulas de la asociación (web/js/aulas.js); «aforo» y «sala» aquí
// solo cuentan para los talleres que no están en ella (Calva).
const CATALOGO_TALLERES = [
  { nombre: "Pilates", precio: 60, grupos: [["Lunes y miércoles", "10:00", "11:00"], ["Lunes y miércoles", "17:00", "18:00"], ["Martes y jueves", "18:00", "19:00"]] },
  { nombre: "Yoga", precio: 60, grupos: [["Martes y jueves", "10:00", "11:00"], ["Martes y jueves", "19:00", "20:00"]] },
  { nombre: "Zumba", precio: 45, grupos: [["Lunes y miércoles", "20:15", "21:15"]] },
  { nombre: "Salsation", precio: 45, grupos: [["Martes", "20:15", "21:15"], ["Jueves", "21:15", "22:15"]] },
  { nombre: "Corte y confección", precio: 40, grupos: [["Miércoles", "16:30", "19:00"]] },
  { nombre: "Guitarra", precio: 52, grupos: [["Martes", "17:00", "18:00"], ["Jueves", "17:00", "18:00"]] },
  { nombre: "Bailes latinos", precio: 45, grupos: [["Martes y jueves", "20:00", "21:30"], ["Lunes y miércoles", "20:00", "21:30"], ["Viernes", "19:00", "20:30"]] },
  { nombre: "Informática", precio: 40, grupos: [["Lunes", "11:00", "12:30"], ["Miércoles", "11:00", "12:30"]] },
  { nombre: "Activa tu mente", precio: 40, grupos: [["Viernes", "11:00", "12:30"]] },
  { nombre: "Mantenimiento", precio: 45, grupos: [["Lunes y miércoles", "09:30", "10:30"], ["Martes y jueves", "09:30", "10:30"]] },
  { nombre: "Sevillanas", precio: 45, grupos: [["Viernes", "17:00", "18:30"]] },
  { nombre: "Pintura", precio: 40, grupos: [["Martes", "16:30", "18:30"]] },
  { nombre: "Labores y punto", precio: 0, grupos: [["Jueves", "17:00", "19:00"]] }, // gratis con el carnet de socio
  { nombre: "Camina con nosotros", precio: 0, grupos: [["Martes y jueves", "10:00", "11:30"]] },
  { nombre: "Calva", precio: 40, aforo: 30, sala: "Pista del parque", grupos: [["Lunes, miércoles y viernes", "10:30", "12:30"]] },
];
const NOTAS_TALLER = ["Quiere cambiarse al grupo de la tarde.", "Avisar si sale otro grupo.", "Nueva este año.", "Viene con su hermana.", "Ha pedido factura."];

// Monitores inventados: cada taller tiene uno (alguno da dos talleres).
const MONITORES = [
  ["Lucía Herrero Blanco", "Pilates", "Yoga"], ["Javier Moreno Pastor", "Zumba", "Salsation", "Mantenimiento"], ["Carmen Gil Arranz", "Corte y confección", "Labores y punto"],
  ["Pablo Ortega Sáez", "Guitarra"], ["Elena Ruiz Cuesta", "Bailes latinos", "Sevillanas"], ["Marta Sanz Encinar", "Informática", "Activa tu mente", "Pintura"], ["Andrés Pascual Velayos", "Camina con nosotros"], ["Félix Rubio Tejero", "Calva"],
];

function generarTalleres({ uno, entre, si, anioActual, crearId, familias, personas, fecha }) {
  const monitores = MONITORES.map(([nombre], i) => ({ id: crearId(), nombre, telefono: "6" + String(10000000 + i * 1234567).slice(0, 8), nota: "", en_papelera: "" }));
  const monitorDe = (taller) => monitores[MONITORES.findIndex(([, ...ts]) => ts.includes(taller))]?.id || "";
  // Algún grupo tiene dos monitores (el segundo grupo de Bailes latinos lo dan Elena y Javier).
  const monitoresDe = (taller, i) => [monitorDe(taller), taller === "Bailes latinos" && i === 1 ? monitores[1].id : ""].filter(Boolean);
  const socias = familias.filter((f) => f.pagado_hasta >= anioActual);
  monitores.forEach((m, i) => { m.numero_socio = socias[i * 7]?.numero || 0; }); // todos los monitores son socios
  const porFamilia = new Map();
  for (const p of personas) { if (!porFamilia.has(p.familia)) porFamilia.set(p.familia, []); porFamilia.get(p.familia).push(p); }
  const talleres = [], grupos = [], inscripciones = [];
  const periodo = `Octubre ${anioActual} – Enero ${anioActual + 1}`;
  for (const t of CATALOGO_TALLERES) {
    const tallerId = crearId();
    talleres.push({ id: tallerId, nombre: t.nombre, nota: "", en_papelera: "" });
    t.grupos.forEach(([dias, inicio, fin], i) => {
      const grupoId = crearId();
      const aula = aulaDelGrupo(t.nombre, { dias, hora_inicio: inicio }) || { sala: t.sala, plazas: t.aforo };
      const aforo = aula.plazas; // 0 = sin límite
      grupos.push({ id: grupoId, taller: tallerId, numero: i + 1, dias, hora_inicio: inicio, hora_fin: fin, sala: aula.sala, aforo, precio: t.precio, periodo, monitores: monitoresDe(t.nombre, i), nota: "" });
      const cuantos = aforo ? entre(Math.round(aforo * 0.55), Math.round(aforo * 1.15)) : entre(12, 25);
      const usadas = new Set();
      for (let n = 0; n < cuantos; n++) {
        const fam = uno(socias);
        const deLaFamilia = porFamilia.get(fam.id);
        const adultos = deLaFamilia.filter((x) => x.rol !== "hijo");
        const p = uno(adultos.length ? adultos : deLaFamilia);
        if (usadas.has(p.id)) continue;
        usadas.add(p.id);
        const enEspera = aforo > 0 && usadas.size > aforo;
        const preinscrito = !enEspera && si(0.05);
        const pagado = !enEspera && !preinscrito && si(0.82);
        inscripciones.push({
          id: crearId(), grupo: grupoId, persona: p.id, familia: fam.id,
          estado: enEspera ? "lista_espera" : "confirmado", // «preinscrito» ya no se usa; se sigue sorteando para no cambiar los datos
          fecha: `${anioActual}-09-${String(entre(1, 30)).padStart(2, "0")}`,
          pago: pagado && t.precio ? { importe: t.precio, forma: si(0.3) ? "transferencia" : si(0.25) ? "bizum" : "efectivo", fecha: `${anioActual}-09-${String(entre(10, 30)).padStart(2, "0")}` } : null,
          carnet_entregado: pagado && si(0.8) && t.precio > 0,
          nota: si(0.18) ? uno(NOTAS_TALLER) : "",
        });
        // Sellado: quien pagó en efectivo (se sella en el momento) y la mitad de los demás (sin usar el azar, para no cambiar los datos)
        const ult = inscripciones.at(-1);
        ult.carnet_sellado = !!ult.pago && (ult.pago.forma === "efectivo" || usadas.size % 2 === 0);
      }
    });
  }
  // Pagos a los monitores: uno por taller y mes ya terminado del cuatrimestre (de octubre en adelante), a primeros del mes siguiente.
  const hoy = new Date().toISOString().slice(0, 10);
  const pagosMonitores = [];
  for (let m = 10; m <= 12; m++) {
    const mes = `${anioActual}-${String(m).padStart(2, "0")}`;
    const fechaPago = m === 12 ? `${anioActual + 1}-01-02` : `${anioActual}-${String(m + 1).padStart(2, "0")}-02`;
    if (fechaPago > hoy) break;
    for (const t of talleres) {
      const monitor = grupos.find((g) => g.taller === t.id)?.monitores[0];
      if (!monitor) continue;
      const nGrupos = grupos.filter((g) => g.taller === t.id).length;
      // Guitarra se paga por clases (8 o 9 al mes a 25 €); el resto, por meses.
      const clases = t.nombre === "Guitarra" ? 8 * nGrupos + entre(0, 1) : 0;
      pagosMonitores.push({ id: crearId(), monitor, taller: t.id, mes, clases, fecha: fechaPago, importe: clases ? clases * 25 : 120 * nGrupos + 10 * entre(0, 4), forma: si(0.6) ? "transferencia" : "efectivo", nota: "", anulado: false, motivo_anulacion: "" });
    }
  }
  return { monitores, pagosMonitores, talleres, grupos, inscripciones };
}

// --- Visitas guiadas: una por día, con reservas, pagos y avisos ---
const CATALOGO_VISITAS = [
  { titulo: "Murallas y adarve", mes: 11, dia: 11, hora: "10:30", punto: "Puerta del Alcázar", guias: 3, plazas: 55, pasada: true },
  { titulo: "Murallas y adarve (2.º turno)", mes: 11, dia: 12, hora: "10:30", punto: "Puerta del Alcázar", guias: 3, plazas: 55, pasada: true },
  { titulo: "Belenes de Navidad", mes: 12, dia: 16, hora: "17:00", punto: "Plaza del Mercado Chico", guias: 2, plazas: 40, pasada: false },
  { titulo: "Iglesias románicas", mes: 1, dia: 21, hora: "11:00", punto: "Basílica de San Vicente", guias: 2, plazas: 40, pasada: false, siguiente: true },
  // Excursiones del año que viene (las de la asociación para 2027; precios y salida, de ejemplo)
  { tipo: "excursion", titulo: "Los Fiordos leoneses (Riaño)", destino: "León", mes: 4, dia: 23, fin: 25, hora: "07:00", punto: "Plaza de la Feria", plazas: 55, precio: 245, siguiente: true,
    descripcion: "Naturaleza espectacular en los Picos de Europa. Rutas y relax." },
  { tipo: "excursion", titulo: "Tembleque, Consuegra y El Toboso", destino: "Ciudad Real", mes: 5, dia: 15, hora: "07:30", punto: "Plaza de la Feria", plazas: 55, precio: 38, siguiente: true,
    descripcion: "¡Ruta de Don Quijote! Paisajes de molinos, historia y tradición manchega." },
  { tipo: "excursion", titulo: "Los Arribes del Duero (Miranda do Douro)", destino: "Portugal", mes: 6, dia: 5, fin: 6, hora: "07:00", punto: "Plaza de la Feria", plazas: 55, precio: 150, siguiente: true,
    descripcion: "Cañones del Duero, paisajes de viñedos y paseo en barco." },
  { tipo: "excursion", titulo: "La Toscana española (Matarraña)", destino: "Teruel", mes: 10, dia: 9, fin: 12, hora: "06:30", punto: "Plaza de la Feria", plazas: 55, precio: 320, siguiente: true,
    descripcion: "Pueblos con encanto, olivares, viñedos y gastronomía local." },
];

function generarVisitas({ uno, entre, si, anioActual, crearId, familias, personas }) {
  const socias = familias.filter((f) => f.pagado_hasta >= anioActual);
  const titularDe = new Map(), otrosDe = new Map();
  for (const p of personas) {
    if (p.rol === "titular") titularDe.set(p.familia, p);
    else if (p.rol === "conyuge") otrosDe.set(p.familia, p);
  }
  const pad = (n) => String(n).padStart(2, "0");
  const visitas = [], reservas = [];
  for (const v of CATALOGO_VISITAS) {
    const anio = v.siguiente ? anioActual + 1 : anioActual;
    const id = crearId();
    const fechaVisita = `${anio}-${pad(v.mes)}-${pad(v.dia)}`;
    const ex = v.tipo === "excursion";
    visitas.push({ id, tipo: ex ? "excursion" : "visita", titulo: v.titulo, fecha: fechaVisita, fecha_fin: v.fin ? `${anio}-${pad(v.mes)}-${pad(v.fin)}` : "", hora: v.hora, punto: v.punto,
      destino: v.destino || "", descripcion: v.descripcion || "", ocultar_web: false, guias: v.guias || 0, plazas: v.plazas, precio: v.precio ?? 3, nota: "", en_papelera: "" });
    // Los belenes se llenan y tienen lista de espera; las demás, a medias (las excursiones, aún con pocas).
    const llena = v.titulo.startsWith("Belenes");
    const cuantas = llena ? v.plazas + 6 : ex ? entre(Math.round(v.plazas * 0.15), Math.round(v.plazas * 0.5)) : entre(Math.round(v.plazas * 0.45), Math.round(v.plazas * 0.8));
    const usadas = new Set();
    let ocupadas = 0, dia = 1;
    while (ocupadas < cuantas) {
      const fam = uno(socias);
      if (usadas.has(fam.id)) continue;
      usadas.add(fam.id);
      // Acompañante: su cónyuge si lo tiene, o alguien con nombre (una amiga, un nieto…).
      const acompanantes = [];
      if (si(0.3)) {
        const c = otrosDe.get(fam.id);
        acompanantes.push(c ? `${c.nombre} ${c.apellidos.split(" ")[0]}` : `${uno(MUJERES.concat(HOMBRES))} ${uno(APELLIDOS)}`);
      }
      const n = 1 + acompanantes.length;
      const espera = ocupadas + n > v.plazas;
      ocupadas += n;
      const estado = espera ? "no_pagado" : ex ? (si(0.35) ? "pagado" : "no_pagado") : v.pasada ? (si(0.9) ? "pagado" : si(0.6) ? "no_fue" : "no_pagado") : si(0.62) ? "pagado" : "no_pagado";
      if (si(0.2)) dia = Math.min(dia + 1, 25);
      const mesReserva = v.mes === 1 ? 12 : v.mes;
      const anioReserva = v.mes === 1 ? anio - 1 : anio;
      const fechaReserva = ex ? `${anioActual}-12-${pad(Math.min(dia, 15))}` : `${anioReserva}-${pad(mesReserva - (v.mes === 1 ? 0 : 1) || 12)}-${pad(Math.min(dia, v.mes === 1 ? 3 : 28))}`;
      const avisada = !espera && !ex && (v.pasada || si(0.35))
        ? `${v.pasada ? `${anio}-${pad(v.mes)}-${pad(v.dia - 1)}` : `${anioActual}-12-0${entre(1, 3)}`} ${pad(entre(9, 13))}:${uno(["00", "15", "30", "45"])}`
        : "";
      reservas.push({
        id: crearId(), visita: id, familia: fam.id, persona: titularDe.get(fam.id)?.id || "", acompanantes: acompanantes.join(", "), personas: n,
        lista: espera ? "espera" : "apuntada", no_fue: estado === "no_fue", // quien no fue, aquí, había pagado
        estado: estado === "no_fue" ? "pagado" : estado, fecha_pago: estado === "pagado" || estado === "no_fue" ? fechaReserva : "", avisada, fecha: fechaReserva, nota: "", origen: "",
      });
    }
  }
  return { visitas, reservas };
}
