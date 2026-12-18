// Lo cobrado en unos grupos (los de un taller, o uno solo) en el cuatrimestre que se está viendo:
// total, reparto por forma de pago y quién ha pagado de cada forma (Vanesa, 5/12/2026).
import { computed, ref } from "vue";
import { store, grupoPorId, inscripcionPorId, personaPorId, familiaPorId, nombreCompleto } from "../store.js";
import { FORMAS_COBRO, formaDeCobro, resumenCobros } from "../cobros.js";
import { ir } from "../router.js";
import { euros, plural, fechaCorta, normal } from "../util.js";
import { Icono } from "../ui.js";

export default {
  components: { Icono },
  props: { grupos: { type: Array, required: true } }, // identificadores de los grupos
  setup(props) {
    // Cuenta también a quien pagó y después se dio de baja: ese dinero se cobró.
    const cobrados = computed(() => {
      const ids = new Set(props.grupos);
      const salida = [];
      for (const p of store.pagos) {
        if (p.tipo !== "taller" || p.anulado) continue;
        const i = inscripcionPorId.value.get(p.inscripcion);
        // Si la ficha se eliminó de la papelera, el pago guarda de qué grupo era: el dinero se sigue contando.
        const grupo = i ? i.grupo : p.grupo_conservado;
        if (!ids.has(grupo)) continue;
        const familia = i ? i.familia : p.familia;
        salida.push({ ...p, forma: formaDeCobro(p), persona: (i && nombreCompleto(personaPorId.value.get(i.persona))) || "Ficha borrada", familia,
          numero: familiaPorId.value.get(familia)?.numero ?? p.socio_borrado, grupo: grupoPorId.value.get(grupo)?.numero, baja: i?.estado === "baja" });
      }
      return salida.sort((a, b) => normal(a.persona).localeCompare(normal(b.persona), "es"));
    });
    const resumen = computed(() => resumenCobros(cobrados.value));
    // «Sin dato» (lo importado sin forma apuntada) solo sale si hay alguno.
    const formas = computed(() => FORMAS_COBRO.filter((f) => f.clave !== "sin_dato" || resumen.value.formas.sin_dato.cuantos));
    const elegida = ref(""); // "" = lista cerrada; "todos" o una forma
    const elegir = (clave) => { elegida.value = elegida.value === clave ? "" : clave; };
    const lista = computed(() => (elegida.value === "todos" ? cobrados.value : cobrados.value.filter((p) => p.forma === elegida.value)));
    const totalLista = computed(() => resumenCobros(lista.value).total);
    const nombreForma = (clave) => FORMAS_COBRO.find((f) => f.clave === clave)?.nombre || "";
    const variosGrupos = computed(() => props.grupos.length > 1);
    return { cobrados, resumen, formas, elegida, elegir, lista, totalLista, nombreForma, variosGrupos, ir, euros, plural, fechaCorta };
  },
  template: `<section class="tarjeta cobros">
    <div class="tarjeta-cab">
      <h2>Cobrado</h2>
      <span class="nota">En este cuatrimestre</span>
    </div>
    <p v-if="!resumen.cuantos" class="nota">Todavía no se ha cobrado nada.</p>
    <template v-else>
      <div class="cobros-formas" role="group" aria-label="Ver los pagos por forma de pago">
        <button type="button" class="cobros-forma cobros-total" :class="{ elegida: elegida === 'todos' }" :aria-expanded="elegida === 'todos'" @click="elegir('todos')">
          <small>Total</small><b>{{ euros(resumen.total) }}</b><span>{{ plural(resumen.cuantos, 'pago', 'pagos') }}</span>
        </button>
        <button v-for="f in formas" :key="f.clave" type="button" class="cobros-forma" :class="{ elegida: elegida === f.clave }" :aria-expanded="elegida === f.clave" @click="elegir(f.clave)">
          <small>{{ f.nombre }}</small><b>{{ euros(resumen.formas[f.clave].total) }}</b><span>{{ plural(resumen.formas[f.clave].cuantos, 'pago', 'pagos') }}</span>
        </button>
      </div>
      <p v-if="!elegida" class="nota">Pulsa una cantidad para ver quién ha pagado así.</p>
      <template v-else>
        <p v-if="!lista.length" class="nota">Nadie ha pagado así.</p>
        <ul v-else class="cobros-lista">
          <li v-for="p in lista" :key="p.id">
            <span class="cobros-quien">
              <button type="button" class="alumno-nombre" :disabled="!p.familia" :title="p.familia ? 'Ver la ficha de la familia de ' + p.persona : 'La familia se borró'" @click="ir('familia/' + p.familia)">{{ p.persona }}</button>
              <small>Socio nº {{ p.numero }}<template v-if="variosGrupos"> · Grupo {{ p.grupo }}</template> · {{ fechaCorta(p.fecha) }}<template v-if="elegida === 'todos'"> · {{ nombreForma(p.forma) }}</template><template v-if="p.baja"> · ya de baja</template></small>
            </span>
            <b>{{ euros(p.importe) }}</b>
          </li>
        </ul>
        <p v-if="lista.length" class="total">{{ elegida === 'todos' ? 'Total' : nombreForma(elegida) }}: <b>{{ euros(totalLista) }}</b></p>
        <button type="button" class="boton boton-texto" @click="elegida = ''"><Icono nombre="cerrar" :tam="18" /> Cerrar la lista</button>
      </template>
    </template>
  </section>`,
};
