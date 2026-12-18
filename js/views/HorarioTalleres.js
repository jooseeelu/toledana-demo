// Horario semanal de los talleres (pestaña «Horario» de Talleres): de lunes a viernes por horas,
// cada grupo con su taller, sala, monitor y plazas. Sirve para ver qué hay cada día y qué huecos quedan
// libres en cada sala. En el móvil se ve como una lista por días.
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from "vue";
import { store, tallerPorId, ocupacion, nombresMonitores, nombreGrupo, gruposDelCuatrimestre } from "../store.js";
import { prepararSemana } from "../horario.js";
import { ir } from "../router.js";
import { plural, euros } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

// Píxeles por hora: que se lea entero el taller, la hora y la sala de un grupo de una hora, aunque haya que bajar
// (Vanesa, 18/12/2026: «se cortan un poco las cosas»).
const ALTO_MIN = 92, ALTO_MAX = 100;
const COLORES = 8;

export default {
  components: { Icono, Dialogo },
  setup() {
    const vivos = computed(() => gruposDelCuatrimestre.value.filter((g) => tallerPorId.value.get(g.taller)));
    const salas = computed(() => [...new Set(vivos.value.map((g) => (g.sala || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")));
    const sala = ref("");
    // Cada taller con su color (por orden alfabético, para que no cambie de un día a otro)
    const colorDe = computed(() => {
      const nombres = [...new Set(vivos.value.map((g) => tallerPorId.value.get(g.taller).nombre))].sort((a, b) => a.localeCompare(b, "es"));
      return new Map(nombres.map((n, i) => [n, i % COLORES]));
    });
    const semana = computed(() => prepararSemana(vivos.value.filter((g) => !sala.value || (g.sala || "").trim() === sala.value).map((g) => {
      const t = tallerPorId.value.get(g.taller), o = ocupacion(g);
      return { ...g, taller: t.nombre, grupoTexto: nombreGrupo(g), monitor: nombresMonitores(g), o, color: colorDe.value.get(t.nombre) };
    })));
    const rejilla = ref(null);
    const altoHora = ref(ALTO_MIN);
    const ajustarAlto = () => {
      const el = rejilla.value;
      if (!el || !el.offsetParent) return;
      const arriba = el.getBoundingClientRect().top + window.scrollY + 70; // + la fila de los días
      const n = Math.max(1, (semana.value.hasta - semana.value.desde) / 60);
      altoHora.value = Math.max(ALTO_MIN, Math.min(ALTO_MAX, Math.floor((window.innerHeight - arriba - 24) / n)));
    };
    onMounted(async () => { await nextTick(); ajustarAlto(); window.addEventListener("resize", ajustarAlto); });
    onUnmounted(() => window.removeEventListener("resize", ajustarAlto));
    watch(() => semana.value.hasta - semana.value.desde, ajustarAlto); // al elegir una sala cambian las horas
    const horas = computed(() => { const h = []; for (let m = semana.value.desde; m < semana.value.hasta; m += 60) h.push(m); return h; });
    const alto = computed(() => ((semana.value.hasta - semana.value.desde) / 60) * altoHora.value);
    const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    const estilo = (b) => ({
      top: ((b.inicio - semana.value.desde) / 60) * altoHora.value + "px",
      height: Math.max(26, ((b.fin - b.inicio) / 60) * altoHora.value - 3) + "px",
      left: `calc(${(b.carril / b.carriles) * 100}% + 3px)`,
      width: `calc(${100 / b.carriles}% - 6px)`,
    });
    // Bloques bajitos: se quitan líneas para que no se monte el texto (lo demás está al tocarlo)
    const altoDe = (b) => ((b.fin - b.inicio) / 60) * altoHora.value;
    const bajo = (b) => altoDe(b) < 120;
    const muyBajo = (b) => altoDe(b) < 70;
    // El día que tiene grupos a la misma hora es más ancho, para que cada uno se lea (si no cabe, se desliza a los lados).
    const columnas = computed(() => "56px " + semana.value.dias.map((d) => { const n = Math.max(1, ...d.bloques.map((b) => b.carriles)); return `minmax(${n === 1 ? 140 : 116 * n}px, ${n}fr)`; }).join(" "));
    // «Sala de psicomotricidad (Colegio Juan de Yepes)» → «Sala de psicomotricidad»: entero al tocarlo
    const salaCorta = (s) => String(s || "").replace(/\s*\(.*\)\s*$/, "");
    const plazas = (o) => (o.sinLimite ? "Sin límite" : o.libres ? plural(o.libres, "libre", "libres") : "Completo");
    // Hoy (de 1 = lunes a 7 = domingo), para marcar la columna
    const hoy = (() => { const d = new Date().toLocaleDateString("en-US", { timeZone: "Europe/Madrid", weekday: "short" }); return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(d) + 1; })();
    const conBloques = computed(() => semana.value.dias.filter((d) => d.bloques.length));
    const ordenados = (d) => d.bloques.slice().sort((a, b) => a.inicio - b.inicio || a.taller.localeCompare(b.taller, "es"));
    // Detalles de un grupo al tocarlo (como al abrir una entrevista en el portal)
    const elegido = ref(null);
    const abrirGrupo = (id) => { elegido.value = null; ir("grupo/" + id + "?desde=horario"); }; // «Volver» lleva otra vez al horario
    return { columnas, salaCorta, elegido, abrirGrupo, euros, semana, horas, alto, hhmm, estilo, plazas, plural, salas, sala, hoy, conBloques, ordenados, ir, rejilla, altoHora, bajo, muyBajo };
  },
  template: `<div class="horario">
    <div v-if="salas.length > 1" class="chips-elegir" role="group" aria-label="Ver una sala">
      <button type="button" class="chip-elegir" :class="{ elegido: !sala }" :aria-pressed="!sala" @click="sala = ''">Todas las salas</button>
      <button v-for="s in salas" :key="s" type="button" class="chip-elegir" :class="{ elegido: sala === s }" :aria-pressed="sala === s" @click="sala = s">{{ s }}</button>
    </div>
    <p class="nota">{{ sala ? 'Lo que hay en «' + sala + '». Los huecos en blanco son horas libres en esa sala.' : 'Toca un grupo para ver sus alumnos. Elige una sala para ver sus huecos libres. Si no ves toda la semana, desliza hacia los lados.' }}</p>

    <!-- Ordenador y tablet: rejilla de la semana -->
    <div ref="rejilla" class="horario-rejilla tarjeta" :style="{ gridTemplateColumns: columnas }">
      <div class="horario-esquina"></div>
      <div v-for="d in semana.dias" :key="d.n" class="horario-dia-cab" :class="{ hoy: d.n === hoy }">
        <b>{{ d.nombre }}</b><small>{{ d.bloques.length ? plural(d.bloques.length, 'grupo', 'grupos') : 'nada' }}</small>
      </div>
      <div class="horario-horas" :style="{ height: alto + 'px' }">
        <span v-for="h in horas" :key="h" :style="{ top: ((h - semana.desde) / 60) * altoHora + 'px' }">{{ hhmm(h) }}</span>
      </div>
      <div v-for="d in semana.dias" :key="'c' + d.n" class="horario-columna" :class="{ hoy: d.n === hoy }" :style="{ height: alto + 'px', backgroundSize: '100% ' + altoHora + 'px' }">
        <button v-for="b in d.bloques" :key="b.id" type="button" class="horario-bloque" :class="['color-' + b.color, { lleno: b.o.lleno, estrecho: b.carriles > 1, bajo: bajo(b), 'muy-bajo': muyBajo(b) }]" :style="estilo(b)"
          :title="b.taller + ' · ' + b.grupoTexto + ' · ' + hhmm(b.inicio) + '–' + hhmm(b.fin) + (b.sala ? ' · ' + b.sala : '') + (b.monitor ? ' · ' + b.monitor : '')" @click="elegido = b">
          <b>{{ b.taller }}</b>
          <span>{{ hhmm(b.inicio) }}–{{ hhmm(b.fin) }}</span>
          <span v-if="b.sala" class="horario-sala">{{ salaCorta(b.sala) }}</span>
          <span v-if="b.monitor" class="horario-monitor">{{ b.monitor }}</span>
          <span class="horario-plazas"><i :class="!b.o.lleno ? 'libre' : 'completo'">{{ plazas(b.o) }}</i><i v-if="b.o.espera" class="espera">{{ b.o.espera }} en espera</i></span>
        </button>
      </div>
    </div>

    <!-- Móvil: lista por días -->
    <div class="horario-lista">
      <p v-if="!conBloques.length" class="nota">No hay ningún grupo con día y hora.</p>
      <section v-for="d in conBloques" :key="d.n" class="tarjeta horario-lista-dia" :class="{ hoy: d.n === hoy }">
        <h2>{{ d.nombre }} <small v-if="d.n === hoy">(hoy)</small></h2>
        <ul>
          <li v-for="b in ordenados(d)" :key="b.id">
            <button type="button" class="horario-fila" :class="'color-' + b.color" @click="elegido = b">
              <span class="horario-fila-hora"><b>{{ hhmm(b.inicio) }}</b><small>{{ hhmm(b.fin) }}</small></span>
              <span class="horario-fila-texto"><b>{{ b.taller }}</b><span>{{ b.grupoTexto }}<template v-if="b.sala"> · {{ b.sala }}</template><template v-if="b.monitor"> · {{ b.monitor }}</template></span></span>
              <span class="horario-plazas"><i :class="!b.o.lleno ? 'libre' : 'completo'">{{ plazas(b.o) }}</i></span>
            </button>
          </li>
        </ul>
      </section>
    </div>

    <Dialogo :abierto="!!elegido" :titulo="elegido ? elegido.taller : ''" @cerrar="elegido = null">
      <template v-if="elegido">
        <p class="detalle-grupo-sub" :class="'color-' + elegido.color"><i></i> {{ elegido.grupoTexto }}<template v-if="elegido.periodo"> · {{ elegido.periodo }}</template></p>
        <dl class="detalle-grupo">
          <div><dt>Cuándo</dt><dd>{{ elegido.dias }}<br>de {{ hhmm(elegido.inicio) }} a {{ hhmm(elegido.fin) }}</dd></div>
          <div><dt>Dónde</dt><dd>{{ elegido.sala || 'Sin sala' }}</dd></div>
          <div><dt>{{ elegido.monitor && elegido.monitor.includes(' y ') ? 'Monitores' : 'Monitor' }}</dt><dd>{{ elegido.monitor || 'Sin monitor' }}</dd></div>
          <div><dt>Precio</dt><dd>{{ elegido.precio ? euros(elegido.precio) : 'Gratis' }}</dd></div>
          <div class="detalle-grupo-plazas"><dt>Plazas</dt><dd>
            <b>{{ elegido.o.dentro }}</b><template v-if="!elegido.o.sinLimite"> de {{ elegido.o.aforo }}</template>
            <span v-if="!elegido.o.sinLimite" class="barra-progreso" :class="{ llena: elegido.o.lleno }"><i :style="{ width: (elegido.o.aforo ? Math.min(100, Math.round(elegido.o.dentro / elegido.o.aforo * 100)) : 0) + '%' }"></i></span>
            <span class="horario-plazas"><i :class="!elegido.o.lleno ? 'libre' : 'completo'">{{ plazas(elegido.o) }}</i><i v-if="elegido.o.espera" class="espera">{{ elegido.o.espera }} en espera</i><i v-if="elegido.o.sinPagar" class="completo">{{ elegido.o.sinPagar }} sin pagar</i></span>
          </dd></div>
        </dl>
        <p v-if="elegido.nota" class="nota">«{{ elegido.nota }}»</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="elegido = null">Cerrar</button>
        <button class="boton boton-principal" @click="abrirGrupo(elegido.id)"><Icono nombre="persona" :tam="18" /> Ver los alumnos</button>
      </template>
    </Dialogo>

    <section v-if="semana.sinHorario.length" class="tarjeta">
      <h2>Sin día u hora claros <small>({{ semana.sinHorario.length }})</small></h2>
      <p class="nota">No se ha entendido el día o la hora de estos grupos. Entra y corrígelos para que salgan en el horario.</p>
      <ul class="lista-simple">
        <li v-for="g in semana.sinHorario" :key="g.id"><button class="fila-enlace" @click="ir('grupo/' + g.id)"><span class="fila-enlace-texto"><b>{{ g.taller }}</b><span>{{ g.grupoTexto }} · {{ g.dias || 'sin días' }} {{ g.hora_inicio || '' }}</span></span><Icono nombre="flecha" /></button></li>
      </ul>
    </section>
  </div>`,
};
