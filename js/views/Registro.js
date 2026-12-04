// Registro de acciones: quién entró, quién imprimió, quién anuló un pago… Solo se puede leer.
import { onMounted, ref } from "vue";
import { sesion } from "../api.js";
import { cargarRegistro } from "../sync.js";
import { ZONA } from "../util.js";
import { Icono } from "../ui.js";

const cuando = (iso) => new Date(String(iso).replace(" ", "T")).toLocaleString("es-ES", { timeZone: ZONA, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default {
  components: { Icono },
  setup() {
    const filas = ref([]), cargando = ref(true), error = ref("");
    const enServidor = sesion.modo === "servidor";
    onMounted(async () => {
      if (!enServidor) { cargando.value = false; return; }
      try { filas.value = await cargarRegistro(150); } catch (e) { error.value = e.message; } finally { cargando.value = false; }
    });
    return { filas, cargando, error, enServidor, cuando };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla"><h1>Registro de acciones</h1></header>
    <p class="nota">Las acciones delicadas quedan anotadas: entradas, imprimir, borrar, anular pagos y cambios de acceso. Nadie puede borrarlas.</p>
    <div v-if="!enServidor" class="vacio"><Icono nombre="info" :tam="40" /><p>En la demostración no se anota nada.</p></div>
    <p v-else-if="cargando" class="nota">Cargando…</p>
    <p v-else-if="error" class="texto-error">{{ error }}</p>
    <table v-else class="tabla tarjeta">
      <thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th></tr></thead>
      <tbody>
        <tr v-for="a in filas" :key="a.id">
          <td data-titulo="Cuándo">{{ cuando(a.created) }}</td>
          <td data-titulo="Quién">{{ a.nombre }}</td>
          <td data-titulo="Qué"><b>{{ a.accion }}</b><template v-if="a.detalle"><br><small>{{ a.detalle }}</small></template></td>
        </tr>
      </tbody>
    </table>
  </section>`,
};
