// Una visita guiada o una excursión: datos, cómo va, apuntadas (con filtros y acompañantes por nombre) y lista de espera.
// Cada reserva: cobrar (cantidad y día; en las excursiones, primero una señal y luego el resto), no fue y avisada.
import { computed, reactive, ref } from "vue";
import { store, ANIO, visitaPorId, reservasDe, familiaPorId, personaPorId, personasDe, titular, nombreCompleto, resumenVisita, cambiarReserva, avisar,
  familiasVivas, buscar, personaBuscada, alDia, enEspera, quienesVan, nombresAcompanantes, textoAviso, revisarVisita, guardarVisita, borrarVisita,
  reservarVisita, cambiarAcompanantes, pasarAApuntadas, cancelarReserva, anotar, palabrasDe, cuentaReserva, cobrarReserva, corregirPagoReserva, quitarPagoReserva, marcarNoFue, canceladasDe } from "../store.js";
import { puede } from "../api.js";
import { pdfHojaVisita } from "../hojaVisita.js";
import { nombreExportacion, abrirPdf } from "../exportar.js";
import { CamposVisita } from "../formularios.js";
import { ir } from "../router.js";
import { fechaDeTexto, telefonoBonito, euros, plural, fechaCorta, normal, hoyMadrid } from "../util.js";
import { Icono, Dialogo } from "../ui.js";
import { BotonWhatsApp, mensaje } from "../whatsapp.js";

const FORMAS = { efectivo: "Efectivo", bizum: "Bizum", transferencia: "Transferencia" };
const ROLES = { titular: "Titular", conyuge: "Cónyuge", hijo: "Hijo/a", otro: "Otro" };

// Quién acompaña: se marcan personas de la familia o se escribe el nombre de cualquier otra.
const EditorAcompanantes = {
  components: { Icono },
  props: { lista: Array, familia: String, persona: String },
  setup(props) {
    const otro = ref("");
    const deLaFamilia = computed(() => (personasDe.value.get(props.familia) || []).filter((p) => p.id !== props.persona).map((p) => nombreCompleto(p)));
    const esta = (n) => props.lista.some((x) => normal(x) === normal(n));
    const alternar = (n) => { const i = props.lista.findIndex((x) => normal(x) === normal(n)); if (i >= 0) props.lista.splice(i, 1); else props.lista.push(n); };
    const anadir = () => { const n = otro.value.trim(); if (n && !esta(n)) props.lista.push(n.slice(0, 80)); otro.value = ""; };
    const quitar = (i) => props.lista.splice(i, 1);
    return { otro, deLaFamilia, esta, alternar, anadir, quitar };
  },
  template: `<fieldset class="elige">
    <legend>¿Va con alguien? <small>(opcional)</small></legend>
    <div v-if="deLaFamilia.length" class="chips-elegir">
      <button v-for="n in deLaFamilia" :key="n" type="button" class="chip-elegir" :class="{ elegido: esta(n) }" :aria-pressed="esta(n)" @click="alternar(n)">
        <Icono v-if="esta(n)" nombre="check" :tam="14" />{{ n }}
      </button>
    </div>
    <div class="fila-anadir">
      <input v-model="otro" maxlength="80" autocomplete="off" placeholder="Nombre de otra persona" aria-label="Nombre del acompañante" @keydown.enter.prevent="anadir" />
      <button type="button" class="boton boton-secundario" :disabled="!otro.trim()" @click="anadir"><Icono nombre="mas" :tam="18" /> Añadir</button>
    </div>
    <ul v-if="lista.length" class="lista-acompanantes">
      <li v-for="(n, i) in lista" :key="n"><span>{{ n }}</span><button type="button" class="boton-icono" :aria-label="'Quitar a ' + n" @click="quitar(i)"><Icono nombre="cerrar" :tam="16" /></button></li>
    </ul>
  </fieldset>`,
};

const FILTROS = [
  { valor: "todas", texto: "Todas", cumple: () => true },
  { valor: "pagado", texto: "Pagado", cumple: (x) => x.estado === "pagado" },
  { valor: "no_pagado", texto: "Sin pagar", cumple: (x) => x.debe },
  { valor: "senal", texto: "Con señal", cumple: (x) => x.conSenal, soloExcursion: true },
  { valor: "avisadas", texto: "Avisadas", cumple: (x) => !!x.avisada },
  { valor: "sin_avisar", texto: "Sin avisar", cumple: (x) => !x.avisada },
  { valor: "no_fue", texto: "No fue", cumple: (x) => x.no_fue },
];

