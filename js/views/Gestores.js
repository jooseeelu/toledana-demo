// Personas con acceso a la aplicación. No se borran: se les quita el acceso (y se puede devolver).
// El servidor impide quitar el acceso a la última persona activa y exige contraseñas de 10 o más caracteres.
import { computed, onMounted, reactive, ref } from "vue";
import { store, avisar } from "../store.js";
import { sesion, claveAleatoria } from "../api.js";
import { cargarGestores, crearGestor, cambiarAcceso, ponerClave, cambiarMiClave } from "../sync.js";
import { fechaCorta } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

const MINIMO = 10;

export default {
  components: { Icono, Dialogo },
  setup() {
    const cargando = ref(true), error = ref("");
    const enServidor = computed(() => sesion.modo === "servidor");
    const yo = computed(() => sesion.usuario?.id);
    const activos = computed(() => store.gestores.filter((g) => g.activo).length);

    onMounted(async () => {
      if (!enServidor.value) { cargando.value = false; return; }
      try { await cargarGestores(); } catch (e) { error.value = e.message; } finally { cargando.value = false; }
    });

    // Un único diálogo con tres usos: alta, contraseña de otra persona, mi contraseña.
    const d = reactive({ abierto: false, tipo: "", gestor: null, nombre: "", email: "", actual: "", clave: "", error: "", enviando: false });
    const titulos = { alta: "Dar acceso a una persona", clave: "Poner una contraseña nueva", mia: "Cambiar mi contraseña" };
    const abrir = (tipo, gestor = null) => Object.assign(d, { abierto: true, tipo, gestor, nombre: "", email: "", actual: "", clave: tipo === "mia" ? "" : claveAleatoria(), error: "", enviando: false });
    const otraClave = () => { d.clave = claveAleatoria(); };

    const guardar = async () => {
      d.error = "";
      if (d.tipo === "alta" && (!d.nombre.trim() || !d.email.trim())) { d.error = "Escribe el nombre y el correo."; return; }
      if (d.tipo === "mia" && !d.actual) { d.error = "Escribe tu contraseña actual."; return; }
      if (d.clave.length < MINIMO) { d.error = `La contraseña tiene que tener al menos ${MINIMO} caracteres.`; return; }
      d.enviando = true;
      try {
        if (d.tipo === "alta") { await crearGestor({ nombre: d.nombre, email: d.email, clave: d.clave }); avisar(`${d.nombre.trim()} ya puede entrar. Dale su contraseña en persona.`); }
        else if (d.tipo === "clave") { await ponerClave(d.gestor.id, d.clave); avisar(`Contraseña nueva puesta a ${d.gestor.name || d.gestor.email}. Dásela en persona.`); }
        else { await cambiarMiClave(d.actual, d.clave); avisar("Tu contraseña ha cambiado."); }
        d.abierto = false;
      } catch (e) {
        d.error = e.message;
      } finally {
        d.enviando = false;
      }
    };

    const confirmar = reactive({ abierto: false, gestor: null, error: "" });
    const pedirQuitar = (g) => Object.assign(confirmar, { abierto: true, gestor: g, error: "" });
    const quitar = async () => {
      try { await cambiarAcceso(confirmar.gestor.id, false); avisar(`${confirmar.gestor.name || confirmar.gestor.email} ya no puede entrar.`); confirmar.abierto = false; }
      catch (e) { confirmar.error = e.message; }
    };
    const devolver = async (g) => {
      try { await cambiarAcceso(g.id, true); avisar(`${g.name || g.email} puede volver a entrar.`); } catch (e) { avisar(e.message, "error"); }
    };

    return { store, cargando, error, enServidor, yo, activos, d, titulos, abrir, otraClave, guardar, confirmar, pedirQuitar, quitar, devolver, fechaCorta, MINIMO };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla">
      <h1>Personas con acceso</h1>
      <button v-if="enServidor" class="boton boton-principal" @click="abrir('alta')"><Icono nombre="mas" /> Dar acceso a alguien</button>
    </header>

    <div v-if="!enServidor" class="vacio">
      <Icono nombre="info" :tam="40" />
      <p>En la demostración no hay personas con acceso. Con el servidor, aquí se da y se quita el acceso.</p>
    </div>
    <p v-else-if="cargando" class="nota">Cargando…</p>
    <p v-else-if="error" class="texto-error">{{ error }}</p>
    <template v-else>
      <ul class="lista-gestores">
        <li v-for="g in store.gestores" :key="g.id" class="tarjeta gestor" :class="{ 'gestor-inactivo': !g.activo }">
          <span class="persona-icono"><Icono nombre="persona" :tam="24" /></span>
          <span class="gestor-datos">
            <b>{{ g.name || '(sin nombre)' }} <span v-if="g.id === yo" class="estado estado-neutro">Tú</span></b>
            <span>{{ g.email }}</span>
            <span v-if="g.activo" class="estado estado-ok"><Icono nombre="check" :tam="18" /> Puede entrar</span>
            <span v-else class="estado estado-impago"><Icono nombre="candado" :tam="18" /> Sin acceso</span>
          </span>
          <span class="gestor-acciones">
            <button v-if="g.id === yo" class="boton boton-secundario" @click="abrir('mia')"><Icono nombre="llave" /> Cambiar mi contraseña</button>
            <template v-else>
              <button class="boton boton-secundario" @click="abrir('clave', g)"><Icono nombre="llave" /> Contraseña nueva</button>
              <button v-if="g.activo" class="boton boton-secundario" :disabled="activos <= 1" @click="pedirQuitar(g)"><Icono nombre="candado" /> Quitar acceso</button>
              <button v-else class="boton boton-secundario" @click="devolver(g)"><Icono nombre="check" /> Devolver acceso</button>
            </template>
          </span>
        </li>
      </ul>
      <p class="nota">Las personas no se borran: se les quita el acceso y se puede devolver. Siempre tiene que quedar al menos una con acceso.</p>
    </template>

    <Dialogo :abierto="d.abierto" :titulo="titulos[d.tipo]" @cerrar="d.abierto = false">
      <form class="formulario" @submit.prevent="guardar" novalidate>
        <template v-if="d.tipo === 'alta'">
          <label class="campo"><span>Nombre</span><input v-model="d.nombre" autocomplete="off" /></label>
          <label class="campo"><span>Correo</span><input v-model="d.email" type="email" inputmode="email" autocapitalize="off" spellcheck="false" autocomplete="off" /></label>
        </template>
        <p v-if="d.tipo === 'clave'" class="dialogo-quien">Para <b>{{ d.gestor?.name || d.gestor?.email }}</b></p>
        <label v-if="d.tipo === 'mia'" class="campo"><span>Contraseña actual</span><input v-model="d.actual" type="password" autocomplete="current-password" /></label>
        <label class="campo">
          <span>{{ d.tipo === 'mia' ? 'Contraseña nueva' : 'Contraseña' }} (al menos {{ MINIMO }} caracteres)</span>
          <span class="campo-clave">
            <input v-model="d.clave" :type="d.tipo === 'mia' ? 'password' : 'text'" autocomplete="new-password" spellcheck="false" autocapitalize="off" />
            <button v-if="d.tipo !== 'mia'" type="button" class="boton boton-texto" @click="otraClave">Otra</button>
          </span>
        </label>
        <p v-if="d.tipo !== 'mia'" class="nota">Apúntala y dásela en persona; no la mandes por WhatsApp ni por correo.</p>
        <p v-if="d.error" class="texto-error" role="alert">{{ d.error }}</p>
      </form>
      <template #pie>
        <button class="boton boton-secundario" @click="d.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="d.enviando" @click="guardar"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="confirmar.abierto" titulo="Quitar el acceso" @cerrar="confirmar.abierto = false">
      <p>¿Quitar el acceso a <b>{{ confirmar.gestor?.name || confirmar.gestor?.email }}</b>? No podrá entrar hasta que se lo devolváis. No se borra nada.</p>
      <p v-if="confirmar.error" class="texto-error" role="alert">{{ confirmar.error }}</p>
      <template #pie>
        <button class="boton boton-secundario" @click="confirmar.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="quitar"><Icono nombre="candado" /> Quitar acceso</button>
      </template>
    </Dialogo>
  </section>`,
};
