// Inicio: un resumen de todo de un vistazo (como el portal de prácticas) en vez de repetir el menú.
// - Cifras que se pueden pulsar: socios, cuotas sin pagar, talleres, próxima visita, carnets y notas.
// - «Requiere atención»: lo que hay que hacer (recordatorios, carnets, plazas libres con gente esperando,
//   visitas próximas sin avisar o sin pagar, monitores sin pagar el mes pasado, cosas por revisar).
// - Próximas visitas, ocupación de los talleres, cómo van las cuotas y las notas del equipo.
import { computed, ref } from "vue";
import { store, ANIO, familiasVivas, pendientes, primerAnioActivo, formaDe, talleresVivos, gruposDe, ocupacion, ocupacionTaller, tallerPorId,
  visitasVivas, palabrasDe, resumenVisita, monitoresVivos, gruposDeMonitor, pagosDeMonitor, nombreMes, revisionesPendientes, notasPendientes, notasParaHoy,
  cambiarNota, nombreGrupo, solicitudesNuevas } from "../store.js";
import { puede } from "../api.js";
import { filtrosVacios } from "../filtros.js";
import { NotasEquipo } from "../notas.js";
import { ir } from "../router.js";
import { num, horaMadrid, fechaLarga, hoyMadrid, fechaDeTexto, plural, fechaCorta } from "../util.js";
import { Icono } from "../ui.js";

const diasHasta = (iso) => Math.round((new Date(iso + "T12:00:00Z") - new Date(hoyMadrid() + "T12:00:00Z")) / 86400000);
const relativo = (iso) => { const d = diasHasta(iso); return d === 0 ? "hoy" : d === 1 ? "mañana" : d < 7 ? `en ${d} días` : `el ${fechaCorta(iso)}`; };

