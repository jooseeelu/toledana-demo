// Filtros de socios, declarados en una lista para poder añadir más sin tocar las pantallas.
// Cada filtro sabe si está puesto, si una familia lo cumple y cómo describirse en lenguaje llano.

export const MODOS_ANIO = [
  { valor: "todos", etiqueta: "Todas las familias" },
  { valor: "activos", etiqueta: "Socios activos: han pagado este año" },
  { valor: "desde", etiqueta: "Su último pago es de un año o posterior" },
  { valor: "exacto", etiqueta: "Último año pagado (exacto)" },
  { valor: "entre", etiqueta: "Último año pagado entre dos años" },
  { valor: "pendientes", etiqueta: "Pagaron el año pasado y aún no este" },
  { valor: "sin_pagar", etiqueta: "No han pagado este año (todas)" },
];

export const OPCIONES_SITUACION = [
  { valor: "todas", etiqueta: "Todas" },
  { valor: "sin_bajas", etiqueta: "Sin las bajas" },
  { valor: "bajas", etiqueta: "Solo las bajas" },
  { valor: "colaboradores", etiqueta: "Colaboradores" },
];

export const OPCIONES_BARRIO = [
  { valor: "todos", etiqueta: "Todos" },
  { valor: "si", etiqueta: "Del barrio (SÍ)" },
  { valor: "no", etiqueta: "De fuera (NO)" },
];

export const OPCIONES_FORMA = [
  { valor: "todas", etiqueta: "Todas" },
  { valor: "transferencia", etiqueta: "Transferencia" },
  { valor: "bizum", etiqueta: "Bizum" },
  { valor: "efectivo", etiqueta: "Efectivo" },
  { valor: "sin_dato", etiqueta: "Sin dato (importado)" },
];

export const filtrosVacios = (anio) => ({ texto: "", anioModo: "todos", anio, anioHasta: anio, barrio: "todos", forma: "todas", situacion: "todas" });
/** Las claves de un filtro (para guardarlo o compararlo). */
export const CLAVES_FILTRO = Object.keys(filtrosVacios(2000));

// ctx: { anioActual, primerAnioActivo, formaDe(familia) }
export const FILTROS = [
  {
    clave: "anio",
    puesto: (f) => f.anioModo !== "todos",
    cumple: (fam, f, ctx) => {
      const h = fam.pagado_hasta || 0;
      if (f.anioModo === "activos") return h >= ctx.primerAnioActivo;
      if (f.anioModo === "al_dia") return h >= ctx.anioActual;
      if (f.anioModo === "desde") return h >= f.anio;
      if (f.anioModo === "exacto") return h === f.anio;
      if (f.anioModo === "entre") { const [a, b] = [f.anio, f.anioHasta ?? f.anio].sort((x, y) => x - y); return h >= a && h <= b; }
      if (f.anioModo === "pendientes") return h === ctx.anioActual - 1; // les toca renovar
      if (f.anioModo === "sin_pagar") return h < ctx.anioActual;
      return true;
    },
    describir: (f, ctx) => ({
      activos: `Socios activos (han pagado ${ctx.primerAnioActivo})`,
      al_dia: `Al día: han pagado ${ctx.anioActual}`,
      desde: `Último pago: ${f.anio} o posterior`,
      exacto: `Último año pagado: ${f.anio}`,
      entre: (() => { const [a, b] = [f.anio, f.anioHasta ?? f.anio].sort((x, y) => x - y); return a === b ? `Último año pagado: ${a}` : `Último año pagado entre ${a} y ${b}`; })(),
      pendientes: `Pagaron ${ctx.anioActual - 1} y aún no ${ctx.anioActual}`,
      sin_pagar: `No han pagado ${ctx.anioActual}`,
    })[f.anioModo],
  },
  {
    clave: "situacion",
    puesto: (f) => (f.situacion || "todas") !== "todas",
    cumple: (fam, f) => (f.situacion === "sin_bajas" ? !fam.baja : f.situacion === "bajas" ? !!fam.baja : !!fam.colaborador),
    describir: (f) => ({ sin_bajas: "Sin las bajas", bajas: "Solo las bajas", colaboradores: "Colaboradores" })[f.situacion],
  },
  {
    clave: "barrio",
    puesto: (f) => f.barrio !== "todos",
    cumple: (fam, f) => (f.barrio === "si" ? fam.en_barrio : !fam.en_barrio),
    describir: (f) => (f.barrio === "si" ? "Del barrio" : "De fuera del barrio"),
  },
  {
    clave: "forma",
    puesto: (f) => f.forma !== "todas",
    cumple: (fam, f, ctx) => ctx.formaDe(fam) === f.forma,
    describir: (f) => "Último pago: " + OPCIONES_FORMA.find((o) => o.valor === f.forma).etiqueta.toLowerCase(),
  },
];

export const aplicarFiltros = (familias, f, ctx) => {
  const puestos = FILTROS.filter((x) => x.puesto(f));
  return puestos.length ? familias.filter((fam) => puestos.every((x) => x.cumple(fam, f, ctx))) : familias;
};

export const describirFiltros = (f, ctx) => FILTROS.filter((x) => x.puesto(f)).map((x) => ({ clave: x.clave, texto: x.describir(f, ctx) }));
