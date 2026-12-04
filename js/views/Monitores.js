// Monitores: quién da los talleres, qué talleres da y cuánto se le ha pagado este año.
import { computed, reactive, ref } from "vue";
import { ANIO, monitoresVivos, resumenMonitor, revisarMonitor, guardarMonitor, buscar, nombreMes } from "../store.js";
import { ir } from "../router.js";
import { euros, plural, telefonoBonito, fechaCorta, normal } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

export default {
  components: { Icono, Dialogo },
  setup() {
    const texto = ref("");
    const filas = computed(() => {
      const partes = normal(texto.value).split(/\s+/).filter(Boolean);
      return monitoresVivos.value.map((m) => ({ ...m, r: resumenMonitor(m) }))
        .filter((m) => partes.every((p) => normal(`${m.nombre} ${m.r.talleres.join(" ")}`).includes(p)));
    });
    const total = computed(() => Math.round(filas.value.reduce((s, m) => s + m.r.pagadoAnio, 0) * 100) / 100);

    const nuevo = reactive({ abierto: false, modelo: {}, errores: {} });
    const abrirNuevo = () => Object.assign(nuevo, { abierto: true, modelo: { nombre: "", telefono: "", nota: "" }, errores: {} });
    const crear = () => {
      const { errores, datos } = revisarMonitor(nuevo.modelo);
      nuevo.errores = errores;
      if (Object.keys(errores).length) return;
      const id = guardarMonitor(null, datos);
      nuevo.abierto = false;
      ir("monitor/" + id);
    };
    const iniciales = (n) => n.split(/\s+/).slice(0, 2).map((x) => x[0] || "").join("").toUpperCase();
    return { iniciales, ANIO, texto, filas, total, nuevo, abrirNuevo, crear, ir, euros, plural, telefonoBonito, fechaCorta, nombreMes, buscar };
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

    <p v-if="!filas.length" class="nota">{{ texto ? 'No encuentro ningún monitor con «' + texto + '».' : 'Todavía no hay monitores. Pulsa «Nuevo monitor».' }}</p>
    <ul class="lista-familias">
      <li v-for="m in filas" :key="m.id">
        <button class="tarjeta-familia fila-monitor" @click="ir('monitor/' + m.id)">
          <span class="num-socio" aria-hidden="true">{{ iniciales(m.nombre) }}</span>
          <span class="tarjeta-datos">
            <b>{{ m.nombre }}</b>
            <span>{{ m.r.talleres.length ? m.r.talleres.join(', ') : 'No da ningún grupo ahora' }}<template v-if="m.telefono"> · {{ telefonoBonito(m.telefono) }}</template></span>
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