export default {
  components: { Icono, NotasEquipo },
  setup() {
    const saludo = computed(() => { const h = horaMadrid(); return h < 14 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches"; });
    const hoy = fechaLarga();
    const hoyIso = hoyMadrid();

    // --- Socios y cuotas ---
    const cuotas = computed(() => {
      const desde = primerAnioActivo.value;
      let activos = 0, pagadoAnio = 0, sinPagar = 0, barrio = 0, fuera = 0, transferencia = 0, bizum = 0, efectivo = 0, sinDato = 0;
      // Activo = ha pagado este año. «Sin pagar» = pagaron el año pasado y aún no este (les toca renovar).
      for (const f of familiasVivas.value) {
        if (f.baja) continue;
        const h = f.pagado_hasta || 0;
        if (h === ANIO - 1) sinPagar++;
        if (h < desde) continue;
        activos++; pagadoAnio++;
        if (f.en_barrio) barrio++; else fuera++;
        const forma = formaDe(f);
        if (forma === "transferencia") transferencia++; else if (forma === "bizum") bizum++; else if (forma === "efectivo") efectivo++; else sinDato++;
      }
      return { activos, pagadoAnio, sinPagar, barrio, fuera, transferencia, bizum, efectivo, sinDato };
    });
    // Pulsar una cifra abre la lista de Socios con el filtro ya puesto.
    const verLista = (cambios) => { Object.assign(store.filtros, filtrosVacios(ANIO), cambios); ir("socios"); };
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

    // --- Talleres ---
    const talleres = computed(() => talleresVivos.value.map((t) => ({ ...t, o: ocupacionTaller(t) })).filter((t) => t.o.grupos));
    const totalTalleres = computed(() => talleres.value.reduce((r, t) => ({ dentro: r.dentro + t.o.dentro, aforo: r.aforo + t.o.aforo, sinPagar: r.sinPagar + t.o.sinPagar, espera: r.espera + t.o.espera }), { dentro: 0, aforo: 0, sinPagar: 0, espera: 0 }));

    // --- Visitas ---
    const proximas = computed(() => visitasVivas.value.filter((v) => v.fecha >= hoyIso && puede(palabrasDe(v).permiso)).sort((a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || ""))).map((v) => ({ ...v, r: resumenVisita(v) })));

    // --- Monitores: quién da clase y no tiene apuntado el pago del mes pasado ---
    const mesPasado = (() => { const [a, m] = hoyIso.split("-").map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`; })();
    const enCurso = Number(mesPasado.slice(5)) >= 10 || Number(mesPasado.slice(5)) <= 5; // de octubre a mayo hay clase
    const monitoresSinPagar = computed(() => (!enCurso ? [] : monitoresVivos.value.filter((m) => gruposDeMonitor(m.id).length && !pagosDeMonitor(m.id).some((p) => !p.anulado && p.mes === mesPasado))));

    // --- Requiere atención ---
    const atencion = computed(() => {
      const l = [];
      for (const n of notasParaHoy.value) l.push({ id: "n" + n.id, tono: "nota", icono: "alerta", titulo: n.texto, detalle: n.recordar < hoyIso ? `Recordatorio del ${fechaCorta(n.recordar)}` : "Recordatorio para hoy", nota: n });
      if (puede("socios") && solicitudesNuevas.value.length) l.push({ id: "solicitudes", tono: "info", icono: "socios", titulo: plural(solicitudesNuevas.value.length, "solicitud nueva de la web", "solicitudes nuevas de la web"), detalle: "Quieren hacerse socios: llámales", ir: () => ir("solicitudes") });
      if (pendientes.value.length) l.push({ id: "carnets", tono: "info", icono: "imprimir", titulo: plural(pendientes.value.length, "carnet por imprimir", "carnets por imprimir"), detalle: "Imprímelos en la hoja de pegatinas", ir: () => ir("etiquetas") });
      for (const v of proximas.value.filter((x) => diasHasta(x.fecha) <= 14)) {
        const sinAvisar = v.r.reservas - v.r.avisadas;
        const partes = [sinAvisar && plural(sinAvisar, "reserva sin avisar", "reservas sin avisar"), v.r.no_pagado && `${v.r.no_pagado} sin pagar`, v.r.espera && v.r.libres && `${plural(v.r.libres, "plaza libre", "plazas libres")} y ${v.r.espera} en espera`].filter(Boolean);
        if (partes.length) l.push({ id: "v" + v.id, tono: diasHasta(v.fecha) <= 3 ? "alerta" : "info", icono: "visitas", titulo: `${v.titulo} (${relativo(v.fecha)})`, detalle: partes.join(" · "), ir: () => ir("visita/" + v.id) });
      }
      for (const t of talleresVivos.value) for (const g of gruposDe.value.get(t.id) || []) {
        const o = ocupacion(g);
        if (o.libres && o.espera) l.push({ id: "g" + g.id, tono: "info", icono: "talleres", titulo: `${t.nombre} · Grupo ${g.numero}`, detalle: `${plural(o.libres, "plaza libre", "plazas libres")} y ${o.espera} en lista de espera: llama a la primera`, ir: () => ir("grupo/" + g.id) });
      }
      if (monitoresSinPagar.value.length) l.push({ id: "monitores", tono: "info", icono: "persona", titulo: `${plural(monitoresSinPagar.value.length, "monitor", "monitores")} sin pago de ${nombreMes(mesPasado)}`, detalle: monitoresSinPagar.value.slice(0, 3).map((m) => m.nombre).join(", ") + (monitoresSinPagar.value.length > 3 ? "…" : ""), ir: () => ir("monitores") });
      if (revisionesPendientes.value.length) l.push({ id: "revisiones", tono: "info", icono: "info", titulo: plural(revisionesPendientes.value.length, "cosa por revisar de la importación", "cosas por revisar de la importación"), detalle: "Datos dudosos del Access y de los Excel", ir: () => ir("revisiones") });
      return l;
    });
    const verTodas = ref(false);
    const atencionVista = computed(() => (verTodas.value ? atencion.value : atencion.value.slice(0, 7)));

    // --- Cifras de arriba ---
    const kpis = computed(() => {
      const v = proximas.value[0];
      return [
        { titulo: "Socios activos", valor: num(cuotas.value.activos), pie: `han pagado ${ANIO}`, icono: "socios", destacada: true, ir: () => verLista({ anioModo: "activos" }) },
        { titulo: `Sin pagar ${ANIO}`, valor: num(cuotas.value.sinPagar), pie: `pagaron ${ANIO - 1}, falta ${ANIO}`, icono: "euro", tono: cuotas.value.sinPagar ? "alerta" : "", ir: () => verLista({ anioModo: "pendientes" }) },
        { titulo: "En los talleres", valor: num(totalTalleres.value.dentro), pie: totalTalleres.value.sinPagar ? `${totalTalleres.value.sinPagar} sin pagar el taller` : "todos han pagado", icono: "talleres", ir: () => ir("talleres") },
        { titulo: "Próxima visita", valor: v ? `${Number(v.fecha.slice(8))} ${fechaDeTexto(v.fecha, { month: "short" }).replace(".", "")}` : "—", pie: v ? `${v.titulo} · ${v.r.personas} de ${v.plazas}` : "No hay ninguna", icono: "visitas", ir: () => ir(v ? "visita/" + v.id : "visitas") },
        { titulo: "Carnets por imprimir", valor: num(pendientes.value.length), pie: pendientes.value.length ? "en la cola de impresión" : "nada pendiente", icono: "imprimir", tono: pendientes.value.length ? "aviso" : "", ir: () => ir("etiquetas") },
        { titulo: "Notas pendientes", valor: num(notasPendientes.value.length), pie: notasParaHoy.value.length ? `${notasParaHoy.value.length} para hoy` : "del equipo", icono: "registro", ir: () => document.getElementById("notas")?.scrollIntoView({ behavior: "smooth", block: "start" }) },
      ];
    });

    // Buscar un socio desde aquí
    const busqueda = ref("");
    const buscarSocio = () => { Object.assign(store.filtros, filtrosVacios(ANIO), { texto: busqueda.value.trim() }); ir("socios"); };

    const dia = (iso) => Number(iso.slice(8, 10));
    const mes = (iso) => fechaDeTexto(iso, { month: "short" }).replace(".", "");
    const diaSemana = (iso) => { const d = fechaDeTexto(iso, { weekday: "long" }); return d[0].toUpperCase() + d.slice(1); };

    return { puede, ANIO, saludo, hoy, kpis, atencion, atencionVista, verTodas, proximas, talleres, totalTalleres, cuotas, verLista, pct, busqueda, buscarSocio,
      cambiarNota, dia, mes, diaSemana, relativo, ir, num, plural, nombreGrupo, primerAnioActivo };
  },
  template: `<section class="pantalla inicio">
    <header class="inicio-cab">
      <div class="saludo">
        <h1>{{ saludo }}</h1>
        <p class="hoy">{{ hoy }} · Así va la asociación hoy.</p>
      </div>
      <form class="buscador buscador-peque inicio-buscar" role="search" @submit.prevent="buscarSocio">
        <Icono nombre="buscar" />
        <input v-model="busqueda" type="search" placeholder="Buscar un socio: nº, nombre o calle" aria-label="Buscar un socio" autocomplete="off" />
      </form>
    </header>

    <div class="kpis">
      <button v-for="k in kpis" :key="k.titulo" class="kpi" :class="[{ destacada: k.destacada }, k.tono && 'kpi-' + k.tono]" @click="k.ir()">
        <span class="kpi-cab"><span class="kpi-titulo">{{ k.titulo }}</span><span class="kpi-icono"><Icono :nombre="k.icono" :tam="18" /></span></span>
        <b class="kpi-valor">{{ k.valor }}</b>
        <span class="kpi-pie">{{ k.pie }}</span>
      </button>
    </div>

    <div class="inicio-rejilla">
      <div class="inicio-col">
        <section class="tarjeta">
          <div class="tarjeta-cab"><h2>Requiere atención <small>({{ atencion.length }})</small></h2></div>
          <div v-if="!atencion.length" class="todo-al-dia"><b>Todo al día</b><p class="nota">No hay nada pendiente: ni recordatorios, ni carnets por imprimir, ni visitas sin avisar.</p></div>
          <ul v-else class="lista-atencion">
            <li v-for="a in atencionVista" :key="a.id" class="atencion" :class="'atencion-' + a.tono">
              <span class="atencion-icono"><Icono :nombre="a.icono" :tam="18" /></span>
              <button v-if="a.ir" type="button" class="atencion-texto" @click="a.ir()"><b>{{ a.titulo }}</b><span>{{ a.detalle }}</span></button>
              <span v-else class="atencion-texto"><b>{{ a.titulo }}</b><span>{{ a.detalle }}</span></span>
              <button v-if="a.nota" type="button" class="boton boton-secundario boton-peque" @click="cambiarNota(a.nota.id, { hecha: true })"><Icono nombre="check" :tam="16" /> Hecho</button>
              <Icono v-else nombre="flecha" :tam="18" class="atencion-flecha" />
            </li>
          </ul>
          <button v-if="atencion.length > 7" type="button" class="boton boton-texto" @click="verTodas = !verTodas">{{ verTodas ? 'Ver menos' : 'Ver todo (' + atencion.length + ')' }}</button>
        </section>

        <section class="tarjeta">
          <div class="tarjeta-cab"><h2>{{ puede('excursiones') ? 'Próximas visitas y excursiones' : 'Próximas visitas' }}</h2><button class="boton boton-texto" @click="ir('visitas')">Ver todas</button></div>
          <p v-if="!proximas.length" class="nota">No hay visitas programadas. <a v-if="puede('visitas_datos')" href="#/visitas" @click.prevent="ir('visitas')">Crear una</a>.</p>
          <ul class="lista-proximas">
            <li v-for="v in proximas.slice(0, 5)" :key="v.id">
              <button class="fila-proxima" @click="ir((v.tipo === 'excursion' ? 'excursion/' : 'visita/') + v.id)">
                <span class="fecha-bloque fecha-peque"><b>{{ dia(v.fecha) }}</b><span>{{ mes(v.fecha) }}</span></span>
                <span class="fila-proxima-texto"><b>{{ v.titulo }}</b><span>{{ diaSemana(v.fecha) }}<template v-if="v.hora">, {{ v.hora }}</template> · {{ relativo(v.fecha) }}<template v-if="v.punto"> · {{ v.punto }}</template></span></span>
                <span class="chips">
                  <span class="estado" :class="v.r.libres ? 'estado-neutro' : 'estado-impago'">{{ v.r.personas }}/{{ v.plazas }}</span>
                  <span v-if="v.r.no_pagado" class="estado estado-impago">{{ v.r.no_pagado }} sin pagar</span>
                  <span v-if="v.r.espera" class="estado estado-neutro">{{ v.r.espera }} en espera</span>
                </span>
              </button>
            </li>
          </ul>
        </section>

        <section class="tarjeta">
          <div class="tarjeta-cab"><h2>Talleres <small>({{ totalTalleres.dentro }} de {{ totalTalleres.aforo }} plazas)</small></h2><button class="boton boton-texto" @click="ir('talleres')">Ver todos</button></div>
          <ul class="barras">
            <li v-for="t in talleres" :key="t.id">
              <button class="barra-fila" @click="ir('taller/' + t.id)">
                <span class="barra-nombre"><b>{{ t.nombre }}</b><small v-if="t.o.sinPagar || t.o.espera">{{ [t.o.sinPagar && t.o.sinPagar + ' sin pagar', t.o.espera && t.o.espera + ' en espera'].filter(Boolean).join(' · ') }}</small></span>
                <span class="barra"><i :style="{ width: pct(t.o.dentro, t.o.aforo) + '%' }" :class="{ llena: t.o.lleno }"></i></span>
                <span class="barra-cifra">{{ t.o.dentro }}<small v-if="t.o.aforo">/{{ t.o.aforo }}</small></span>
              </button>
            </li>
          </ul>
        </section>
      </div>

      <div class="inicio-col">
        <NotasEquipo />

        <section class="tarjeta">
          <div class="tarjeta-cab"><h2>Cuotas de {{ ANIO }}</h2></div>
          <p class="nota">Socio activo: ha pagado {{ ANIO }}. Toca una fila para ver la lista.</p>
          <ul class="barras">
            <li><button class="barra-fila" @click="verLista({ anioModo: 'desde', anio: ANIO })"><span class="barra-nombre"><b>Han pagado {{ ANIO }}</b></span><span class="barra"><i class="ok" :style="{ width: pct(cuotas.pagadoAnio, cuotas.activos + cuotas.sinPagar) + '%' }"></i></span><span class="barra-cifra">{{ num(cuotas.pagadoAnio) }}</span></button></li>
            <li><button class="barra-fila" @click="verLista({ anioModo: 'pendientes' })"><span class="barra-nombre"><b>Pagaron {{ ANIO - 1 }}, falta {{ ANIO }}</b></span><span class="barra"><i class="mal" :style="{ width: pct(cuotas.sinPagar, cuotas.activos + cuotas.sinPagar) + '%' }"></i></span><span class="barra-cifra">{{ num(cuotas.sinPagar) }}</span></button></li>
            <li><button class="barra-fila" @click="verLista({ anioModo: 'desde', anio: ANIO, forma: 'transferencia' })"><span class="barra-nombre">Por transferencia</span><span class="barra"><i :style="{ width: pct(cuotas.transferencia, cuotas.pagadoAnio) + '%' }"></i></span><span class="barra-cifra">{{ num(cuotas.transferencia) }}</span></button></li>
            <li><button class="barra-fila" @click="verLista({ anioModo: 'desde', anio: ANIO, forma: 'bizum' })"><span class="barra-nombre">Por Bizum</span><span class="barra"><i :style="{ width: pct(cuotas.bizum, cuotas.pagadoAnio) + '%' }"></i></span><span class="barra-cifra">{{ num(cuotas.bizum) }}</span></button></li>
            <li><button class="barra-fila" @click="verLista({ anioModo: 'desde', anio: ANIO, forma: 'efectivo' })"><span class="barra-nombre">En efectivo</span><span class="barra"><i :style="{ width: pct(cuotas.efectivo, cuotas.pagadoAnio) + '%' }"></i></span><span class="barra-cifra">{{ num(cuotas.efectivo) }}</span></button></li>
            <li><button class="barra-fila" @click="verLista({ anioModo: 'activos', barrio: 'si' })"><span class="barra-nombre">Viven en el barrio</span><span class="barra"><i class="azul" :style="{ width: pct(cuotas.barrio, cuotas.activos) + '%' }"></i></span><span class="barra-cifra">{{ num(cuotas.barrio) }}</span></button></li>
            <li><button class="barra-fila" @click="verLista({ anioModo: 'activos', barrio: 'no' })"><span class="barra-nombre">Fuera del barrio</span><span class="barra"><i class="azul" :style="{ width: pct(cuotas.fuera, cuotas.activos) + '%' }"></i></span><span class="barra-cifra">{{ num(cuotas.fuera) }}</span></button></li>
          </ul>
        </section>
      </div>
    </div>
  </section>`,
};
