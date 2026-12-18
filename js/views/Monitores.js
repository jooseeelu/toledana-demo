// Monitores: quién da los talleres, qué talleres da y cuánto se le ha pagado este año.
import { computed, reactive, ref } from "vue";
import { ANIO, store, monitoresVivos, resumenMonitor, tallerPorId, revisarMonitor, guardarMonitor, buscar, nombreMes, pagosDeMonitor } from "../store.js";
import { mesesDebidos, faltasDe, textoFaltas, totalesPorMes, aniosConPagos } from "../pagosMonitores.js";
import { ir } from "../router.js";
import { euros, plural, telefonoBonito, fechaCorta, normal, hoyMadrid } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

export default {
  components: { Icono, Dialogo },
  setup() {
    const texto = ref("");
    const filas = computed(() => {
      const partes = normal(texto.value).split(/\s+/).filter(Boolean);
      return monitoresVivos.value.map((m) => ({ ...m, r: resumenMonitor(m) }))
        .filter((m) => partes.every((p) => normal(`${m.nombre} ${m.numero_socio || ""} ${m.r.talleres.join(" ")}`).includes(p)));
    });
    // Pendientes de pagar (Vanesa, 13/12/2026): a quién le falta algún mes del curso, aunque cobre dos de golpe.
    const debidos = mesesDebidos(hoyMadrid());
    const pendientes = computed(() => monitoresVivos.value.filter((m) => resumenMonitor(m).grupos > 0)
      .map((m) => ({ id: m.id, nombre: m.nombre, meses: faltasDe(pagosDeMonitor(m.id), debidos) })).filter((m) => m.meses.length));
    const faltan = (faltas) => textoFaltas(faltas, (id) => tallerPorId.value.get(id)?.nombre || "");
    // Lo pagado a todos los monitores, por meses, del año elegido
    const anios = computed(() => { const a = aniosConPagos(store.pagosMonitores); return a.includes(ANIO) ? a : [ANIO, ...a].sort((x, y) => y - x); });
    const anioVisto = ref(ANIO);
    const porMeses = computed(() => totalesPorMes(store.pagosMonitores, anioVisto.value));
    const total = computed(() => Math.round(filas.value.reduce((s, m) => s + m.r.pagadoAnio, 0) * 100) / 100);

    const nuevo = reactive({ abierto: false, modelo: {}, errores: {} });
    const abrirNuevo = () => Object.assign(nuevo, { abierto: true, modelo: { nombre: "", telefono: "", numero_socio: null, nota: "" }, errores: {} });
    const crear = () => {
      const { errores, datos } = revisarMonitor(nuevo.modelo);
      nuevo.errores = errores;
      if (Object.keys(errores).length) return;
      const id = guardarMonitor(null, datos);
      nuevo.abierto = false;
      ir("monitor/" + id);
    };
    const iniciales = (n) => n.split(/\s+/).slice(0, 2).map((x) => x[0] || "").join("").toUpperCase();
    return { pendientes, faltan, anios, anioVisto, porMeses, iniciales, ANIO, texto, filas, total, nuevo, abrirNuevo, crear, ir, euros, plural, telefonoBonito, fechaCorta, nombreMes, buscar };
  },
  template: `<section class="pantalla">
    <button class="boton boton-texto volver" @click="ir('talleres')"><Icono nombre="atras" /> Talleres</button>
    <header class="cabecera-pantalla">
      <div>
        <h1>Monitores</h1>
        <p class="subtitulo">{{ plural(filas.length, 'monitor', 'monitores') }} · Pagado en {{ ANIO }}: {{ euros(total) }}</p>
      </div>
      <div class="acciones-lista">
        <button class="boton boton-principal" @click="abrirNuevo"><Icono nombre="mas" :tam="18" /> Nuevo monitor</button>
      </div>
    </header>

    <label class="buscador">
      <Icono nombre="buscar" />
      <input v-model="texto" type="search" placeholder="Buscar monitor o taller" aria-label="Buscar monitor" autocomplete="off" />
    </label>

    <section v-if="pendientes.length && !texto" class="tarjeta">
      <div class="tarjeta-cab"><h2>Falta por pagar <small>({{ pendientes.length }})</small></h2><span class="nota">del curso hasta ahora</span></div>
      <ul class="lista-simple">
        <li v-for="m in pendientes" :key="m.id">
          <button class="fila-enlace" @click="ir('monitor/' + m.id)">
            <span class="fila-enlace-texto"><b>{{ m.nombre }}</b><span>Le falta: {{ faltan(m.meses) }}</span></span>
            <span class="estado estado-impago">{{ m.meses.every((f) => !f.talleres.length) ? plural(m.meses.length, 'mes', 'meses') : 'pendiente' }}</span>
            <Icono nombre="flecha" />
          </button>
        </li>
      </ul>
      <p class="nota">Cuenta los meses del curso (de octubre en adelante) sin pago; si a un monitor se le paga cada taller aparte, también el taller que falte. Si se le pagan dos meses de golpe, registra un pago por cada mes.</p>
    </section>

    <section v-if="!texto" class="tarjeta">
      <div class="tarjeta-cab">
        <h2>Pagado por meses</h2>
        <div v-if="anios.length > 1" class="segmentos" role="group" aria-label="Año">
          <button v-for="a in anios" :key="a" type="button" :class="{ elegido: anioVisto === a }" :aria-pressed="anioVisto === a" @click="anioVisto = a">{{ a }}</button>
        </div>
      </div>
      <p v-if="!porMeses.meses.length" class="nota">En {{ anioVisto }} todavía no hay pagos.</p>
      <ul v-else class="cobros-lista">
        <li v-for="x in porMeses.meses" :key="x.mes"><span class="cobros-quien"><b>{{ nombreMes(x.mes) }}</b><small>{{ plural(x.cuantos, 'pago', 'pagos') }}</small></span><b>{{ euros(x.total) }}</b></li>
      </ul>
      <p v-if="porMeses.meses.length" class="total">Total de {{ anioVisto }}: <b>{{ euros(porMeses.total) }}</b></p>
      <p class="nota">Suma de todos los monitores por el mes que se les paga, sin los pagos anulados.</p>
    </section>

    <p v-if="!filas.length" class="nota">{{ texto ? 'No encuentro ningún monitor con «' + texto + '».' : 'Todavía no hay monitores. Pulsa «Nuevo monitor».' }}</p>
    <ul class="lista-familias">
      <li v-for="m in filas" :key="m.id">
        <button class="tarjeta-familia fila-monitor" @click="ir('monitor/' + m.id)">
          <span class="num-socio" aria-hidden="true">{{ iniciales(m.nombre) }}</span>
          <span class="tarjeta-datos">
            <b>{{ m.nombre }}</b>
            <span><template v-if="m.numero_socio">Socio nº {{ m.numero_socio }} · </template>{{ m.r.talleres.length ? m.r.talleres.join(', ') : 'No da ningún grupo ahora' }}<template v-if="m.telefono"> · {{ telefonoBonito(m.telefono) }}</template></span>
            <span v-if="m.r.ultimo">Último pago: {{ euros(m.r.ultimo.importe) }} de {{ nombreMes(m.r.ultimo.mes) || 'sin mes' }} ({{ fechaCorta(m.r.ultimo.fecha) }})</span>
          </span>
          <span class="estado" :class="m.r.pagadoAnio ? 'estado-ok' : 'estado-neutro'">{{ euros(m.r.pagadoAnio) }} en {{ ANIO }}</span>
          <span class="tarjeta-flecha"><Icono nombre="flecha" /></span>
        </button>
      </li>
    </ul>

    <Dialogo :abierto="nuevo.abierto" titulo="Nuevo monitor" @cerrar="nuevo.abierto = false">
      <div class="formulario">
        <label class="campo">
          <span>Nombre y apellidos</span>
          <input v-model="nuevo.modelo.nombre" autofocus autocomplete="off" :aria-invalid="!!nuevo.errores.nombre" />
          <small v-if="nuevo.errores.nombre" class="texto-error">{{ nuevo.errores.nombre }}</small>
        </label>
        <label class="campo">
          <span>Teléfono (opcional)</span>
          <input v-model="nuevo.modelo.telefono" type="tel" inputmode="tel" autocomplete="off" :aria-invalid="!!nuevo.errores.telefono" />
          <small v-if="nuevo.errores.telefono" class="texto-error">{{ nuevo.errores.telefono }}</small>
        </label>
        <label class="campo">
          <span>Nº de socio</span>
          <input v-model.number="nuevo.modelo.numero_socio" type="number" min="1" inputmode="numeric" autocomplete="off" placeholder="Si no lo sabes, déjalo vacío" :aria-invalid="!!nuevo.errores.numero_socio" />
          <small v-if="nuevo.errores.numero_socio" class="texto-error">{{ nuevo.errores.numero_socio }}</small>
        </label>
        <label class="campo"><span>Nota (opcional)</span><textarea v-model="nuevo.modelo.nota" rows="2" maxlength="1000"></textarea></label>
        <p class="nota">Para que dé un taller, elígelo como monitor en el grupo («Cambiar el grupo»).</p>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="nuevo.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="crear"><Icono nombre="check" /> Añadir monitor</button>
      </template>
    </Dialogo>
  </section>`,
};
