// Un grupo de taller: alumnos, quién ha pagado (y cómo), lista de espera, apuntar, cobrar, dar de baja,
// cambiar los datos del grupo e imprimir la lista de asistencia (completa o para el monitor).
import { computed, reactive, ref } from "vue";
import { store, ANIO, grupoPorId, tallerPorId, inscripcionesDe, personaPorId, familiaPorId, personasDe, pagoDeInscripcion, ocupacion, esGratis,
  nombreGrupo, horario, nombreCompleto, titular, alDia, buscar, personaBuscada, fechaCobroValida, puedeApuntarse, inscribir, cobrarTaller, avisar, anotar, familiasVivas,
  nombresMonitores, revisarGrupo, guardarGrupo, borrarGrupo, darDeBajaInscripcion, pasarAlGrupo, cambiarNotaInscripcion, encolarCarnetTaller, tieneCarnetDeTaller, marcarSellado, corregirPagoTaller, delCursoPasado, renovarInscripcion } from "../store.js";
import { puede } from "../api.js";
import { CamposGrupo } from "../formularios.js";
import CobrosTaller from "./CobrosTaller.js";
import { pdfAsistencia } from "../asistencia.js";
import { importeProporcional } from "../proporcional.js";
import { nombreExportacion, abrirPdf } from "../exportar.js";
import { ir, ruta } from "../router.js";
import { euros, plural, telefonoBonito, fechaCorta, hoyMadrid } from "../util.js";
import { Icono, Dialogo } from "../ui.js";
import { BotonWhatsApp, mensaje } from "../whatsapp.js";

const FORMAS = { transferencia: "Transferencia", bizum: "Bizum", efectivo: "Efectivo", sin_dato: "Sin dato" };
const ROLES = { titular: "Titular", conyuge: "Cónyuge", hijo: "Hijo/a", otro: "Otro" };

