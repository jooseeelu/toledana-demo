// Talleres: lista de talleres con cuántas personas hay, plazas libres y quién no ha pagado.
// El buscador encuentra talleres (por nombre, monitor, días o sala) y personas apuntadas en cualquier taller.
import { computed, reactive, ref } from "vue";
import { store, ocupacionTaller, talleresVivos, monitoresDeTaller, buscarTalleres, buscarAlumnos, revisarTaller, guardarTaller, ESTADO_INSCRIPCION,
  cuatrimestre, cuatrimestreElegido, cuatrimestreEnCursoAhora, cuatrimestresConGrupos, siguienteCuatrimestre, planSiguienteCuatrimestre, prepararCuatrimestre } from "../store.js";
import { puede } from "../api.js";
import { claveCuatrimestre, nombreCuatrimestre } from "../periodos.js";
import { ir } from "../router.js";
import { num, plural } from "../util.js";
import { Icono, Dialogo } from "../ui.js";
import HorarioTalleres from "./HorarioTalleres.js";

export default {
  components: { Icono, Dialogo, HorarioTalleres },
  setup() {
    const texto = ref("");
    // Cómo se ven: «lista» (tarjetas de talleres) o «horario» (la semana). Se recuerda mientras dure la sesión.
    const vista = ref(sessionStorage.getItem("vista-talleres") === "horario" ? "horario" : "lista");
    const cambiarVista = (v) => { vista.value = v; sessionStorage.setItem("vista-talleres", v); };
    const filas = computed(() => buscarTalleres(talleresVivos.value, texto.value).map((t) => ({ ...t, o: ocupacionTaller(t), monitores: monitoresDeTaller(t) })));
    const alumnos = computed(() => buscarAlumnos(texto.value));
    const todos = computed(() => talleresVivos.value.map((t) => ocupacionTaller(t)));
    const totales = computed(() => todos.value.reduce((r, o) => ({ dentro: r.dentro + o.dentro, libres: r.libres + o.libres, sinPagar: r.sinPagar + o.sinPagar, espera: r.espera + o.espera }), { dentro: 0, libres: 0, sinPagar: 0, espera: 0 }));
    const periodo = computed(() => nombreCuatrimestre(cuatrimestre.value));
    // --- Cuatrimestres: ver otro y preparar el siguiente ---
    const claveEnCurso = computed(() => claveCuatrimestre(cuatrimestreEnCursoAhora.value));
    const claveVista = computed(() => claveCuatrimestre(cuatrimestre.value));
    const claveSiguiente = computed(() => claveCuatrimestre(siguienteCuatrimestre.value));
    const opcionesCuatri = computed(() => cuatrimestresConGrupos.value.map((c) => {
      const k = claveCuatrimestre(c);
      return { clave: k, texto: nombreCuatrimestre(c), marca: k === claveEnCurso.value ? "en curso" : k === claveSiguiente.value ? "el siguiente" : "" };
    }));
    const elegirCuatri = (k) => { cuatrimestreElegido.value = k === claveEnCurso.value ? "" : k; };
    const siguientePreparado = computed(() => cuatrimestresConGrupos.value.some((c) => claveCuatrimestre(c) === claveSiguiente.value));
    const nombreSiguiente = computed(() => nombreCuatrimestre(siguienteCuatrimestre.value));
    // En octubre empieza un curso nuevo: la lista de espera no se pasa (Vanesa: «se empieza de nuevo en octubre»)
    const empiezaCurso = computed(() => siguienteCuatrimestre.value.primero);
    const prep = reactive({ abierto: false, alumnos: true, espera: true });
    // En octubre (curso nuevo) los alumnos no pasan solos: se apuntan el día de la renovación desde «Del curso pasado»
    // en cada grupo (Vanesa, 13/12/2026). En febrero, sí: es el mismo curso.
    const abrirPreparar = () => Object.assign(prep, { abierto: true, alumnos: !empiezaCurso.value, espera: !empiezaCurso.value });
    const plan = computed(() => (prep.abierto ? planSiguienteCuatrimestre({ alumnos: prep.alumnos, espera: prep.espera }) : null));
    const cuentaPlan = computed(() => {
      const p = plan.value;
      if (!p) return null;
      return { grupos: p.grupos.length, yaEstaban: p.yaEstaban, alumnos: p.inscripciones.filter((i) => i.estado !== "lista_espera").length, espera: p.inscripciones.filter((i) => i.estado === "lista_espera").length };
    });
    const preparar = () => { prepararCuatrimestre({ alumnos: prep.alumnos, espera: prep.espera }); prep.abierto = false; };
    const pct = (o) => (o.aforo ? Math.min(100, Math.round((o.dentro / o.aforo) * 100)) : 0) + "%";

    // --- Taller nuevo ---
    const nuevo = reactive({ abierto: false, modelo: { nombre: "", nota: "" }, errores: {} });
    const abrirNuevo = () => Object.assign(nuevo, { abierto: true, modelo: { nombre: "", nota: "" }, errores: {} });
    const crear = () => {
      const { errores, datos } = revisarTaller(nuevo.modelo);
      nuevo.errores = errores;
      if (Object.keys(errores).length) return;
      const id = guardarTaller(null, datos);
      nuevo.abierto = false;
      ir("taller/" + id);
    };

    return { puede, claveVista, opcionesCuatri, elegirCuatri, siguientePreparado, nombreSiguiente, empiezaCurso, prep, abrirPreparar, cuentaPlan, preparar, claveEnCurso, vista, cambiarVista, texto, filas, alumnos, totales, periodo, pct, nuevo, abrirNuevo, crear, ir, num, plural, ESTADO_INSCRIPCION, talleresVivos };
  },
  template: `<section class="pantalla" :class="{ 'pantalla-ancha': vista === 'horario' }">
    <header class="cabecera-pantalla">
      <div>
        <h1>Talleres</h1>
        <p class="subtitulo">{{ periodo }}</p>
      </div>
      <div class="acciones-lista">
        <button v-if="puede('monitores')" class="boton boton-secundario" @click="ir('monitores')"><Icono nombre="persona" :tam="18" /> Monitores</button>
        <button v-if="puede('talleres')" class="boton boton-principal" @click="abrirNuevo"><Icono nombre="mas" :tam="18" /> Nuevo taller</button>
      </div>
    </header>

    <div v-if="opcionesCuatri.length > 1 || !siguientePreparado" class="cuatrimestres">
      <div v-if="opcionesCuatri.length > 1" class="chips-elegir" role="group" aria-label="Qué cuatrimestre ver">
        <button v-for="c in opcionesCuatri" :key="c.clave" type="button" class="chip-elegir" :class="{ elegido: c.clave === claveVista }" :aria-pressed="c.clave === claveVista" @click="elegirCuatri(c.clave)">
          {{ c.texto }}<small v-if="c.marca"> · {{ c.marca }}</small>
        </button>
      </div>
      <button v-if="!siguientePreparado && puede('talleres')" type="button" class="boton boton-secundario" @click="abrirPreparar"><Icono nombre="calendario" :tam="18" /> Preparar {{ nombreSiguiente }}</button>
    </div>
    <p v-if="claveVista !== claveEnCurso" class="nota nota-cuatrimestre"><Icono nombre="info" :tam="18" /><span>Estás viendo <b>{{ periodo }}</b>, que no es el cuatrimestre en curso. Lo que cambies aquí es de ese cuatrimestre.</span></p>

    <div v-if="vista !== 'horario'" class="cifras cifras-tres">
      <div class="cifra cifra-fija"><span class="cifra-titulo">Personas apuntadas</span><b>{{ num(totales.dentro) }}</b><span class="cifra-pie">en {{ talleresVivos.length }} talleres</span></div>
      <div class="cifra cifra-fija"><span class="cifra-titulo">Plazas libres</span><b class="texto-ok">{{ num(totales.libres) }}</b><span class="cifra-pie">{{ plural(totales.espera, 'persona', 'personas') }} en lista de espera</span></div>
      <div class="cifra cifra-fija cifra-alerta"><span class="cifra-titulo">Sin pagar</span><b>{{ num(totales.sinPagar) }}</b><span class="cifra-pie"><span class="marca-impago">Sin pagar</span> alumnos pendientes</span></div>
    </div>

    <div class="cambiar-vista" role="group" aria-label="Cómo ver los talleres">
      <button type="button" :class="{ elegido: vista === 'lista' }" :aria-pressed="vista === 'lista'" @click="cambiarVista('lista')"><Icono nombre="talleres" :tam="18" /> Talleres</button>
      <button type="button" :class="{ elegido: vista === 'horario' }" :aria-pressed="vista === 'horario'" @click="cambiarVista('horario')"><Icono nombre="calendario" :tam="18" /> Horario de la semana</button>
    </div>

    <HorarioTalleres v-if="vista === 'horario'" />
    <template v-else>
    <label class="buscador">
      <Icono nombre="buscar" />
      <input v-model="texto" type="search" placeholder="Buscar taller, monitor o persona" aria-label="Buscar en talleres" autocomplete="off" />
    </label>

    <section v-if="alumnos.length" class="tarjeta resultado-personas">
      <h2>Personas <small>({{ alumnos.length }}{{ alumnos.length === 20 ? ' o más' : '' }})</small></h2>
      <ul class="lista-simple">
        <li v-for="a in alumnos" :key="a.id" class="persona-talleres">
          <span class="fila-enlace-texto"><b>{{ a.nombre }}</b><span>Socio nº {{ a.numero }}</span></span>
          <span class="chips">
            <button v-for="g in a.grupos" :key="g.id" class="chip-enlace" :class="{ 'chip-impago': !g.pagado && g.estado !== 'lista_espera', 'chip-espera': g.estado === 'lista_espera' }" @click="ir('grupo/' + g.grupo)">
              {{ g.taller }} · G{{ g.numero }}<template v-if="g.estado === 'lista_espera'"> · en espera</template><template v-else-if="!g.pagado"> · sin pagar</template>
            </button>
          </span>
        </li>
      </ul>
    </section>

    <p v-if="texto.trim().length >= 2 && !filas.length && !alumnos.length" class="nota">No encuentro ningún taller ni ninguna persona apuntada con «{{ texto }}».</p>

    <ul class="rejilla-tarjetas">
      <li v-for="t in filas" :key="t.id">
        <button class="tarjeta-taller" @click="ir('taller/' + t.id)">
          <span class="tarjeta-taller-cab">
            <b>{{ t.nombre }}</b>
            <Icono nombre="flecha" />
          </span>
          <span class="tarjeta-taller-sub">{{ plural(t.o.grupos, 'grupo', 'grupos') }}<template v-if="t.monitores.length"> · {{ t.monitores.join(', ') }}</template></span>
          <span class="ocupacion">
            <span class="ocupacion-texto"><b>{{ t.o.dentro }}</b> {{ t.o.aforo ? 'de ' + t.o.aforo + ' plazas' : 'apuntadas' }}</span>
            <span v-if="t.o.aforo" class="barra-progreso" :class="{ llena: t.o.lleno }"><i :style="{ width: pct(t.o) }"></i></span>
          </span>
          <span class="chips">
            <span v-if="!t.o.grupos" class="estado estado-neutro">Sin grupos todavía</span>
            <span v-else-if="t.o.sinLimite && !t.o.libres" class="estado estado-ok">Sin límite de plazas</span>
            <span v-else class="estado" :class="t.o.libres ? 'estado-ok' : 'estado-neutro'">{{ t.o.libres ? plural(t.o.libres, 'plaza libre', 'plazas libres') : 'Completo' }}</span>
            <span v-if="t.o.espera" class="estado estado-neutro">{{ t.o.espera }} en espera</span>
            <span v-if="t.o.sinPagar" class="estado estado-impago"><Icono nombre="alerta" :tam="18" /> {{ t.o.sinPagar }} sin pagar</span>
          </span>
        </button>
      </li>
    </ul>
    </template>

    <Dialogo :abierto="prep.abierto" :titulo="'Preparar ' + nombreSiguiente" @cerrar="prep.abierto = false">
      <template v-if="cuentaPlan">
        <p>Se copian los grupos de ahora al cuatrimestre siguiente, con los mismos días, hora, sala, plazas, precio y monitores. Los de «todo el curso» siguen como están.</p>
        <label class="casilla"><input type="checkbox" v-model="prep.alumnos" /><span>Pasar también a los alumnos apuntados. Saldrán <b>sin pagar</b> hasta que paguen el cuatrimestre; a quien no siga se le da de baja.</span></label>
        <p v-if="empiezaCurso && !prep.alumnos" class="nota"><b>Día de la renovación:</b> en cada grupo nuevo saldrá la lista «Del curso pasado». Los que vengan ese día se apuntan con un toque, antes que nadie; los que no vengan, después como cualquiera.</p>
        <label class="casilla"><input type="checkbox" v-model="prep.espera" /><span>Pasar la lista de espera, en el mismo orden.<template v-if="empiezaCurso"> (En octubre empieza un curso nuevo y la lista de espera suele empezar de cero.)</template></span></label>
        <ul class="resumen-preparar">
          <li><b>{{ plural(cuentaPlan.grupos, 'grupo', 'grupos') }}</b> nuevos</li>
          <li v-if="prep.alumnos"><b>{{ plural(cuentaPlan.alumnos, 'alumno', 'alumnos') }}</b> pasan</li>
          <li v-if="prep.espera"><b>{{ plural(cuentaPlan.espera, 'persona', 'personas') }}</b> en lista de espera</li>
        </ul>
        <p v-if="cuentaPlan.yaEstaban" class="nota">{{ plural(cuentaPlan.yaEstaban, 'grupo ya estaba copiado', 'grupos ya estaban copiados') }} y no se repite{{ cuentaPlan.yaEstaban === 1 ? '' : 'n' }}.</p>
        <p v-if="!cuentaPlan.grupos" class="nota">No queda ningún grupo por copiar.</p>
        <p class="nota">Lo de este cuatrimestre no cambia: sus alumnos y pagos se quedan como están. Después podrás cambiar cada grupo nuevo (horario, plazas, precio…) o crear otros.</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="prep.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="!cuentaPlan || !cuentaPlan.grupos" @click="preparar"><Icono nombre="check" /> Preparar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="nuevo.abierto" titulo="Nuevo taller" @cerrar="nuevo.abierto = false">
      <div class="formulario">
        <label class="campo">
          <span>Nombre del taller</span>
          <input v-model="nuevo.modelo.nombre" autofocus autocomplete="off" placeholder="Por ejemplo: Pintura" :aria-invalid="!!nuevo.errores.nombre" @keyup.enter="crear" />
          <small v-if="nuevo.errores.nombre" class="texto-error">{{ nuevo.errores.nombre }}</small>
        </label>
        <label class="campo"><span>Nota (opcional)</span><textarea v-model="nuevo.modelo.nota" rows="2" maxlength="1000"></textarea></label>
        <p class="nota">Después podrás añadir sus grupos (días, hora, lugar, plazas, precio y monitor).</p>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="nuevo.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="crear"><Icono nombre="check" /> Crear taller</button>
      </template>
    </Dialogo>
  </section>`,
};