export default {
  components: { Icono, Dialogo, CamposVisita, EditorAcompanantes, BotonWhatsApp },
  props: { id: String },
  setup(props) {
    const visita = computed(() => visitaPorId.value.get(props.id));
    const P = computed(() => palabrasDe(visita.value));
    const ex = computed(() => visita.value?.tipo === "excursion");
    const largo = (iso) => fechaDeTexto(iso, { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
    // «Del sábado 23 de abril al domingo 25 de abril» (excursión de varios días) o la fecha de siempre.
    const cuandoTexto = computed(() => { const v = visita.value; return v.fecha_fin ? `del ${largo(v.fecha)} al ${largo(v.fecha_fin)}` : fechaDeTexto(v.fecha); });
    const r = computed(() => resumenVisita(visita.value));
    const filas = computed(() => (reservasDe.value.get(props.id) || []).map((x) => {
      const f = familiaPorId.value.get(x.familia);
      const quien = personaPorId.value.get(x.persona) || titular(f);
      const nombre = nombreCompleto(quien);
      const c = cuentaReserva(x);
      return { ...x, c, debe: x.estado !== "pagado" && !x.no_fue, conSenal: x.estado !== "pagado" && c.pagado > 0, numero: f.numero, telefono: f.telefono, nombre, pila: quien?.nombre || "", quienes: quienesVan(x, nombre) };
    }));
    const apuntadas = computed(() => filas.value.filter((x) => !enEspera(x)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
    const espera = computed(() => filas.value.filter(enEspera)); // por orden de llegada
    const fecha = computed(() => cuandoTexto.value);

    // --- Filtros de las apuntadas ---
    const filtro = ref("todas");
    const filtros = computed(() => FILTROS.filter((f) => !f.soloExcursion || ex.value));
    const cuenta = (f) => apuntadas.value.filter(f.cumple).length;
    const vistas = computed(() => apuntadas.value.filter(FILTROS.find((f) => f.valor === filtro.value).cumple));

    const hoy = hoyMadrid();
    // --- Cobrar, corregir y devolver (los pagos no se borran: quedan anulados en el histórico) ---
    // En las excursiones se paga primero una reserva (la señal) y del total se descuenta (Vanesa, 18/12/2026).
    const cobro = reactive({ abierto: false, fila: null, pago: null, senal: false, importe: null, fecha: "", forma: "", error: "" });
    const abrirCobro = (fila) => Object.assign(cobro, { abierto: true, fila, pago: null, senal: ex.value && !fila.c.pagado && fila.estado !== "pagado", error: "", forma: "", fecha: fila.fecha_pago || hoyMadrid(),
      importe: ex.value && !fila.c.pagado && fila.estado !== "pagado" ? null : (fila.estado === "pagado" ? fila.c.total : fila.c.falta) || null });
    const elegirSenal = (si) => { cobro.senal = si; cobro.importe = si ? null : cobro.fila.c.falta || null; };
    const abrirCorregir = (fila, p) => { pagos.abierto = false; Object.assign(cobro, { abierto: true, fila, pago: p, senal: false, error: "", forma: p.forma === "sin_dato" ? "" : p.forma, fecha: p.fecha, importe: p.importe }); };
    const guardarCobro = () => {
      const datos = { importe: cobro.importe, fecha: cobro.fecha, forma: cobro.forma || "sin_dato" };
      const res = cobro.pago ? corregirPagoReserva(cobro.pago.id, datos) : cobrarReserva(cobro.fila.id, { ...datos, completo: !cobro.senal });
      if (res.ok) cobro.abierto = false; else cobro.error = res.motivo;
    };
    const pagos = reactive({ abierto: false, id: "" });
    const filaPagos = computed(() => filas.value.find((x) => x.id === pagos.id) || null);
    const abrirPagos = (fila) => Object.assign(pagos, { abierto: true, id: fila.id });
    const quitarPago = (devuelto) => { if (quitarPagoReserva(pagos.id, { devuelto })) avisar(devuelto ? "Anotado: se le ha devuelto el dinero." : "Pago quitado. Queda anulado en el histórico."); pagos.abierto = false; };
    const haPagado = (x) => !!x && (x.estado === "pagado" || x.c.pagado > 0);
    const textoPago = (x) => (x.estado === "pagado" ? `Pagado${x.c.pagado ? " " + euros(x.c.pagado) : ""}${x.fecha_pago ? " · " + fechaCorta(x.fecha_pago) : ""}` : `Señal ${euros(x.c.pagado)}${x.c.falta ? " · faltan " + euros(x.c.falta) : ""}`);

    // --- No fue: quien ha pagado sigue constando como pagado; si fue por enfermedad, se le devuelve ---
    const noFue = reactive({ abierto: false, fila: null, devolver: false });
    const pulsarNoFue = (x) => { if (!x.no_fue && haPagado(x)) Object.assign(noFue, { abierto: true, fila: x, devolver: false }); else marcarNoFue(x.id, !x.no_fue); };
    const confirmarNoFue = () => { marcarNoFue(noFue.fila.id, true, { devolver: noFue.devolver }); noFue.abierto = false; };
    const canceladas = computed(() => canceladasDe(props.id).map((x) => ({ ...x, c: cuentaReserva(x), numero: familiaPorId.value.get(x.familia).numero, quienes: quienesVan(x, nombreCompleto(personaPorId.value.get(x.persona) || titular(familiaPorId.value.get(x.familia)))) })));
    const verCanceladas = ref(false);
    const alternarAviso = (fila) => cambiarReserva(fila.id, { avisada: fila.avisada ? "" : true });
    // Hoja para llevar el día de la visita (PDF). Lleva teléfonos: se anota en el registro.
    const avisoCorto = (a) => { const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})$/.exec(a || ""); return m ? `${m[3]}/${m[2]} ${m[4]}` : a || ""; };
    const fila = (x) => ({ quienes: x.quienes, numero: x.numero, telefono: telefonoBonito(x.telefono || ""), personas: x.personas, pago: haPagado(x) ? (x.estado === "pagado" ? "Pagado" : "Señal") + (x.c.pagado ? " " + euros(x.c.pagado) : "") + (x.c.falta ? " Faltan " + euros(x.c.falta) : "") + (x.no_fue ? " No fue" : "") : x.no_fue ? "No fue" : "SIN PAGAR", avisada: avisoCorto(x.avisada) });
    const hoja = () => {
      const v = visita.value;
      const datos = {
        titulo: v.titulo,
        lineas: [
          fecha.value[0].toUpperCase() + fecha.value.slice(1) + (v.hora ? `, a las ${v.hora}` : ""),
          v.punto ? `${ex.value ? "Salida" : "Punto de encuentro"}: ${v.punto}` : "",
          [ex.value ? v.destino : `Guías: ${v.guias}`, v.precio ? `${euros(v.precio)} por persona` : "Gratis"].filter(Boolean).join(" · "),
          v.nota || "",
        ].filter(Boolean),
        resumen: `${plural(r.value.personas, "persona", "personas")} de ${v.plazas} plazas · ${r.value.pagado} pagadas · ${r.value.no_pagado} sin pagar${r.value.espera ? ` · ${r.value.espera} en espera` : ""}`,
        apuntadas: apuntadas.value.map(fila),
        espera: espera.value.map(fila),
        impreso: fechaCorta(hoyMadrid()),
      };
      abrirPdf(pdfHojaVisita(datos), nombreExportacion(ex.value ? "Hoja-excursion" : "Hoja-visita", v.titulo, v.fecha, "pdf"));
      anotar(`Imprimió la hoja de ${P.value.una}`, `${v.titulo} (${fechaCorta(v.fecha)}) · ${plural(apuntadas.value.length + espera.value.length, "reserva", "reservas")}`);
    };

    // --- Apuntar a alguien (solo familias socias) ---
    const alta = reactive({ abierto: false, texto: "", familia: null, persona: "", acompanantes: [], nota: "", error: "" });
    const abrirAlta = () => Object.assign(alta, { abierto: true, texto: "", familia: null, persona: "", acompanantes: [], nota: "", error: "" });
    // Un nº de socio se busca desde la primera cifra («7») y solo sale ese socio; un nombre, desde 2 letras.
    const numeroBuscado = computed(() => (/^\d{1,4}$/.test(alta.texto.trim()) ? alta.texto.trim() : ""));
    const buscando = computed(() => alta.texto.trim().length >= 2 || !!numeroBuscado.value);
    const resultados = computed(() => (!buscando.value ? [] : buscar(familiasVivas.value, alta.texto).slice(0, 6)));
    const elegirFamilia = (f) => {
      Object.assign(alta, { familia: f, error: "", acompanantes: [] });
      const ps = personasDe.value.get(f.id) || [], buscada = personaBuscada(f, alta.texto);
      alta.persona = buscada ? buscada.id : ps.length === 1 ? ps[0].id : "";
    };
    const permiso = computed(() => (alta.familia?.baja ? { ok: false, motivo: `La familia nº ${alta.familia.numero} está de baja.` } : !alta.familia || alDia(alta.familia) ? { ok: true }
      : { ok: false, motivo: `La familia nº ${alta.familia.numero} no ha pagado la cuota de socio de ${ANIO}. Para apuntarse a ${P.value.una} hay que tener pagada la cuota del año.` }));
    const personasFamilia = computed(() => (alta.familia ? personasDe.value.get(alta.familia.id) || [] : []));
    const elegirPersona = (id) => { alta.persona = id; const n = nombreCompleto(personaPorId.value.get(id)); alta.acompanantes = alta.acompanantes.filter((x) => normal(x) !== normal(n)); };
    const iranAlta = computed(() => 1 + alta.acompanantes.length);
    const apuntar = () => {
      const res = reservarVisita(props.id, { familia: alta.familia.id, persona: alta.persona, acompanantes: alta.acompanantes, nota: alta.nota });
      if (res.ok) alta.abierto = false; else alta.error = res.motivo;
    };
    const irAFicha = () => { const id = alta.familia.id; alta.abierto = false; ir("familia/" + id); };

    // --- Cambiar quién va (acompañantes) y la nota de una reserva ---
    const edita = reactive({ abierto: false, fila: null, acompanantes: [], nota: "" });
    const abrirEdita = (fila) => Object.assign(edita, { abierto: true, fila, acompanantes: nombresAcompanantes(fila), nota: fila.nota || "" });
    const guardarEdita = () => { cambiarAcompanantes(edita.fila.id, edita.acompanantes, edita.nota); edita.abierto = false; };

    // --- Cancelar una reserva o quitar de la espera (no se borra: queda como cancelada) ---
    const cancela = reactive({ abierto: false, fila: null, devolver: false });
    const pedirCancelar = (fila) => Object.assign(cancela, { abierto: true, fila, devolver: false });
    const confirmarCancelar = () => { cancelarReserva(cancela.fila.id, { devolver: cancela.devolver }); cancela.abierto = false; };

    // --- Cambiar los datos de la visita ---
    const editar = reactive({ abierto: false, modelo: {}, errores: {}, error: "" });
    const abrirEditar = () => Object.assign(editar, { abierto: true, modelo: { ...visita.value }, errores: {}, error: "" });
    const guardarEditar = () => {
      const { errores, datos } = revisarVisita(editar.modelo);
      editar.errores = errores;
      if (Object.keys(errores).length) return;
      guardarVisita(props.id, datos);
      editar.abierto = false;
    };
    const borrar = () => {
      const res = borrarVisita(props.id);
      if (!res.ok) { editar.error = res.motivo; return; }
      editar.abierto = false;
      ir(P.value.lista);
    };

    // Mensajes de WhatsApp
    const cuandoVisita = () => { const v = visita.value; return (v.fecha_fin ? `del ${largo(v.fecha)} al ${largo(v.fecha_fin)}, salida` : "el " + largo(v.fecha)) + (v.hora ? " a las " + v.hora : ""); };
    const mensajesAviso = (x) => () => {
      const v = visita.value, precio = v.precio ? euros(x.personas * v.precio) + (x.personas > 1 ? " (" + euros(v.precio) + " por persona)" : "") : "gratis";
      return [mensaje(ex.value ? "excursion" : "visita", { nombre: x.pila, visita: v.titulo, cuando: cuandoVisita(), punto: v.punto || "por confirmar", personas: plural(x.personas, "persona", "personas"), precio })];
    };
    const mensajesPlaza = (x) => () => [mensaje(ex.value ? "plaza_excursion" : "plaza_visita", { nombre: x.pila, visita: visita.value.titulo, cuando: cuandoVisita() })];
    const marcarAvisada = (x) => () => { if (!x.avisada) cambiarReserva(x.id, { avisada: true }); };
    return { hoy, cobro, abrirCobro, elegirSenal, abrirCorregir, guardarCobro, pagos, filaPagos, abrirPagos, quitarPago, haPagado, textoPago, noFue, pulsarNoFue, confirmarNoFue, canceladas, verCanceladas, filtros, FORMAS, P, ex, puede, numeroBuscado, buscando, mensajesAviso, mensajesPlaza, marcarAvisada, store, ANIO, visita, r, apuntadas, espera, fecha, filtro, cuenta, vistas, alternarAviso, hoja, alta, abrirAlta, resultados, elegirFamilia,
      permiso, personasFamilia, elegirPersona, iranAlta, apuntar, irAFicha, edita, abrirEdita, guardarEdita, cancela, pedirCancelar, confirmarCancelar,
      editar, abrirEditar, guardarEditar, borrar, pasarAApuntadas, textoAviso, ROLES, ir, telefonoBonito, euros, plural, fechaCorta, nombreCompleto, titular, alDia, personaBuscada };
  },
  template: `<section class="pantalla" v-if="visita && puede(P.permiso)">
    <button class="boton boton-texto volver" @click="ir(P.lista)"><Icono nombre="atras" /> Todas las {{ P.plural }}</button>
    <header class="cabecera-pantalla">
      <div>
        <h1>{{ visita.titulo }}</h1>
        <p class="subtitulo primera-mayuscula">{{ fecha }}<template v-if="visita.hora">, {{ ex ? 'salida a las' : 'a las' }} {{ visita.hora }}</template></p>
      </div>
      <div class="acciones-lista">
        <button v-if="puede(P.permisoDatos)" class="boton boton-secundario" @click="abrirEditar"><Icono nombre="editar" :tam="18" /> Cambiar {{ P.la }}</button>
      </div>
    </header>

    <div class="ficha-rejilla">
      <section class="tarjeta">
        <h2>Datos de {{ P.la }}</h2>
        <dl class="datos">
          <div v-if="ex && visita.destino"><dt>Destino</dt><dd>{{ visita.destino }}</dd></div>
          <div><dt>{{ ex ? 'Salida' : 'Punto de encuentro' }}</dt><dd>{{ visita.punto || '—' }}</dd></div>
          <div v-if="!ex"><dt>Guías</dt><dd>{{ visita.guias }}</dd></div>
          <div><dt>Precio</dt><dd>{{ visita.precio ? euros(visita.precio) + ' por persona' : 'Gratis' }}</dd></div>
          <div v-if="visita.nota"><dt>Nota</dt><dd>{{ visita.nota }}</dd></div>
          <div><dt>En la web</dt><dd>{{ visita.ocultar_web ? 'No sale' : visita.descripcion || 'Sale, sin frase' }}</dd></div>
        </dl>
      </section>
      <section class="tarjeta">
        <h2>Cómo va</h2>
        <ul class="lista-cifras">
          <li><span>Personas apuntadas</span><b>{{ r.personas }} <small>de {{ visita.plazas }}</small></b></li>
          <li><span>Reservas pagadas</span><b class="texto-ok">{{ r.pagado }}</b></li>
          <li><span>Sin pagar</span><b class="texto-error">{{ r.no_pagado }}</b></li>
          <li v-if="r.senal"><span>De ellas, con señal</span><b>{{ r.senal }}</b></li>
          <li v-if="ex || puede('cuentas')"><span>Cobrado</span><b>{{ euros(r.cobrado) }}</b></li>
          <li><span>No fueron</span><b>{{ r.no_fue }}</b></li>
          <li><span>Avisadas</span><b>{{ r.avisadas }} <small>de {{ r.reservas }}</small></b></li>
          <li><span>En lista de espera</span><b>{{ r.espera }}<small v-if="r.espera"> ({{ plural(r.personasEspera, 'persona', 'personas') }})</small></b></li>
        </ul>
      </section>
    </div>

    <div class="acciones-ficha">
      <button class="boton boton-principal boton-enorme" @click="abrirAlta"><Icono nombre="mas" :tam="18" /> Apuntar a alguien</button>
      <button class="boton boton-secundario" @click="hoja"><Icono nombre="imprimir" /> Hoja de {{ P.la }}</button>
    </div>

    <section class="tarjeta">
      <h2>Apuntadas <small>({{ apuntadas.length }} {{ apuntadas.length === 1 ? 'reserva' : 'reservas' }}, {{ plural(r.personas, 'persona', 'personas') }})</small></h2>
      <div v-if="apuntadas.length" class="chips-elegir filtros-reservas" role="group" aria-label="Ver reservas">
        <button v-for="f in filtros" :key="f.valor" type="button" class="chip-elegir" :class="{ elegido: filtro === f.valor }" :aria-pressed="filtro === f.valor" @click="filtro = f.valor">{{ f.texto }} ({{ cuenta(f) }})</button>
      </div>
      <p v-if="!apuntadas.length" class="nota">Todavía no hay nadie apuntado. Pulsa «Apuntar a alguien».</p>
      <p v-else-if="!vistas.length" class="nota">No hay ninguna reserva así.</p>
      <ul class="reservas">
        <li v-for="x in vistas" :key="x.id" class="reserva" :class="{ impago: x.debe }">
          <div class="reserva-datos">
            <b>{{ x.quienes }}</b>
            <span>Socio nº {{ x.numero }} · {{ plural(x.personas, 'persona', 'personas') }}<template v-if="x.personas > 1 && visita.precio"> · {{ euros(x.personas * visita.precio) }}</template></span>
            <span v-if="x.c.devuelto" class="nota">Se le devolvieron {{ euros(x.c.devuelto) }}.</span>
            <span v-if="x.nota" class="alumno-nota">«{{ x.nota }}»</span>
            <span v-if="x.telefono" class="telefono-con-whatsapp">
              <a class="enlace-tel" :href="'tel:' + x.telefono"><Icono nombre="telefono" :tam="20" /> {{ telefonoBonito(x.telefono) }}</a>
              <BotonWhatsApp :telefono="x.telefono" :quien="x.nombre" :mensajes="mensajesAviso(x)" :marcar="marcarAvisada(x)" :texto-marcar="x.avisada ? 'Ya estaba avisada' : 'Marcar como avisada'" texto="WhatsApp" />
            </span>
          </div>
          <div class="reserva-acciones">
            <button v-if="haPagado(x)" type="button" class="estado estado-boton" :class="x.estado === 'pagado' ? 'estado-ok' : 'estado-neutro'" title="Ver, corregir o devolver" @click="abrirPagos(x)"><Icono :nombre="x.estado === 'pagado' ? 'check' : 'euro'" :tam="16" /> {{ textoPago(x) }} <Icono nombre="editar" :tam="14" /></button>
            <span v-else-if="x.debe" class="estado estado-impago"><Icono nombre="alerta" :tam="16" /> Sin pagar</span>
            <button v-if="x.estado !== 'pagado'" type="button" class="boton boton-secundario boton-cobrar" @click="abrirCobro(x)"><Icono nombre="euro" :tam="18" /> {{ x.c.pagado ? 'Cobrar el resto' : 'Cobrar' }}</button>
            <button type="button" class="boton-aviso" :class="{ 'no-fue': x.no_fue }" :aria-pressed="!!x.no_fue" @click="pulsarNoFue(x)"><Icono nombre="cerrar" :tam="18" /> No fue</button>
            <button type="button" class="boton-aviso" :class="{ hecho: x.avisada }" :aria-pressed="!!x.avisada" @click="alternarAviso(x)">
              <Icono :nombre="x.avisada ? 'check' : 'telefono'" :tam="20" /> {{ x.avisada ? 'Avisada ' + textoAviso(x.avisada) : 'Marcar como avisada' }}
            </button>
            <div class="reserva-mas">
              <button type="button" class="boton boton-texto" @click="abrirEdita(x)"><Icono nombre="editar" :tam="16" /> Acompañantes y nota</button>
              <button type="button" class="boton boton-texto texto-error" @click="pedirCancelar(x)"><Icono nombre="cerrar" :tam="16" /> Cancelar</button>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <section class="tarjeta">
      <h2>Reservas en lista de espera <small>({{ espera.length }})</small></h2>
      <p v-if="espera.length && r.libres" class="aviso-fijo aviso-plaza"><Icono nombre="info" /> <span>{{ r.libres === 1 ? 'Queda 1 plaza libre' : 'Quedan ' + r.libres + ' plazas libres' }}: llama a la primera de la lista y, si quiere ir, pulsa «Pasar a apuntadas».</span></p>
      <p v-else class="nota">Por orden de llegada. <b>Se rellena sola</b>: cuando ya no quedan plazas, quien se apunta con «Apuntar a alguien» entra aquí. Si alguien cancela, se llama a la primera.</p>
      <ol class="alumnos">
        <li v-for="(x, n) in espera" :key="x.id" class="alumno">
          <span class="alumno-orden">{{ n + 1 }}</span>
          <span class="alumno-datos">
            <b>{{ x.quienes }}</b>
            <span>Socio nº {{ x.numero }} · {{ plural(x.personas, 'persona', 'personas') }}<template v-if="x.telefono"> · {{ telefonoBonito(x.telefono) }}</template><template v-if="x.fecha"> · desde el {{ fechaCorta(x.fecha) }}</template></span>
          </span>
          <span class="alumno-pago">
            <BotonWhatsApp :telefono="x.telefono" :quien="x.nombre" :mensajes="mensajesPlaza(x)" />
            <button class="boton boton-cobrar" :class="r.libres >= x.personas ? 'boton-principal' : 'boton-secundario'" @click="pasarAApuntadas(x.id)"><Icono nombre="check" :tam="18" /> Pasar a apuntadas</button>
            <button class="boton-icono boton-baja" type="button" :aria-label="'Quitar de la lista de espera a ' + x.nombre" title="Quitar de la espera" @click="pedirCancelar(x)"><Icono nombre="cerrar" :tam="18" /></button>
          </span>
        </li>
      </ol>
    </section>

    <section v-if="canceladas.length" class="tarjeta">
      <button type="button" class="boton boton-texto" :aria-expanded="verCanceladas" @click="verCanceladas = !verCanceladas"><Icono :nombre="verCanceladas ? 'cerrar' : 'info'" :tam="18" /> {{ verCanceladas ? 'Ocultar las canceladas' : 'Ver las canceladas (' + canceladas.length + ')' }}</button>
      <ul v-if="verCanceladas" class="lista-bajas">
        <li v-for="x in canceladas" :key="x.id"><b>{{ x.quienes }}</b> <span>Socio nº {{ x.numero }}</span> <span class="nota">{{ haPagado(x) ? textoPago(x) + ' · sin devolver' : x.c.devuelto ? 'Se le devolvieron ' + euros(x.c.devuelto) : 'No había pagado' }}</span></li>
      </ul>
    </section>

    <Dialogo :abierto="cobro.abierto" :titulo="cobro.pago ? 'Corregir el pago' : 'Cobrar ' + P.la" @cerrar="cobro.abierto = false">
      <template v-if="cobro.fila">
        <p class="dialogo-quien"><b>{{ cobro.fila.quienes }}</b> · Socio nº {{ cobro.fila.numero }}</p>
        <p v-if="cobro.pago" class="nota">Cambia lo que esté mal. El pago anterior no se borra: queda anulado en el histórico.</p>
        <p v-else-if="cobro.fila.c.total" class="nota">{{ plural(cobro.fila.personas, 'persona', 'personas') }} × {{ euros(visita.precio) }} = <b>{{ euros(cobro.fila.c.total) }}</b><template v-if="cobro.fila.c.pagado"> · ya pagó {{ euros(cobro.fila.c.pagado) }} · <b>faltan {{ euros(cobro.fila.c.falta) }}</b></template></p>
        <div v-if="!cobro.pago && ex && cobro.fila.estado !== 'pagado'" class="opciones-grandes opciones-dos" role="group" aria-label="Qué paga">
          <button type="button" class="opcion" :class="{ elegida: cobro.senal }" :aria-pressed="cobro.senal" @click="elegirSenal(true)"><b>{{ cobro.fila.c.pagado ? 'Otra parte' : 'La reserva (señal)' }}</b><small>se descuenta del total</small></button>
          <button type="button" class="opcion" :class="{ elegida: !cobro.senal }" :aria-pressed="!cobro.senal" @click="elegirSenal(false)"><b>{{ cobro.fila.c.pagado ? 'Todo lo que falta' : 'Todo' }}</b><small>queda pagada</small></button>
        </div>
        <div class="campos-fila">
          <label class="campo"><span>¿Cuánto paga? (€)</span><input v-model.number="cobro.importe" type="number" min="0.5" step="0.5" inputmode="decimal" /></label>
          <label class="campo"><span>Día del pago</span><input v-model="cobro.fecha" type="date" min="2000-01-01" :max="hoy" /></label>
        </div>
        <fieldset class="elige">
          <legend>¿Cómo paga? <small>(opcional)</small></legend>
          <div class="chips-elegir">
            <button v-for="(n, k) in FORMAS" :key="k" type="button" class="chip-elegir" :class="{ elegido: cobro.forma === k }" :aria-pressed="cobro.forma === k" @click="cobro.forma = cobro.forma === k ? '' : k"><Icono :nombre="k" :tam="16" /> {{ n }}</button>
          </div>
        </fieldset>
        <p v-if="!cobro.pago && cobro.senal && cobro.importe > 0 && cobro.fila.c.falta > cobro.importe" class="total">Quedarán por pagar: <b>{{ euros(cobro.fila.c.falta - cobro.importe) }}</b></p>
        <p v-if="cobro.error" class="texto-error" role="alert">{{ cobro.error }}</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="cobro.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="!(cobro.importe > 0)" @click="guardarCobro"><Icono nombre="check" /> {{ cobro.importe > 0 ? 'Guardar' : 'Escribe cuánto paga' }}</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="pagos.abierto && !!filaPagos" titulo="Lo que ha pagado" @cerrar="pagos.abierto = false">
      <template v-if="filaPagos">
        <p class="dialogo-quien"><b>{{ filaPagos.quienes }}</b> · Socio nº {{ filaPagos.numero }}</p>
        <ul v-if="filaPagos.c.pagos.length" class="lista-simple">
          <li v-for="p in filaPagos.c.pagos" :key="p.id" class="fila-con-boton">
            <span class="fila-enlace-texto"><b>{{ euros(p.importe) }}<template v-if="p.nota === 'Señal' || p.nota === 'Resto'"> · {{ p.nota }}</template></b><span>{{ fechaCorta(p.fecha) }}<template v-if="FORMAS[p.forma]"> · {{ FORMAS[p.forma] }}</template></span></span>
            <button type="button" class="boton boton-texto" @click="abrirCorregir(filaPagos, p)"><Icono nombre="editar" :tam="16" /> Corregir</button>
          </li>
        </ul>
        <template v-else>
          <p class="nota">Está marcada como pagada{{ filaPagos.fecha_pago ? ' el ' + fechaCorta(filaPagos.fecha_pago) : '' }}, pero no se apuntó cuánto.</p>
          <button type="button" class="boton boton-secundario" @click="pagos.abierto = false; abrirCobro(filaPagos)"><Icono nombre="euro" :tam="18" /> Apuntar cuánto pagó y qué día</button>
        </template>
        <p v-if="filaPagos.c.falta" class="total">Faltan: <b>{{ euros(filaPagos.c.falta) }}</b></p>
        <div class="zona-borrar">
          <button type="button" class="boton boton-texto" @click="quitarPago(true)"><Icono nombre="euro" :tam="18" /> Se le ha devuelto el dinero</button>
          <button type="button" class="boton boton-texto texto-error" @click="quitarPago(false)"><Icono nombre="cerrar" :tam="18" /> No ha pagado: lo puse por error</button>
        </div>
      </template>
      <template #pie><button class="boton boton-secundario" @click="pagos.abierto = false">Cerrar</button></template>
    </Dialogo>

    <Dialogo :abierto="noFue.abierto" titulo="No fue" @cerrar="noFue.abierto = false">
      <template v-if="noFue.fila">
        <p class="dialogo-quien"><b>{{ noFue.fila.quienes }}</b> · {{ textoPago(noFue.fila) }}</p>
        <div class="opciones-lista" role="group" aria-label="Qué pasa con el dinero">
          <button type="button" class="opcion opcion-fila opcion-doble" :class="{ elegida: !noFue.devolver }" :aria-pressed="!noFue.devolver" @click="noFue.devolver = false"><Icono nombre="check" /><b>No se devuelve</b><small>Sigue constando como pagado. Se le puede ofrecer ir a otra cosa.</small></button>
          <button type="button" class="opcion opcion-fila opcion-doble" :class="{ elegida: noFue.devolver }" :aria-pressed="noFue.devolver" @click="noFue.devolver = true"><Icono nombre="euro" /><b>Se le devuelve</b><small>No pudo ir por enfermedad.</small></button>
        </div>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="noFue.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="confirmarNoFue"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="alta.abierto" :titulo="'Apuntar a ' + P.la" @cerrar="alta.abierto = false">
      <p class="nota">Solo pueden apuntarse <b>socios</b>. Busca por el nº de socio o por el nombre de cualquier persona de la familia.</p>
      <template v-if="!alta.familia">
        <label class="buscador buscador-peque">
          <Icono nombre="buscar" />
          <input v-model="alta.texto" type="search" placeholder="Nº de socio, nombre o apellido" aria-label="Buscar familia" autocomplete="off" autofocus />
        </label>
        <ul v-if="resultados.length" class="lista-simple">
          <li v-for="f in resultados" :key="f.id">
            <button class="fila-enlace" @click="elegirFamilia(f)">
              <span class="num-socio num-socio-peque">{{ f.numero }}</span>
              <span class="fila-enlace-texto"><b>{{ nombreCompleto(titular(f)) }}</b><span v-if="personaBuscada(f, alta.texto)" class="persona-encontrada">{{ nombreCompleto(personaBuscada(f, alta.texto)) }} · {{ personaBuscada(f, alta.texto).papel }}</span><span>{{ f.calle }}, {{ f.portal }}</span></span>
              <span v-if="alDia(f)" class="estado estado-ok">Socia {{ ANIO }}</span>
              <span v-else class="estado estado-impago">No socia {{ ANIO }}</span>
            </button>
          </li>
        </ul>
        <p v-else-if="numeroBuscado" class="nota">No hay ningún socio con el nº {{ numeroBuscado }}.</p>
        <p v-else-if="buscando" class="nota">No encuentro ninguna familia con esos datos.</p>
      </template>
      <template v-else>
        <div class="familia-elegida">
          <span class="num-socio num-socio-peque">{{ alta.familia.numero }}</span>
          <b>{{ nombreCompleto(titular(alta.familia)) }}</b>
          <button class="boton boton-texto" @click="alta.familia = null">Cambiar</button>
        </div>
        <div v-if="!permiso.ok" class="aviso-fijo aviso-error">
          <Icono nombre="alerta" />
          <div>
            <p>{{ permiso.motivo }}</p>
            <button class="boton boton-secundario" @click="irAFicha"><Icono nombre="euro" :tam="20" /> Ir a su ficha para cobrar la cuota</button>
          </div>
        </div>
        <template v-else>
          <fieldset class="elige">
            <legend>¿Quién se apunta?</legend>
            <div class="opciones-lista">
              <button v-for="p in personasFamilia" :key="p.id" type="button" class="opcion opcion-fila" :class="{ elegida: alta.persona === p.id }" :aria-pressed="alta.persona === p.id" @click="elegirPersona(p.id)">
                <Icono nombre="persona" /><b>{{ nombreCompleto(p) }}</b><small>{{ ROLES[p.rol] }}</small>
              </button>
            </div>
          </fieldset>
          <EditorAcompanantes v-if="alta.persona" :lista="alta.acompanantes" :familia="alta.familia.id" :persona="alta.persona" />
          <label v-if="alta.persona" class="campo"><span>Nota (opcional)</span><input v-model="alta.nota" maxlength="1000" autocomplete="off" placeholder="Por ejemplo: va en silla de ruedas" /></label>
          <p v-if="alta.persona" class="total">Van: <b>{{ plural(iranAlta, 'persona', 'personas') }}</b></p>
          <p v-if="alta.persona && (r.espera || r.libres < iranAlta)" class="texto-aviso">{{ r.libres >= iranAlta ? 'Hay gente esperando' : r.libres ? 'Solo quedan ' + plural(r.libres, 'plaza', 'plazas') : 'No quedan plazas' }}: quedará en la lista de espera.</p>
        </template>
        <p v-if="alta.error" class="texto-error">{{ alta.error }}</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="alta.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="!alta.familia || !permiso.ok || !alta.persona" @click="apuntar"><Icono nombre="check" /> {{ alta.persona && (r.espera || r.libres < iranAlta) ? 'Apuntar en espera' : 'Apuntar' }}</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="edita.abierto" titulo="Acompañantes y nota" @cerrar="edita.abierto = false">
      <template v-if="edita.fila">
        <p class="dialogo-quien"><b>{{ edita.fila.nombre }}</b> · Socio nº {{ edita.fila.numero }}</p>
        <EditorAcompanantes :lista="edita.acompanantes" :familia="edita.fila.familia" :persona="edita.fila.persona" />
        <label class="campo"><span>Nota</span><input v-model="edita.nota" maxlength="1000" autocomplete="off" /></label>
        <p class="total">Van: <b>{{ plural(1 + edita.acompanantes.length, 'persona', 'personas') }}</b></p>
        <p v-if="edita.fila.lista !== 'espera' && r.personas - edita.fila.personas + 1 + edita.acompanantes.length > visita.plazas && 1 + edita.acompanantes.length > edita.fila.personas" class="texto-aviso" role="alert">Se pasan las plazas: quedarían {{ r.personas - edita.fila.personas + 1 + edita.acompanantes.length }} personas para {{ visita.plazas }} plazas.</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="edita.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarEdita"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="cancela.abierto" :titulo="cancela.fila && cancela.fila.lista === 'espera' ? 'Quitar de la lista de espera' : 'Cancelar la reserva'" @cerrar="cancela.abierto = false">
      <template v-if="cancela.fila">
        <p class="dialogo-quien"><b>{{ cancela.fila.quienes }}</b> · Socio nº {{ cancela.fila.numero }}</p>
        <p v-if="cancela.fila.lista === 'espera'">Deja de estar en la lista de espera de {{ P.esta }}.</p>
        <p v-else>Deja de estar apuntada y {{ cancela.fila.personas === 1 ? 'su plaza queda libre' : 'sus ' + cancela.fila.personas + ' plazas quedan libres' }}<template v-if="espera.length"> para la primera de la lista de espera ({{ espera[0].nombre }})</template>.</p>
        <div v-if="haPagado(cancela.fila)" class="opciones-lista" role="group" aria-label="Qué pasa con el dinero">
          <p class="nota"><b>{{ textoPago(cancela.fila) }}</b></p>
          <button type="button" class="opcion opcion-fila opcion-doble" :class="{ elegida: !cancela.devolver }" :aria-pressed="!cancela.devolver" @click="cancela.devolver = false"><Icono nombre="check" /><b>No se devuelve</b><small>Sigue constando como pagado. Se le puede ofrecer ir a otra cosa.</small></button>
          <button type="button" class="opcion opcion-fila opcion-doble" :class="{ elegida: cancela.devolver }" :aria-pressed="cancela.devolver" @click="cancela.devolver = true"><Icono nombre="euro" /><b>Se le devuelve</b><small>No puede ir por enfermedad.</small></button>
        </div>
        <p class="nota">No se borra: queda anotada como cancelada.</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="cancela.abierto = false">Volver</button>
        <button class="boton boton-peligro" @click="confirmarCancelar"><Icono nombre="check" /> {{ cancela.fila && cancela.fila.lista === 'espera' ? 'Quitar de la espera' : 'Cancelar la reserva' }}</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="editar.abierto" :titulo="'Cambiar ' + P.la" @cerrar="editar.abierto = false">
      <CamposVisita :modelo="editar.modelo" :errores="editar.errores" />
      <p v-if="editar.modelo.plazas < r.personas" class="texto-aviso">Hay {{ r.personas }} personas apuntadas: con {{ editar.modelo.plazas }} plazas {{ P.la }} quedará por encima del límite (no se quita a nadie).</p>
      <div v-if="puede('papelera')" class="zona-borrar">
        <button class="boton boton-texto texto-error" @click="borrar"><Icono nombre="papelera" :tam="18" /> Borrar {{ P.esta }}</button>
        <p v-if="editar.error" class="texto-error">{{ editar.error }}</p>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="editar.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarEditar"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>
  </section>
  <section v-else class="pantalla vacio"><p><b>No encuentro esa visita o excursión.</b></p><button class="boton boton-secundario" @click="ir('inicio')">Ir al inicio</button></section>`,
};
