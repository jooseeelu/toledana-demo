// Un taller: sus grupos con horario, sala, monitor, plazas y quién falta por pagar.
// Desde aquí se cambia el nombre del taller, se añaden grupos y se borra (si ya no tiene grupos).
import { computed, reactive } from "vue";
import { tallerPorId, gruposDe, ocupacion, ocupacionTaller, nombreGrupo, horario, nombresMonitores, monitoresDeTaller,
  revisarTaller, guardarTaller, borrarTaller, grupoVacio, revisarGrupo, guardarGrupo } from "../store.js";
import { puede } from "../api.js";
import { ir } from "../router.js";
import { euros, plural } from "../util.js";
import { Icono, Dialogo } from "../ui.js";
import { CamposGrupo } from "../formularios.js";
import CobrosTaller from "./CobrosTaller.js";

export default {
  components: { Icono, Dialogo, CamposGrupo, CobrosTaller },
  props: { id: String },
  setup(props) {
    const taller = computed(() => tallerPorId.value.get(props.id));
    const grupos = computed(() => (gruposDe.value.get(props.id) || []).map((g) => ({ ...g, o: ocupacion(g), monitorNombre: nombresMonitores(g), varios: (g.monitores || []).length > 1 })).sort((a, b) => a.numero - b.numero));
    const total = computed(() => (taller.value ? ocupacionTaller(taller.value) : null));
    const idsGrupos = computed(() => grupos.value.map((g) => g.id));
    const monitores = computed(() => (taller.value ? monitoresDeTaller(taller.value) : []));
    const pct = (o) => (o.aforo ? Math.min(100, Math.round((o.dentro / o.aforo) * 100)) : 0) + "%";

    // --- Cambiar el taller ---
    const editar = reactive({ abierto: false, modelo: {}, errores: {}, error: "" });
    const abrirEditar = () => Object.assign(editar, { abierto: true, modelo: { nombre: taller.value.nombre, nota: taller.value.nota || "" }, errores: {}, error: "" });
    const guardar = () => {
      const { errores, datos } = revisarTaller(editar.modelo, props.id);
      editar.errores = errores;
      if (Object.keys(errores).length) return;
      guardarTaller(props.id, datos);
      editar.abierto = false;
    };
    const borrar = () => {
      const r = borrarTaller(props.id);
      if (!r.ok) { editar.error = r.motivo; return; }
      editar.abierto = false;
      ir("talleres");
    };

    // --- Grupo nuevo ---
    const nuevo = reactive({ abierto: false, modelo: {}, errores: {} });
    const abrirNuevo = () => Object.assign(nuevo, { abierto: true, modelo: grupoVacio(props.id), errores: {} });
    const crearGrupo = () => {
      const { errores, datos } = revisarGrupo(nuevo.modelo);
      nuevo.errores = errores;
      if (Object.keys(errores).length) return;
      const id = guardarGrupo(null, datos);
      nuevo.abierto = false;
      ir("grupo/" + id);
    };

    return { puede, idsGrupos, taller, grupos, total, monitores, pct, editar, abrirEditar, guardar, borrar, nuevo, abrirNuevo, crearGrupo, nombreGrupo, horario, ir, euros, plural };
  },
  template: `<section class="pantalla" v-if="taller">
    <button class="boton boton-texto volver" @click="ir('talleres')"><Icono nombre="atras" /> Todos los talleres</button>
    <header class="cabecera-pantalla">
      <div>
        <h1>{{ taller.nombre }}</h1>
        <p class="subtitulo">{{ plural(total.dentro, 'persona apuntada', 'personas apuntadas') }} · {{ total.sinLimite && !total.aforo ? 'sin límite de plazas' : plural(total.libres, 'plaza libre', 'plazas libres') }}</p>
        <p v-if="monitores.length" class="subtitulo">{{ monitores.length > 1 ? 'Monitores' : 'Monitor' }}: {{ monitores.join(', ') }}</p>
        <p v-if="taller.nota" class="nota">{{ taller.nota }}</p>
      </div>
      <div class="acciones-lista">
        <template v-if="puede('talleres')">
          <button class="boton boton-secundario" @click="abrirEditar"><Icono nombre="editar" :tam="18" /> Cambiar</button>
          <button class="boton boton-principal" @click="abrirNuevo"><Icono nombre="mas" :tam="18" /> Nuevo grupo</button>
        </template>
      </div>
    </header>

    <p v-if="!grupos.length" class="nota">Este taller todavía no tiene grupos. <template v-if="puede('talleres')">Pulsa «Nuevo grupo» para añadir el primero.</template></p>

    <CobrosTaller v-if="grupos.length && puede('cuentas')" :key="id" :grupos="idsGrupos" />

    <ul class="rejilla-tarjetas">
      <li v-for="g in grupos" :key="g.id">
        <button class="tarjeta-taller" @click="ir('grupo/' + g.id)">
          <span class="tarjeta-taller-cab"><b>{{ nombreGrupo(g) }}</b><Icono nombre="flecha" /></span>
          <span class="tarjeta-taller-sub">{{ horario(g) }}<template v-if="g.sala"> · {{ g.sala }}</template> · {{ g.precio ? euros(g.precio) : 'Gratis' }}</span>
          <span class="tarjeta-taller-sub">{{ g.monitorNombre ? (g.varios ? 'Monitores: ' : 'Monitor: ') + g.monitorNombre : 'Sin monitor' }}</span>
          <span class="ocupacion">
            <span class="ocupacion-texto"><b>{{ g.o.dentro }}</b> {{ g.o.sinLimite ? 'apuntadas' : 'de ' + g.o.aforo + ' plazas' }}</span>
            <span v-if="!g.o.sinLimite" class="barra-progreso" :class="{ llena: g.o.lleno }"><i :style="{ width: pct(g.o) }"></i></span>
          </span>
          <span class="chips">
            <span v-if="g.o.sinLimite" class="estado estado-ok">Sin límite de plazas</span>
            <span v-else class="estado" :class="g.o.libres ? 'estado-ok' : 'estado-neutro'">{{ g.o.libres ? plural(g.o.libres, 'plaza libre', 'plazas libres') : 'Completo' }}</span>
            <span v-if="g.o.espera" class="estado estado-neutro">{{ g.o.espera }} en espera</span>
            <span v-if="g.o.sinPagar" class="estado estado-impago"><Icono nombre="alerta" :tam="18" /> {{ g.o.sinPagar }} sin pagar</span>
          </span>
        </button>
      </li>
    </ul>

    <Dialogo :abierto="editar.abierto" titulo="Cambiar el taller" @cerrar="editar.abierto = false">
      <div class="formulario">
        <label class="campo">
          <span>Nombre del taller</span>
          <input v-model="editar.modelo.nombre" autocomplete="off" :aria-invalid="!!editar.errores.nombre" />
          <small v-if="editar.errores.nombre" class="texto-error">{{ editar.errores.nombre }}</small>
        </label>
        <label class="campo"><span>Nota (opcional)</span><textarea v-model="editar.modelo.nota" rows="2" maxlength="1000"></textarea></label>
        <p class="nota">Los días, la hora, el lugar, las plazas, el precio y el monitor se cambian en cada grupo.</p>
        <div class="zona-borrar">
          <button class="boton boton-texto texto-error" @click="borrar"><Icono nombre="papelera" :tam="18" /> Borrar este taller</button>
          <p v-if="editar.error" class="texto-error">{{ editar.error }}</p>
        </div>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="editar.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardar"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="nuevo.abierto" titulo="Nuevo grupo" @cerrar="nuevo.abierto = false">
      <p v-if="grupos.length" class="nota">Salen los datos del último grupo de {{ taller.nombre }}; cambia lo que haga falta.</p>
      <CamposGrupo :modelo="nuevo.modelo" :errores="nuevo.errores" />
      <template #pie>
        <button class="boton boton-secundario" @click="nuevo.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="crearGrupo"><Icono nombre="check" /> Crear grupo</button>
      </template>
    </Dialogo>
  </section>
  <section v-else class="pantalla vacio"><p><b>No encuentro ese taller.</b></p><button class="boton boton-secundario" @click="ir('talleres')">Volver a Talleres</button></section>`,
};
