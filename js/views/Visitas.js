// Visitas guiadas: próximas y anteriores, con plazas, pagos, avisos y lista de espera. Desde aquí se crea una nueva.
import { computed, reactive } from "vue";
import { visitasVivas, resumenVisita, visitaVacia, revisarVisita, guardarVisita } from "../store.js";
import { CamposVisita } from "../formularios.js";
import { ir } from "../router.js";
import { hoyMadrid, fechaDeTexto, plural } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

export default {
  components: { Icono, Dialogo, CamposVisita },
  setup() {
    const hoy = hoyMadrid();
    const conResumen = computed(() => visitasVivas.value.map((v) => ({ ...v, r: resumenVisita(v) })));
    const proximas = computed(() => conResumen.value.filter((v) => v.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha)));
    const anteriores = computed(() => conResumen.value.filter((v) => v.fecha < hoy).sort((a, b) => b.fecha.localeCompare(a.fecha)));
    const dia = (iso) => Number(iso.slice(8, 10));
    const mes = (iso) => fechaDeTexto(iso, { month: "short" }).replace(".", "");
    const diaSemana = (iso) => { const d = fechaDeTexto(iso, { weekday: "long" }); return d[0].toUpperCase() + d.slice(1); };

    // --- Visita nueva ---
    const nueva = reactive({ abierto: false, modelo: {}, errores: {} });
    const abrirNueva = () => Object.assign(nueva, { abierto: true, modelo: visitaVacia(), errores: {} });
    const crear = () => {
      const { errores, datos } = revisarVisita(nueva.modelo);
      nueva.errores = errores;
      if (Object.keys(errores).length) return;
      const id = guardarVisita(null, datos);
      nueva.abierto = false;
      ir("visita/" + id);
    };
    return { proximas, anteriores, dia, mes, diaSemana, ir, plural, nueva, abrirNueva, crear };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla">
      <h1>Visitas guiadas</h1>
      <div class="acciones-lista">
        <button class="boton boton-principal" @click="abrirNueva"><Icono nombre="mas" :tam="18" /> Nueva visita</button>
      </div>
    </header>

    <p v-if="!proximas.length && !anteriores.length" class="nota">Todavía no hay visitas. Pulsa «Nueva visita» para crear la primera.</p>

    <template v-for="bloque in [{ titulo: 'Próximas visitas', lista: proximas }, { titulo: 'Visitas anteriores', lista: anteriores }]" :key="bloque.titulo">
      <section v-if="bloque.lista.length" class="bloque-visitas">
        <h2>{{ bloque.titulo }}</h2>
        <ul class="lista-visitas">
          <li v-for="v in bloque.lista" :key="v.id">
            <button class="tarjeta-visita" @click="ir('visita/' + v.id)">
              <span class="fecha-bloque"><b>{{ dia(v.fecha) }}</b><span>{{ mes(v.fecha) }}</span></span>
              <span class="tarjeta-visita-datos">
                <b>{{ v.titulo }}</b>
                <span>{{ diaSemana(v.fecha) }}<template v-if="v.hora"> a las {{ v.hora }}</template><template v-if="v.punto"> · {{ v.punto }}</template></span>
                <span class="chips">
                  <span class="estado" :class="v.r.libres ? 'estado-neutro' : 'estado-impago'">{{ v.r.personas }} de {{ v.plazas }} plazas</span>
                  <span v-if="v.r.pagado" class="estado estado-ok"><Icono nombre="check" :tam="18" /> {{ v.r.pagado }} pagado</span>
                  <span v-if="v.r.no_pagado" class="estado estado-impago"><Icono nombre="alerta" :tam="18" /> {{ v.r.no_pagado }} sin pagar</span>
                  <span v-if="v.r.no_fue" class="estado estado-neutro">{{ v.r.no_fue }} no fueron</span>
                  <span v-if="v.r.espera" class="estado estado-neutro">{{ v.r.espera }} en espera</span>
                </span>
              </span>
              <Icono class="tarjeta-flecha" nombre="flecha" />
            </button>
          </li>
        </ul>
      </section>
    </template>

    <Dialogo :abierto="nueva.abierto" titulo="Nueva visita" @cerrar="nueva.abierto = false">
      <CamposVisita :modelo="nueva.modelo" :errores="nueva.errores" />
      <template #pie>
        <button class="boton boton-secundario" @click="nueva.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="crear"><Icono nombre="check" /> Crear la visita</button>
      </template>
    </Dialogo>
  </section>`,
};
