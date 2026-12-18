// Revisar importación: lo que el importador no ha podido decidir solo (nº repetidos, DNI que no cuadran…).
// Se revisa una a una (o todas las de un tipo) y queda anotado qué se hizo.
import { computed, reactive, ref } from "vue";
import { store, revisionesPendientes, resolverRevision, reabrirRevision, resolverTipo, familiaPorId, telefonosPara920, ponerPrefijo920 } from "../store.js";
import { TIPOS_REVISION, nombreTipo } from "../revisiones.js";
import { ir } from "../router.js";
import { plural } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

const POR_GRUPO = 20; // cuántas se ven de cada tipo antes de «Ver más»

export default {
  components: { Icono, Dialogo },
  setup() {
    const viendo = ref("pendientes");
    const visibles = reactive({}); // tipo → cuántas se enseñan
    const lista = computed(() => (viendo.value === "pendientes" ? revisionesPendientes.value : store.revisiones.filter((r) => r.resuelta)));
    const grupos = computed(() => {
      const mapa = new Map();
      for (const r of lista.value) { if (!mapa.has(r.tipo)) mapa.set(r.tipo, []); mapa.get(r.tipo).push(r); }
      return [...mapa].map(([tipo, items]) => ({ tipo, nombre: nombreTipo(tipo), ayuda: TIPOS_REVISION[tipo]?.ayuda || "", items, mostrar: items.slice(0, visibles[tipo] || POR_GRUPO) }))
        .sort((a, b) => b.items.length - a.items.length);
    });
    const hechas = computed(() => store.revisiones.length - revisionesPendientes.value.length);
    const fichaDe = (r) => { const id = r.datos?.familia_id || r.datos?.familias_id?.[0]; return id && familiaPorId.value.get(id) ? id : ""; };
    const verMas = (tipo) => { visibles[tipo] = (visibles[tipo] || POR_GRUPO) + 50; };

    // Diálogo: marcar una como revisada, o todas las de un tipo
    const dialogo = reactive({ abierto: false, revision: null, tipo: "", cuantas: 0, nota: "" });
    const pedirHecho = (r) => Object.assign(dialogo, { abierto: true, revision: r, tipo: "", cuantas: 1, nota: "" });
    const pedirTodas = (g) => Object.assign(dialogo, { abierto: true, revision: null, tipo: g.tipo, cuantas: g.items.length, nota: "" });
    const confirmar = () => {
      if (dialogo.revision) resolverRevision(dialogo.revision.id, dialogo.nota);
      else resolverTipo(dialogo.tipo, dialogo.nota);
      dialogo.abierto = false;
    };
    const p920 = reactive({ abierto: false });
    const confirmar920 = () => { ponerPrefijo920(); p920.abierto = false; };
    return { telefonosPara920, p920, confirmar920, store, viendo, grupos, hechas, revisionesPendientes, fichaDe, verMas, dialogo, pedirHecho, pedirTodas, confirmar, reabrirRevision, nombreTipo, ir, plural };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla"><h1>Revisar importación</h1></header>
    <p class="nota">Lo que el programa no ha querido decidir solo al pasar los datos del Access. Nada se ha perdido: lo dudoso se guardó tal cual. Abre la ficha, corrige lo que haga falta y márcalo como revisado.</p>

    <div class="opciones-grandes selector-vista" role="group" aria-label="Qué ver">
      <button type="button" class="opcion" :class="{ elegida: viendo === 'pendientes' }" :aria-pressed="viendo === 'pendientes'" @click="viendo = 'pendientes'"><b>Pendientes</b><small>{{ revisionesPendientes.length }}</small></button>
      <button type="button" class="opcion" :class="{ elegida: viendo === 'hechas' }" :aria-pressed="viendo === 'hechas'" @click="viendo = 'hechas'"><b>Ya revisadas</b><small>{{ hechas }}</small></button>
    </div>

    <div v-if="!grupos.length" class="vacio">
      <Icono nombre="check" :tam="40" />
      <p>{{ viendo === 'pendientes' ? 'No queda nada por revisar.' : 'Todavía no se ha revisado nada.' }}</p>
    </div>

    <section v-for="g in grupos" :key="g.tipo" class="tarjeta grupo-revision">
      <header class="tarjeta-cab">
        <h2>{{ g.nombre }} <span class="contador contador-suave">{{ g.items.length }}</span></h2>
        <button v-if="viendo === 'pendientes' && g.items.length > 1" class="boton boton-secundario" @click="pedirTodas(g)"><Icono nombre="check" /> Marcar las {{ g.items.length }} como revisadas</button>
      </header>
      <p v-if="g.ayuda" class="nota">{{ g.ayuda }}</p>
      <p v-if="viendo === 'pendientes' && g.tipo === 'telefono_6_cifras' && telefonosPara920.length">
        <button class="boton boton-principal" @click="p920.abierto = true"><Icono nombre="telefono" :tam="18" /> Poner el 920 delante ({{ telefonosPara920.length }})</button>
      </p>
      <ul class="lista-simple">
        <li v-for="r in g.mostrar" :key="r.id" class="fila-revision">
          <span class="fila-enlace-texto">
            <b>{{ r.referencia }}</b>
            <span>{{ r.detalle }}</span>
            <span v-if="r.resuelta && r.resolucion" class="resolucion"><Icono nombre="check" :tam="16" /> {{ r.resolucion }}</span>
          </span>
          <span class="fila-revision-botones">
            <button v-if="fichaDe(r)" class="boton boton-secundario" @click="ir('familia/' + fichaDe(r))"><Icono nombre="socios" /> Abrir ficha</button>
            <button v-if="!r.resuelta" class="boton boton-principal" @click="pedirHecho(r)"><Icono nombre="check" /> Revisado</button>
            <button v-else class="boton boton-texto" @click="reabrirRevision(r.id)"><Icono nombre="reiniciar" /> Volver a pendiente</button>
          </span>
        </li>
      </ul>
      <button v-if="g.mostrar.length < g.items.length" class="boton boton-texto" @click="verMas(g.tipo)">Ver más ({{ g.items.length - g.mostrar.length }} sin mostrar)</button>
    </section>

    <Dialogo :abierto="p920.abierto" titulo="Poner el 920 delante" @cerrar="p920.abierto = false">
      <p>A {{ plural(telefonosPara920.length, 'teléfono', 'teléfonos') }} de 6 cifras que empiezan por <b>21, 22, 25 o 35</b> se les pone el 920 delante (por ejemplo, «223344» pasa a ser 920 223 344) y se marcan como revisados.</p>
      <ul class="lista-simple lista-920">
        <li v-for="x in telefonosPara920.slice(0, 8)" :key="x.r.id">Socio nº {{ x.f.numero }}: «{{ x.f.telefono }}» → {{ x.nuevo }}</li>
        <li v-if="telefonosPara920.length > 8">… y {{ telefonosPara920.length - 8 }} más</li>
      </ul>
      <p class="nota">Los de 6 cifras que empiezan por otro número no se tocan.</p>
      <template #pie>
        <button class="boton boton-secundario" @click="p920.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="confirmar920"><Icono nombre="check" /> Poner el 920</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="dialogo.abierto" :titulo="dialogo.revision ? 'Marcar como revisado' : 'Marcar todas como revisadas'" @cerrar="dialogo.abierto = false">
      <p v-if="dialogo.revision"><b>{{ dialogo.revision.referencia }}</b> · {{ nombreTipo(dialogo.revision.tipo) }}</p>
      <p v-else>Se marcarán como revisadas <b>{{ plural(dialogo.cuantas, 'cosa', 'cosas') }}</b> de «{{ nombreTipo(dialogo.tipo) }}».</p>
      <label class="campo">
        <span>¿Qué has hecho? (opcional)</span>
        <textarea v-model="dialogo.nota" rows="3" maxlength="1000" placeholder="Por ejemplo: corregido el teléfono en la ficha"></textarea>
      </label>
      <template #pie>
        <button class="boton boton-secundario" @click="dialogo.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="confirmar"><Icono nombre="check" /> Marcar como revisado</button>
      </template>
    </Dialogo>
  </section>`,
};
