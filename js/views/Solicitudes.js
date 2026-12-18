// Solicitudes para hacerse socio que llegan desde la web pública. No crean nada solas: el administrador las revisa,
// da de alta a la familia (con los datos ya puestos) o las descarta. Las descartadas se pueden recuperar 30 días.
import { computed, ref } from "vue";
import { store, solicitudesNuevas, cambiarSolicitud, familiaDeTelefono } from "../store.js";
import { ir } from "../router.js";
import { fechaCorta, plural } from "../util.js";
import { Icono } from "../ui.js";

export default {
  components: { Icono },
  setup() {
    const viendo = ref("nueva");
    const lista = computed(() => store.solicitudes.filter((s) => s.estado === viendo.value)
      .sort((a, b) => String(b.created).localeCompare(String(a.created)))
      .map((s) => ({ ...s, ya: familiaDeTelefono(s.telefono) })));
    const cuantas = (estado) => store.solicitudes.filter((s) => s.estado === estado).length;
    const VISTAS = [["nueva", "Nuevas"], ["alta", "Atendidas"], ["descartada", "Descartadas"]];
    return { viendo, lista, cuantas, VISTAS, solicitudesNuevas, cambiarSolicitud, ir, fechaCorta, plural };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla"><h1>Solicitudes de la web</h1></header>
    <p class="nota">Quien pide hacerse socio desde la web aparece aquí. Llámale y, si sigue adelante, dale de alta. Las nuevas se eliminan solas a los 90 días; las atendidas y descartadas, a los 30.</p>

    <div class="opciones-grandes selector-vista" role="group" aria-label="Qué ver">
      <button v-for="[v, texto] in VISTAS" :key="v" type="button" class="opcion" :class="{ elegida: viendo === v }" :aria-pressed="viendo === v" @click="viendo = v"><b>{{ texto }}</b><small>{{ cuantas(v) }}</small></button>
    </div>

    <div v-if="!lista.length" class="vacio"><Icono nombre="check" :tam="40" /><p>No hay ninguna.</p></div>
    <section v-else class="tarjeta">
      <ul class="lista-simple">
        <li v-for="s in lista" :key="s.id" class="fila-revision">
          <span class="fila-enlace-texto">
            <b>{{ s.nombre }} {{ s.apellidos }}</b>
            <span><a :href="'tel:' + s.telefono">{{ s.telefono }}</a><template v-if="s.correo"> · {{ s.correo }}</template></span>
            <span>{{ s.direccion }} · {{ plural(s.personas, 'persona', 'personas') }}<template v-if="s.ya_socio"> · dice que ya ha habido socios en casa</template></span>
            <span v-if="s.comentario">«{{ s.comentario }}»</span>
            <span v-if="s.ya" class="resolucion"><Icono nombre="alerta" :tam="16" /> Ese teléfono ya es de la familia nº {{ s.ya.numero }}</span>
            <span>Enviada el {{ fechaCorta(String(s.created).slice(0, 10)) }}</span>
          </span>
          <span class="fila-revision-botones">
            <button v-if="s.ya" class="boton boton-secundario" @click="ir('familia/' + s.ya.id)"><Icono nombre="socios" /> Abrir ficha</button>
            <template v-if="s.estado === 'nueva'">
              <button class="boton boton-principal" @click="ir('nueva-familia/' + s.id)"><Icono nombre="check" /> Dar de alta</button>
              <button v-if="s.ya" class="boton boton-secundario" @click="cambiarSolicitud(s.id, 'alta')">Ya está atendida</button>
              <button class="boton boton-texto" @click="cambiarSolicitud(s.id, 'descartada')"><Icono nombre="papelera" /> Descartar</button>
            </template>
            <button v-else class="boton boton-texto" @click="cambiarSolicitud(s.id, 'nueva')"><Icono nombre="reiniciar" /> Volver a nuevas</button>
          </span>
        </li>
      </ul>
    </section>
  </section>`,
};
