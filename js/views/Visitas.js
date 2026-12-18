// Visitas guiadas (o excursiones, con tipo="excursion"): próximas y anteriores, con plazas, pagos, avisos y lista
// de espera. Desde aquí se crea una nueva.
import { computed, reactive } from "vue";
import { deTipo, resumenVisita, visitaVacia, revisarVisita, guardarVisita } from "../store.js";
import { puede } from "../api.js";
import { CamposVisita } from "../formularios.js";
import { ir } from "../router.js";
import { hoyMadrid, fechaDeTexto, plural } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

export default {
  components: { Icono, Dialogo, CamposVisita },
  props: { tipo: { type: String, default: "visita" } },
  setup(props) {
    const hoy = hoyMadrid();
    const ex = props.tipo === "excursion";
    const T = ex
      ? { titulo: "Excursiones", nueva: "Nueva excursión", proximas: "Próximas excursiones", anteriores: "Excursiones anteriores", vacio: "Todavía no hay excursiones. Pulsa «Nueva excursión» para crear la primera.", crear: "Crear la excursión", ruta: "excursion/" }
      : { titulo: "Visitas guiadas", nueva: "Nueva visita", proximas: "Próximas visitas", anteriores: "Visitas anteriores", vacio: "Todavía no hay visitas. Pulsa «Nueva visita» para crear la primera.", crear: "Crear la visita", ruta: "visita/" };
    const lista = deTipo(props.tipo);
    const conResumen = computed(() => lista.value.map((v) => ({ ...v, r: resumenVisita(v) })));
    // Una excursión de varios días sigue entre las próximas hasta el día de la vuelta.
    const proximas = computed(() => conResumen.value.filter((v) => (v.fecha_fin || v.fecha) >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha)));
    const anteriores = computed(() => conResumen.value.filter((v) => (v.fecha_fin || v.fecha) < hoy).sort((a, b) => b.fecha.localeCompare(a.fecha)));
    const dias = (v) => (v.fecha_fin ? Math.round((Date.parse(v.fecha_fin) - Date.parse(v.fecha)) / 86400000) + 1 : 1);
    const hasta = (v) => (v.fecha_fin ? " a " + fechaDeTexto(v.fecha_fin, { weekday: "long" }) : ""); // «Viernes a domingo»
    const otra = ex ? (puede("visitas") ? { texto: "Visitas guiadas", ruta: "visitas", icono: "visitas" } : null) : puede("excursiones") ? { texto: "Excursiones", ruta: "excursiones", icono: "excursion" } : null;
    const dia = (iso) => Number(iso.slice(8, 10));
    const mes = (iso) => fechaDeTexto(iso, { month: "short" }).replace(".", "");
    const diaSemana = (iso) => { const d = fechaDeTexto(iso, { weekday: "long" }); return d[0].toUpperCase() + d.slice(1); };

    // --- Visita nueva ---
    const nueva = reactive({ abierto: false, modelo: {}, errores: {} });
    const abrirNueva = () => Object.assign(nueva, { abierto: true, modelo: visitaVacia(props.tipo), errores: {} });
    const crear = () => {
      const { errores, datos } = revisarVisita(nueva.modelo);
      nueva.errores = errores;
      if (Object.keys(errores).length) return;
      const id = guardarVisita(null, datos);
      nueva.abierto = false;
      if (id) ir(T.ruta + id);
    };
    const puedeCrear = puede(ex ? "excursiones" : "visitas_datos");
    return { puedeCrear, T, ex, otra, dias, hasta, proximas, anteriores, dia, mes, diaSemana, ir, plural, nueva, abrirNueva, crear };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla">
      <h1>{{ T.titulo }}</h1>
      <div class="acciones-lista">
        <button v-if="otra" class="boton boton-secundario" @click="ir(otra.ruta)"><Icono :nombre="otra.icono" :tam="18" /> {{ otra.texto }}</button>
        <button v-if="puedeCrear" class="boton boton-principal" @click="abrirNueva"><Icono nombre="mas" :tam="18" /> {{ T.nueva }}</button>
      </div>
    </header>

    <p v-if="!proximas.length && !anteriores.length" class="nota">{{ puedeCrear ? T.vacio : 'Todavía no hay visitas.' }}</p>

    <template v-for="bloque in [{ titulo: T.proximas, lista: proximas }, { titulo: T.anteriores, lista: anteriores }]" :key="bloque.titulo">
      <section v-if="bloque.lista.length" class="bloque-visitas">
        <h2>{{ bloque.titulo }}</h2>
        <ul class="lista-visitas">
          <li v-for="v in bloque.lista" :key="v.id">
            <button class="tarjeta-visita" @click="ir(T.ruta + v.id)">
              <span class="fecha-bloque"><b>{{ dia(v.fecha) }}</b><span>{{ mes(v.fecha) }}</span></span>
              <span class="tarjeta-visita-datos">
                <b>{{ v.titulo }}</b>
                <span v-if="ex"><template v-if="v.destino">{{ v.destino }} · </template>{{ diaSemana(v.fecha) }}{{ hasta(v) }}<template v-if="dias(v) > 1"> · {{ dias(v) }} días</template><template v-if="v.hora"> · salida a las {{ v.hora }}</template></span>
                <span v-else>{{ diaSemana(v.fecha) }}<template v-if="v.hora"> a las {{ v.hora }}</template><template v-if="v.punto"> · {{ v.punto }}</template></span>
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

    <Dialogo :abierto="nueva.abierto" :titulo="T.nueva" @cerrar="nueva.abierto = false">
      <CamposVisita :modelo="nueva.modelo" :errores="nueva.errores" />
      <template #pie>
        <button class="boton boton-secundario" @click="nueva.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="crear"><Icono nombre="check" /> {{ T.crear }}</button>
      </template>
    </Dialogo>
  </section>`,
};