export default {
  components: { Icono, Dialogo, CamposGrupo, BotonWhatsApp, CobrosTaller },
  props: { id: String },
  setup(props) {
    const grupo = computed(() => grupoPorId.value.get(props.id));
    const taller = computed(() => grupo.value && tallerPorId.value.get(grupo.value.taller));
    const o = computed(() => ocupacion(grupo.value));
    const gratis = computed(() => esGratis(grupo.value)); // gratis con el carnet de socio: no se cobra
    const filas = computed(() => (inscripcionesDe.value.get(props.id) || []).map((i) => {
      const p = personaPorId.value.get(i.persona), f = familiaPorId.value.get(i.familia);
      return { ...i, nombre: nombreCompleto(p), pila: p?.nombre || "", numero: f.numero, telefono: f.telefono, pago: pagoDeInscripcion.value.get(i.id),
        // Pasó del cuatrimestre anterior sin tener aún la cuota de socio del año: hay que cobrársela
        sinCuota: !!i.viene_de && !alDia(f) };
    }).sort((a, b) => a.fecha.localeCompare(b.fecha)));
    const dentro = computed(() => filas.value.filter((f) => f.estado !== "lista_espera"));
    const espera = computed(() => filas.value.filter((f) => f.estado === "lista_espera"));
    const pct = computed(() => (o.value.aforo ? Math.min(100, Math.round((o.value.dentro / o.value.aforo) * 100)) : 0) + "%");
    const monitor = computed(() => nombresMonitores(grupo.value));
    const varios = computed(() => (grupo.value?.monitores || []).length > 1);

    // --- Filtro de alumnos: todos, pagado, sin pagar ---
    const verPago = ref("todos");
    const pagados = computed(() => dentro.value.filter((a) => a.pago).length);
    // «Sin sellar»: han pagado pero aún no han pasado a que les sellen el cuatrimestre en el carnet (Vanesa, 4/12/2026).
    const sinSellar = computed(() => dentro.value.filter((a) => a.pago && !a.carnet_sellado).length);
    const alumnos = computed(() => (verPago.value === "pagado" ? dentro.value.filter((a) => a.pago) : verPago.value === "sin_pagar" ? dentro.value.filter((a) => !a.pago)
      : verPago.value === "sin_sellar" ? dentro.value.filter((a) => a.pago && !a.carnet_sellado) : dentro.value));
    // Desde las cifras de arriba, bajar a la lista de espera o a los alumnos sin pagar (Vanesa: «por si hay mucha gente y tienen que bajar mucho»).
    const bajarA = (id) => {
      const quieto = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(id)?.scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "start" });
    };
    const verSinPagar = () => { verPago.value = "sin_pagar"; bajarA("alumnos-grupo"); };

    // --- Corregir un pago (Vanesa: «por si se equivocan de día de pago al ponerlo») ---
    // El pago no se cambia: se anula y se guarda uno nuevo con los datos buenos (los dos quedan en el histórico).
    const correccion = reactive({ abierto: false, fila: null, forma: "", importe: 0, fecha: "", motivo: "", error: "" });
    const abrirCorreccion = (fila) => Object.assign(correccion, { abierto: true, fila, forma: fila.pago.forma === "sin_dato" ? "" : fila.pago.forma, importe: fila.pago.importe || grupo.value.precio,
      fecha: fila.pago.fecha, motivo: "", error: "" });
    const guardarCorreccion = () => {
      const r = corregirPagoTaller(correccion.fila.pago.id, { forma: correccion.forma, importe: correccion.importe, fecha: correccion.fecha, motivo: correccion.motivo });
      if (r.ok) correccion.abierto = false; else correccion.error = r.motivo;
    };

    // --- Dar de baja (del grupo o de la lista de espera) ---
    // Se puede poner el motivo (Vanesa: «que se pueda poner el motivo de la baja»).
    const baja = reactive({ abierto: false, fila: null, motivo: "" });
    const pedirBaja = (fila) => Object.assign(baja, { abierto: true, fila, motivo: "" });
    const confirmarBaja = () => { darDeBajaInscripcion(baja.fila.id, baja.motivo); baja.abierto = false; };
    const MOTIVOS_BAJA = ["Por salud", "No le viene bien el horario", "Se ha mudado", "Ya no le interesa", "Por trabajo", "No ha pagado"];
    // Bajas de este grupo (con su motivo), para consultarlas.
    const bajas = computed(() => store.inscripciones.filter((i) => i.grupo === props.id && i.estado === "baja").map((i) => {
      const f = familiaPorId.value.get(i.familia);
      return { ...i, nombre: nombreCompleto(personaPorId.value.get(i.persona)), numero: f?.numero };
    }).sort((a, b) => String(b.fecha_baja || "").localeCompare(String(a.fecha_baja || ""))));
    const verBajas = ref(false);

    // --- Del curso pasado: tienen un día para apuntarse antes que nadie (Vanesa, 13/12/2026) ---
    const pasados = computed(() => delCursoPasado(props.id));
    const verPasados = ref(true);
    const renovar = (fila) => { const r = renovarInscripcion(props.id, fila.id); if (!r.ok) avisar(r.motivo, "error"); };

    // --- Nota de un alumno («Nueva este año»…) ---
    const nota = reactive({ abierto: false, fila: null, texto: "" });
    const abrirNota = (fila) => Object.assign(nota, { abierto: true, fila, texto: fila.nota || "" });
    const guardarNota = () => { cambiarNotaInscripcion(nota.fila.id, nota.texto); nota.abierto = false; };

    // --- Cambiar los datos del grupo ---
    const editar = reactive({ abierto: false, modelo: {}, errores: {}, error: "" });
    const abrirEditar = () => Object.assign(editar, { abierto: true, modelo: { ...grupo.value, monitores: [...(grupo.value.monitores || [])], monitorNuevo: "" }, errores: {}, error: "" });
    const guardarEditar = () => {
      const { errores, datos } = revisarGrupo(editar.modelo, props.id);
      editar.errores = errores;
      if (Object.keys(errores).length) return;
      guardarGrupo(props.id, datos);
      editar.abierto = false;
    };
    const borrar = () => {
      const r = borrarGrupo(props.id);
      if (!r.ok) { editar.error = r.motivo; return; }
      const t = grupo.value.taller;
      editar.abierto = false;
      ir("taller/" + t);
    };

    // --- Cobrar el taller ---
    // Se cobra el precio del grupo; si alguien entra a mitad se puede cobrar menos (la parte proporcional).
    const cobro = reactive({ abierto: false, fila: null, yaTieneCarnet: false, sellado: false, forma: "", carnet: true, importe: 0, fecha: "", proporcional: false, entra: "" });
    // Si entra con el cuatrimestre empezado: la parte del mes en que entra (regla de tres) y los meses que faltan.
    const calculo = computed(() => (cobro.proporcional && grupo.value ? importeProporcional(grupo.value.precio, cobro.entra) : null));
    const usarProporcional = () => { if (calculo.value) cobro.importe = calculo.value.importe; };
    const alternarProporcional = () => {
      cobro.proporcional = !cobro.proporcional;
      if (cobro.proporcional) { cobro.entra = cobro.entra || hoyMadrid(); usarProporcional(); } else cobro.importe = grupo.value.precio;
    };
    const hoy = hoyMadrid();
    const importeCobroBien = computed(() => Number.isFinite(cobro.importe) && cobro.importe > 0 && cobro.importe <= 1000 && Math.round(cobro.importe * 100) === cobro.importe * 100);
    const fechaCobroBien = computed(() => fechaCobroValida(cobro.fecha));
    // El carnet de taller se sella cada cuatrimestre: solo se hace si aún no tiene uno de este taller.
    const abrirCobro = (fila) => Object.assign(cobro, { abierto: true, fila, yaTieneCarnet: tieneCarnetDeTaller(fila.id), carnet: !tieneCarnetDeTaller(fila.id), sellado: false, forma: "", importe: grupo.value.precio, fecha: hoyMadrid(), proporcional: false, entra: "" });
    // En efectivo se paga en la asociación y se sella en el momento; por transferencia o Bizum, cuando pasen.
    const elegirForma = (forma) => { cobro.forma = forma; cobro.sellado = forma === "efectivo"; };
    const guardarCobro = () => {
      if (!cobro.forma || !importeCobroBien.value || !fechaCobroBien.value) return;
      if (cobro.yaTieneCarnet && !cobro.carnet && cobro.sellado) marcarSellado(cobro.fila.id, true);
      const distinto = cobro.importe !== grupo.value.precio;
      const proporcional = calculo.value && calculo.value.importe === cobro.importe && distinto
        ? ` Entra el ${fechaCorta(cobro.entra)}: ${calculo.value.lineas.join("; ")}.` : "";
      cobrarTaller(cobro.fila.id, { forma: cobro.forma, carnet: cobro.carnet, importe: cobro.importe, fecha: cobro.fecha,
        nota: distinto ? `Precio del grupo: ${euros(grupo.value.precio)}. Se cobró ${euros(cobro.importe)}.${proporcional}` : "" });
      cobro.abierto = false;
    };

    // --- Apuntar a alguien (solo familias socias) ---
    const alta = reactive({ abierto: false, texto: "", familia: null, persona: "", error: "", dentro: false });
    const abrirAlta = () => Object.assign(alta, { abierto: true, texto: "", familia: null, persona: "", error: "", dentro: false });
    // Un nº de socio se busca desde la primera cifra («7») y solo sale ese socio; un nombre, desde 2 letras.
    const numeroBuscado = computed(() => (/^\d{1,4}$/.test(alta.texto.trim()) ? alta.texto.trim() : ""));
    const buscando = computed(() => alta.texto.trim().length >= 2 || !!numeroBuscado.value);
    const resultados = computed(() => (!buscando.value ? [] : buscar(familiasVivas.value, alta.texto).slice(0, 6)));
    const elegirFamilia = (f) => { alta.familia = f; alta.error = ""; const ps = personasDe.value.get(f.id) || []; const buscada = personaBuscada(f, alta.texto); alta.persona = buscada ? buscada.id : ps.length === 1 ? ps[0].id : ""; };
    const permiso = computed(() => (alta.familia ? puedeApuntarse(alta.familia) : { ok: true }));
    const personasFamilia = computed(() => (alta.familia ? personasDe.value.get(alta.familia.id) || [] : []));
    const apuntar = () => {
      const r = inscribir(props.id, alta.persona, { aunqueEsteCompleto: alta.dentro });
      if (r.ok) alta.abierto = false; else alta.error = r.motivo;
    };
    const irAFicha = () => { const id = alta.familia.id; alta.abierto = false; ir("familia/" + id); };
    const nuevaFamilia = () => avisar("Dar de alta una familia nueva llega en la fase 1. En esta demo todavía no está.", "info");
    // --- Lista de asistencia (PDF): completa o para el monitor ---
    const verAsistencia = ref(false);
    const asistencia = () => { verAsistencia.value = true; };
    const imprimirAsistencia = (version) => {
      const g = grupo.value, t = taller.value;
      const datos = {
        titulo: `${t.nombre} · Grupo ${g.numero}`,
        lineas: [`${g.dias}, de ${horario(g)}${g.sala ? " · " + g.sala : ""}`, [monitor.value && (varios.value ? "Monitores: " : "Monitor: ") + monitor.value, g.periodo].filter(Boolean).join(" · ")],
        alumnos: dentro.value.map((a) => ({ nombre: a.nombre, numero: a.numero, telefono: telefonoBonito(a.telefono || ""),
          gratis: gratis.value, sellado: !!a.carnet_sellado,
          pago: a.pago ? { importe: euros(a.pago.importe), forma: FORMAS[a.pago.forma] || "", fecha: fechaCorta(a.pago.fecha) } : null })),
        impreso: fechaCorta(hoyMadrid()),
      };
      const nombre = nombreExportacion(version === "monitor" ? "Asistencia-monitor" : "Asistencia", `${t.nombre}-grupo-${g.numero}`, hoyMadrid(), "pdf");
      abrirPdf(pdfAsistencia(datos, version), nombre);
      anotar(version === "monitor" ? "Imprimió la lista de asistencia para el monitor" : "Imprimió la lista de asistencia completa", `${t.nombre}, grupo ${g.numero} (${dentro.value.length} personas)`);
      verAsistencia.value = false;
    };

    // Mensajes de WhatsApp
    const datosTaller = (a) => ({ nombre: a.pila, taller: taller.value?.nombre || "", grupo: nombreGrupo(grupo.value), horario: horario(grupo.value), precio: grupo.value.precio ? euros(grupo.value.precio) : "" });
    const mensajesAlumno = (a) => () => (a.pago || gratis.value ? [] : [mensaje("taller_pago", datosTaller(a))]);
    const mensajesEspera = (a) => () => [mensaje("plaza_taller", datosTaller(a))];
    const desdeHorario = computed(() => ruta.value.desde === "horario");
    return { gratis, puede, pasados, verPasados, renovar, sinSellar, bajarA, verSinPagar, correccion, abrirCorreccion, guardarCorreccion, elegirForma, marcarSellado, numeroBuscado, buscando, desdeHorario, mensajesAlumno, mensajesEspera, encolarCarnetTaller, monitor, varios, verPago, pagados, alumnos, baja, pedirBaja, confirmarBaja, MOTIVOS_BAJA, bajas, verBajas, nota, abrirNota, guardarNota, editar, abrirEditar, guardarEditar, borrar, verAsistencia, imprimirAsistencia, pasarAlGrupo,
      calculo, usarProporcional, alternarProporcional, hoy, importeCobroBien, fechaCobroBien, store, ANIO, grupo, taller, o, dentro, espera, pct, cobro, abrirCobro, guardarCobro, alta, abrirAlta, resultados, elegirFamilia, permiso, personasFamilia,
      apuntar, irAFicha, nuevaFamilia, asistencia, nombreGrupo, horario, nombreCompleto, titular, alDia, ir, euros, plural, telefonoBonito, fechaCorta, FORMAS, ROLES, personaBuscada };
  },
  template: `<section class="pantalla" v-if="grupo">
    <button v-if="desdeHorario" class="boton boton-texto volver" @click="ir('talleres')"><Icono nombre="atras" /> Horario de la semana</button>
    <button v-else class="boton boton-texto volver" @click="ir('taller/' + taller.id)"><Icono nombre="atras" /> {{ taller.nombre }}</button>
    <header class="cabecera-pantalla">
      <div>
        <h1>{{ taller.nombre }} · Grupo {{ grupo.numero }}</h1>
        <p class="subtitulo">{{ grupo.dias }}, de {{ horario(grupo) }} · {{ grupo.sala }}</p>
        <p class="subtitulo">{{ gratis ? 'Gratis con el carnet de socio' : euros(grupo.precio) + ' por cuatrimestre' }}<template v-if="grupo.periodo"> · {{ grupo.periodo }}</template></p>
        <p class="subtitulo">{{ monitor ? (varios ? 'Monitores: ' : 'Monitor: ') + monitor : 'Sin monitor' }}</p>
        <p v-if="grupo.nota" class="nota">{{ grupo.nota }}</p>
      </div>
      <div class="acciones-lista">
        <button v-if="puede('talleres')" class="boton boton-secundario" @click="abrirEditar"><Icono nombre="editar" :tam="18" /> Cambiar el grupo</button>
      </div>
    </header>

    <div class="ocupacion-grande tarjeta">
      <span v-if="o.sinLimite" class="ocupacion-texto"><b>{{ o.dentro }}</b> {{ o.dentro === 1 ? 'persona apuntada' : 'personas apuntadas' }}</span>
      <span v-else class="ocupacion-texto"><b>{{ o.dentro }}</b> de {{ o.aforo }} plazas ocupadas</span>
      <span v-if="!o.sinLimite" class="barra-progreso" :class="{ llena: o.lleno }"><i :style="{ width: pct }"></i></span>
      <span class="chips">
        <span v-if="o.sinLimite" class="estado estado-ok">Sin límite de plazas</span>
        <span v-else class="estado" :class="o.libres ? 'estado-ok' : 'estado-neutro'">{{ o.libres ? plural(o.libres, 'plaza libre', 'plazas libres') : 'Grupo completo' }}</span>
        <button v-if="o.espera" type="button" class="estado estado-neutro estado-boton" title="Bajar a la lista de espera" @click="bajarA('lista-espera')">{{ o.espera }} en lista de espera <Icono nombre="abajo" :tam="14" /></button>
        <button v-if="o.sinPagar" type="button" class="estado estado-impago estado-boton" title="Ver quién no ha pagado" @click="verSinPagar"><Icono nombre="alerta" :tam="18" /> {{ o.sinPagar }} sin pagar <Icono nombre="abajo" :tam="14" /></button>
      </span>
    </div>

    <div class="acciones-ficha">
      <button class="boton boton-principal boton-enorme" @click="abrirAlta"><Icono nombre="mas" :tam="18" /> Apuntar a alguien</button>
      <button class="boton boton-azul" @click="asistencia"><Icono nombre="imprimir" /> Lista de asistencia</button>
    </div>

    <CobrosTaller v-if="puede('cuentas') && !gratis" :key="id" :grupos="[id]" />

    <section v-if="pasados.length" class="tarjeta tarjeta-pasados">
      <div class="tarjeta-cab">
        <h2>Del curso pasado <small>({{ pasados.length }} sin apuntar)</small></h2>
        <button type="button" class="boton boton-texto" :aria-expanded="verPasados" @click="verPasados = !verPasados">{{ verPasados ? 'Ocultar' : 'Ver la lista' }}</button>
      </div>
      <template v-if="verPasados">
        <p class="nota">Estaban en este grupo el cuatrimestre anterior. El día de la renovación pueden apuntarse antes que nadie: pulsa «Apuntar» a quien venga. No se les guarda la plaza: los que no vengan se apuntan después como cualquiera, por orden de llegada.</p>
        <ol class="alumnos">
          <li v-for="a in pasados" :key="a.id" class="alumno">
            <span class="alumno-orden" aria-hidden="true"><Icono nombre="persona" :tam="14" /></span>
            <span class="alumno-datos">
              <button type="button" class="alumno-nombre" :title="'Ver la ficha de la familia de ' + a.nombre" @click="ir('familia/' + a.familia)">{{ a.nombre }}</button>
              <span>Socio nº {{ a.numero }}<template v-if="a.telefono"> · {{ telefonoBonito(a.telefono) }}</template><template v-if="!a.alDia"> · <b class="texto-aviso">sin la cuota de {{ ANIO }}</b></template></span>
            </span>
            <span class="alumno-pago">
              <button class="boton boton-secundario boton-cobrar" @click="renovar(a)"><Icono nombre="mas" :tam="18" /> Apuntar</button>
            </span>
          </li>
        </ol>
      </template>
    </section>

    <section class="tarjeta" id="alumnos-grupo">
      <div class="tarjeta-cab">
        <h2>Alumnos <small>({{ dentro.length }})</small></h2>
        <div v-if="dentro.length && !gratis" class="segmentos" role="group" aria-label="Ver alumnos">
          <button type="button" :class="{ elegido: verPago === 'todos' }" :aria-pressed="verPago === 'todos'" @click="verPago = 'todos'">Todos</button>
          <button type="button" :class="{ elegido: verPago === 'pagado' }" :aria-pressed="verPago === 'pagado'" @click="verPago = 'pagado'">Pagado ({{ pagados }})</button>
          <button type="button" :class="{ elegido: verPago === 'sin_pagar' }" :aria-pressed="verPago === 'sin_pagar'" @click="verPago = 'sin_pagar'">Sin pagar ({{ dentro.length - pagados }})</button>
          <button type="button" :class="{ elegido: verPago === 'sin_sellar' }" :aria-pressed="verPago === 'sin_sellar'" @click="verPago = 'sin_sellar'">Sin sellar ({{ sinSellar }})</button>
        </div>
      </div>
      <p v-if="!dentro.length" class="nota">Todavía no hay nadie apuntado.</p>
      <p v-else-if="!alumnos.length" class="nota">{{ verPago === 'pagado' ? 'Nadie ha pagado todavía.' : verPago === 'sin_sellar' ? 'Todos los que han pagado tienen el carnet sellado.' : 'Todos han pagado.' }}</p>
      <ol class="alumnos">
        <li v-for="(a, n) in alumnos" :key="a.id" class="alumno" :class="{ impago: !a.pago && !gratis }">
          <span class="alumno-orden">{{ n + 1 }}</span>
          <span class="alumno-datos">
            <button type="button" class="alumno-nombre" :title="'Ver la ficha de la familia de ' + a.nombre" @click="ir('familia/' + a.familia)">{{ a.nombre }}</button>
            <span>Socio nº {{ a.numero }}<template v-if="a.telefono"> · {{ telefonoBonito(a.telefono) }}</template></span>
            <span v-if="a.estado === 'preinscrito'" class="texto-aviso" title="Importado del Excel con «NO HA VENIDO A APUNTARSE». Si no viene, dale de baja.">Del curso pasado: no vino a apuntarse (dale de baja si no viene)</span>
            <button v-if="a.sinCuota" type="button" class="enlace-impago" @click="ir('familia/' + a.familia)"><Icono nombre="alerta" :tam="14" /> Le falta la cuota de socio de {{ ANIO }}</button>
            <button type="button" class="alumno-nota boton-nota" :title="a.nota ? 'Cambiar la nota' : 'Añadir una nota'" @click="abrirNota(a)">
              <template v-if="a.nota">«{{ a.nota }}» <Icono nombre="editar" :tam="14" /></template>
              <template v-else><Icono nombre="editar" :tam="14" /> Añadir nota</template>
            </button>
          </span>
          <span class="alumno-pago">
            <button v-if="a.pago" type="button" class="estado estado-ok estado-boton" :title="puede('anular') ? 'Corregir el pago (día, forma o cantidad)' : 'Pagado'" @click="puede('anular') && abrirCorreccion(a)"><Icono nombre="check" :tam="18" /> {{ euros(a.pago.importe) }} · {{ FORMAS[a.pago.forma] }} · {{ fechaCorta(a.pago.fecha) }} <Icono nombre="editar" :tam="14" /></button>
            <button v-if="a.pago" type="button" class="boton-sellado" :class="{ sellado: a.carnet_sellado }" :aria-pressed="!!a.carnet_sellado"
              :title="a.carnet_sellado ? 'Quitar la marca de sellado' : 'Marcar que ya se le ha sellado el carnet'" @click="marcarSellado(a.id, !a.carnet_sellado)">
              <Icono :nombre="a.carnet_sellado ? 'check' : 'carnet'" :tam="16" /> {{ a.carnet_sellado ? 'Sellado' : 'Sin sellar' }}
            </button>
            <button v-if="a.pago" class="boton-icono boton-carnet" type="button" :aria-label="'Imprimir otra vez el carnet de ' + a.nombre" title="Imprimir el carnet otra vez" @click="encolarCarnetTaller(a.id)"><Icono nombre="carnet" :tam="18" /></button>
            <span v-else-if="gratis" class="estado estado-ok"><Icono nombre="check" :tam="18" /> Gratis</span>
            <template v-else>
              <span class="estado estado-impago"><Icono nombre="alerta" :tam="18" /> Sin pagar</span>
              <button class="boton boton-secundario boton-cobrar" @click="abrirCobro(a)"><Icono nombre="euro" :tam="20" /> Cobrar</button>
            </template>
            <BotonWhatsApp :telefono="a.telefono" :quien="a.nombre" :mensajes="mensajesAlumno(a)" />
            <button class="boton-icono boton-baja" type="button" :aria-label="'Dar de baja a ' + a.nombre" title="Dar de baja" @click="pedirBaja(a)"><Icono nombre="cerrar" :tam="18" /></button>
          </span>
        </li>
      </ol>
    </section>

    <section class="tarjeta" id="lista-espera">
      <h2>Lista de espera <small>({{ espera.length }})</small></h2>
      <p v-if="!espera.length" class="nota">No hay nadie esperando. <b>Se rellena sola</b>: cuando el grupo está completo, quien se apunta con «Apuntar a alguien» entra en la lista de espera, por orden de llegada.</p>
      <p v-else-if="o.libres || o.sinLimite" class="aviso-fijo aviso-plaza"><Icono nombre="info" /> <span>{{ o.sinLimite ? 'Este grupo no tiene límite de plazas' : o.libres === 1 ? 'Hay 1 plaza libre' : 'Hay ' + o.libres + ' plazas libres' }}: llama a la primera de la lista y, si quiere, pulsa «Pasar al grupo».</span></p>
      <p v-else class="nota">Por orden de llegada. Vale para todo el curso (de octubre a mayo, los dos cuatrimestres). Cuando quede una plaza libre (al dar de baja a alguien o al subir las plazas), se llama a la primera.</p>
      <ol class="alumnos">
        <li v-for="(a, n) in espera" :key="a.id" class="alumno">
          <span class="alumno-orden">{{ n + 1 }}</span>
          <span class="alumno-datos"><button type="button" class="alumno-nombre" :title="'Ver la ficha de la familia de ' + a.nombre" @click="ir('familia/' + a.familia)">{{ a.nombre }}</button><span>Socio nº {{ a.numero }}<template v-if="a.telefono"> · {{ telefonoBonito(a.telefono) }}</template> · desde el {{ fechaCorta(a.fecha) }}</span>
            <button type="button" class="alumno-nota boton-nota" @click="abrirNota(a)"><template v-if="a.nota">«{{ a.nota }}» </template><Icono nombre="editar" :tam="14" /><template v-if="!a.nota"> Añadir nota</template></button>
          </span>
          <span class="alumno-pago">
            <BotonWhatsApp :telefono="a.telefono" :quien="a.nombre" :mensajes="mensajesEspera(a)" />
            <button class="boton boton-cobrar" :class="!o.lleno ? 'boton-principal' : 'boton-secundario'" :disabled="o.lleno" :title="o.lleno ? 'El grupo está completo' : ''" @click="pasarAlGrupo(a.id)"><Icono nombre="check" :tam="18" /> Pasar al grupo</button>
            <button class="boton-icono boton-baja" type="button" :aria-label="'Quitar de la lista de espera a ' + a.nombre" title="Quitar de la espera" @click="pedirBaja(a)"><Icono nombre="cerrar" :tam="18" /></button>
          </span>
        </li>
      </ol>
    </section>

    <section v-if="bajas.length" class="tarjeta">
      <button type="button" class="boton boton-texto" :aria-expanded="verBajas" @click="verBajas = !verBajas"><Icono :nombre="verBajas ? 'cerrar' : 'info'" :tam="18" /> {{ verBajas ? 'Ocultar las bajas' : 'Ver las bajas (' + bajas.length + ')' }}</button>
      <ul v-if="verBajas" class="lista-bajas">
        <li v-for="b in bajas" :key="b.id"><b>{{ b.nombre }}</b> <span>Socio nº {{ b.numero }}<template v-if="b.fecha_baja"> · baja el {{ fechaCorta(b.fecha_baja) }}</template></span> <span class="nota">{{ b.motivo_baja || 'Sin motivo' }}</span></li>
      </ul>
    </section>

    <Dialogo :abierto="nota.abierto" titulo="Nota del alumno" @cerrar="nota.abierto = false">
      <template v-if="nota.fila">
        <p class="dialogo-quien"><b>{{ nota.fila.nombre }}</b> · {{ taller.nombre }}, grupo {{ grupo.numero }}</p>
        <label class="campo"><span>Nota (se ve en la lista del grupo)</span><textarea v-model="nota.texto" rows="3" maxlength="2000" autofocus placeholder="Por ejemplo: Nueva este año"></textarea></label>
        <p class="nota">Para quitar la nota, deja el cuadro vacío y pulsa «Guardar».</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="nota.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarNota"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="baja.abierto" :titulo="baja.fila && baja.fila.estado === 'lista_espera' ? 'Quitar de la lista de espera' : 'Dar de baja del grupo'" @cerrar="baja.abierto = false">
      <template v-if="baja.fila">
        <p class="dialogo-quien"><b>{{ baja.fila.nombre }}</b> · {{ taller.nombre }}, grupo {{ grupo.numero }}</p>
        <p v-if="baja.fila.estado === 'lista_espera'">Deja de estar en la lista de espera de este grupo.</p>
        <template v-else>
          <p>Deja de estar en el grupo y su plaza queda libre<template v-if="espera.length"> para la primera de la lista de espera ({{ espera[0].nombre }})</template>.</p>
          <p v-if="baja.fila.pago" class="nota">Su pago ({{ euros(baja.fila.pago.importe) }}) no se borra: sigue en el histórico.</p>
        </template>
        <label class="campo">
          <span>Motivo (opcional)</span>
          <input v-model="baja.motivo" maxlength="300" autocomplete="off" placeholder="Escríbelo o pulsa uno de abajo" />
        </label>
        <div class="chips-elegir">
          <button v-for="m in MOTIVOS_BAJA" :key="m" type="button" class="chip-elegir" :class="{ elegido: baja.motivo === m }" :aria-pressed="baja.motivo === m" @click="baja.motivo = m">{{ m }}</button>
        </div>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="baja.abierto = false">Cancelar</button>
        <button class="boton boton-peligro" @click="confirmarBaja"><Icono nombre="check" /> {{ baja.fila && baja.fila.estado === 'lista_espera' ? 'Quitar de la espera' : 'Dar de baja' }}</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="editar.abierto" titulo="Cambiar el grupo" @cerrar="editar.abierto = false">
      <CamposGrupo :modelo="editar.modelo" :errores="editar.errores" />
      <p v-if="editar.modelo.aforo > 0 && editar.modelo.aforo < o.dentro" class="texto-aviso">Hay {{ o.dentro }} personas apuntadas: con {{ editar.modelo.aforo }} plazas el grupo quedará por encima del límite (no se da de baja a nadie).</p>
      <div class="zona-borrar">
        <button class="boton boton-texto texto-error" @click="borrar"><Icono nombre="papelera" :tam="18" /> Borrar este grupo</button>
        <p v-if="editar.error" class="texto-error">{{ editar.error }}</p>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="editar.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarEditar"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="verAsistencia" titulo="Lista de asistencia" @cerrar="verAsistencia = false">
      <p class="nota">Sale un PDF para imprimir con {{ dentro.length === 1 ? '1 persona' : dentro.length + ' personas' }}, en letra grande.</p>
      <div class="opciones-lista">
        <button type="button" class="opcion opcion-fila opcion-doble" @click="imprimirAsistencia('completa')">
          <Icono nombre="imprimir" /><b>Completa</b><small>Nombre, nº de socio, teléfono y pago (cuánto, cómo y cuándo). Para la asociación.</small>
        </button>
        <button type="button" class="opcion opcion-fila opcion-doble" @click="imprimirAsistencia('monitor')">
          <Icono nombre="persona" /><b>Para el monitor</b><small>El nombre, si ha pagado y si tiene el carnet sellado. Sin importes ni teléfonos.</small>
        </button>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="verAsistencia = false">Cancelar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="cobro.abierto" titulo="Cobrar el taller" @cerrar="cobro.abierto = false">
      <template v-if="cobro.fila">
        <p class="dialogo-quien"><b>{{ cobro.fila.nombre }}</b> · {{ taller.nombre }}, grupo {{ grupo.numero }}</p>
        <fieldset class="elige">
          <legend>¿Cómo ha pagado?</legend>
          <div class="opciones-grandes">
            <button type="button" class="opcion" :class="{ elegida: cobro.forma === 'transferencia' }" :aria-pressed="cobro.forma === 'transferencia'" @click="elegirForma('transferencia')"><Icono nombre="transferencia" :tam="18" /><b>Transferencia</b></button>
            <button type="button" class="opcion" :class="{ elegida: cobro.forma === 'bizum' }" :aria-pressed="cobro.forma === 'bizum'" @click="elegirForma('bizum')"><Icono nombre="bizum" :tam="18" /><b>Bizum</b></button>
            <button type="button" class="opcion" :class="{ elegida: cobro.forma === 'efectivo' }" :aria-pressed="cobro.forma === 'efectivo'" @click="elegirForma('efectivo')"><Icono nombre="efectivo" :tam="18" /><b>Efectivo</b></button>
          </div>
        </fieldset>
        <div class="campos-fila">
          <label class="campo">
            <span>¿Cuánto paga? (€)</span>
            <input v-model.number="cobro.importe" type="number" min="1" max="1000" step="0.5" inputmode="decimal" :aria-invalid="!importeCobroBien" />
          </label>
          <label class="campo">
            <span>Fecha del cobro</span>
            <input v-model="cobro.fecha" type="date" min="2000-01-01" :max="hoy" :aria-invalid="!fechaCobroBien" />
          </label>
        </div>
        <small v-if="!importeCobroBien" class="texto-error">Escribe una cantidad mayor que 0.</small>
        <small v-else-if="!fechaCobroBien" class="texto-error">Pon una fecha de hoy o anterior.</small>
        <small v-else-if="cobro.importe !== grupo.precio && !cobro.proporcional" class="nota">El precio del grupo es {{ euros(grupo.precio) }}. Se guarda lo que ha pagado.</small>
        <button type="button" class="boton boton-texto" :aria-pressed="cobro.proporcional" @click="alternarProporcional"><Icono :nombre="cobro.proporcional ? 'cerrar' : 'info'" :tam="18" /> {{ cobro.proporcional ? 'Cobrar el precio entero' : 'Entra con el cuatrimestre empezado: calcular' }}</button>
        <div v-if="cobro.proporcional" class="calculo-proporcional">
          <label class="campo campo-corto">
            <span>¿Qué día empieza a venir?</span>
            <input v-model="cobro.entra" type="date" @change="usarProporcional" />
          </label>
          <template v-if="calculo">
            <ul class="lineas-calculo"><li v-for="l in calculo.lineas" :key="l">{{ l }}</li></ul>
            <p class="nota">Cuota mensual: precio del cuatrimestre ({{ euros(grupo.precio) }}) ÷ 4. Del primer mes paga solo los días que le quedan, contando el día en que empieza.</p>
            <p v-if="cobro.importe !== calculo.importe" class="texto-aviso">Has cambiado la cantidad a mano. <button type="button" class="boton-enlace" @click="usarProporcional">Volver a {{ euros(calculo.importe) }}</button></p>
          </template>
        </div>
        <p v-if="cobro.yaTieneCarnet" class="nota"><Icono nombre="carnet" :tam="16" /> Ya tiene carnet de este taller: <b>sella el cuatrimestre</b> en el dorso.</p>
        <label v-if="cobro.yaTieneCarnet && !cobro.carnet" class="casilla"><input type="checkbox" v-model="cobro.sellado" /><span>Ya le he sellado el carnet (si paga por transferencia o Bizum, márcalo cuando pase)</span></label>
        <label class="casilla"><input type="checkbox" v-model="cobro.carnet" /><span>{{ cobro.yaTieneCarnet ? 'Hacerle un carnet nuevo (lo ha perdido o se ha llenado)' : 'Hacerle el carnet de actividad (es la primera vez en este taller)' }}</span></label>
        <p class="total">Total: <b>{{ euros(importeCobroBien ? cobro.importe : 0) }}</b></p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="cobro.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="!cobro.forma || !importeCobroBien || !fechaCobroBien" @click="guardarCobro"><Icono nombre="check" /> {{ cobro.forma ? 'Guardar pago' : 'Elige cómo ha pagado' }}</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="correccion.abierto" titulo="Corregir el pago" @cerrar="correccion.abierto = false">
      <template v-if="correccion.fila">
        <p class="dialogo-quien"><b>{{ correccion.fila.nombre }}</b> · {{ taller.nombre }}, grupo {{ grupo.numero }}</p>
        <p class="nota">Ahora: {{ euros(correccion.fila.pago.importe) }} · {{ FORMAS[correccion.fila.pago.forma] }} · {{ fechaCorta(correccion.fila.pago.fecha) }}. Cambia lo que esté mal. El pago anterior <b>no se borra</b>: queda anulado en el histórico y se guarda el bueno.</p>
        <fieldset class="elige">
          <legend>¿Cómo pagó?</legend>
          <div class="opciones-grandes">
            <button v-for="(n, k) in { transferencia: 'Transferencia', bizum: 'Bizum', efectivo: 'Efectivo' }" :key="k" type="button" class="opcion" :class="{ elegida: correccion.forma === k }" :aria-pressed="correccion.forma === k" @click="correccion.forma = k"><Icono :nombre="k" :tam="18" /><b>{{ n }}</b></button>
          </div>
        </fieldset>
        <div class="campos-fila">
          <label class="campo"><span>¿Cuánto pagó? (€)</span><input v-model.number="correccion.importe" type="number" min="1" max="1000" step="0.5" inputmode="decimal" /></label>
          <label class="campo"><span>Día del pago</span><input v-model="correccion.fecha" type="date" min="2000-01-01" :max="hoy" /></label>
        </div>
        <label class="campo"><span>Por qué se corrige (opcional)</span><input v-model="correccion.motivo" maxlength="200" autocomplete="off" placeholder="Por ejemplo: se puso mal el día" /></label>
        <p v-if="correccion.error" class="texto-error">{{ correccion.error }}</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="correccion.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarCorreccion"><Icono nombre="check" /> Guardar la corrección</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="alta.abierto" titulo="Apuntar a alguien" @cerrar="alta.abierto = false">
      <p class="nota">Solo pueden apuntarse <b>socios</b>. Busca por el nº de socio o por el nombre de cualquier persona de la familia.</p>
      <template v-if="!alta.familia">
        <label class="buscador buscador-peque">
          <Icono nombre="buscar" />
          <input v-model="alta.texto" type="search" placeholder="Nº de socio, nombre o apellido" aria-label="Buscar familia" autocomplete="off" />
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
        <button class="boton boton-texto" @click="nuevaFamilia"><Icono nombre="mas" :tam="20" /> No está: dar de alta una familia nueva</button>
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
        <fieldset v-else class="elige">
          <legend>¿Quién se apunta?</legend>
          <div class="opciones-lista">
            <button v-for="p in personasFamilia" :key="p.id" type="button" class="opcion opcion-fila" :class="{ elegida: alta.persona === p.id }" :aria-pressed="alta.persona === p.id" @click="alta.persona = p.id">
              <Icono nombre="persona" /><b>{{ nombreCompleto(p) }}</b><small>{{ ROLES[p.rol] }}</small>
            </button>
          </div>
        </fieldset>
        <p v-if="alta.error" class="texto-error">{{ alta.error }}</p>
        <template v-if="permiso.ok && (o.lleno || (o.espera && !o.sinLimite))">
          <p class="texto-aviso">El grupo está completo ({{ o.dentro }} de {{ o.aforo }}).</p>
          <div class="opciones-grandes" role="group" aria-label="Dónde apuntarla">
            <button type="button" class="opcion" :class="{ elegida: !alta.dentro }" :aria-pressed="!alta.dentro" @click="alta.dentro = false"><b>Lista de espera</b><small>entra cuando quede plaza</small></button>
            <button type="button" class="opcion" :class="{ elegida: alta.dentro }" :aria-pressed="alta.dentro" @click="alta.dentro = true"><b>Apuntarla igualmente</b><small>{{ o.lleno ? 'una plaza de más' : 'antes que quienes esperan' }}</small></button>
          </div>
        </template>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="alta.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="!alta.familia || !permiso.ok || !alta.persona" @click="apuntar"><Icono nombre="check" /> Apuntar</button>
      </template>
    </Dialogo>
  </section>
  <section v-else class="pantalla vacio"><p><b>No encuentro ese grupo.</b></p><button class="boton boton-secundario" @click="ir('talleres')">Volver a Talleres</button></section>`,
};
