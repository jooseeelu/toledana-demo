// Pantalla de acceso: correo y contraseña, con letra grande y un único botón.
import { reactive, ref } from "vue";
import { sesion, entrar, esPrueba, esPrivado } from "../api.js";
import { Icono, Marca } from "../ui.js";

export default {
  components: { Icono, Marca },
  setup() {
    const f = reactive({ email: "", clave: "", ver: false, error: "", enviando: false, mayusculas: false });
    const campoClave = ref(null);
    // Mostrar u ocultar sin perder el sitio: el cursor se queda donde estaba y el teclado del móvil no se cierra.
    const alternarVer = () => {
      const c = campoClave.value, ini = c?.selectionStart, fin = c?.selectionEnd;
      f.ver = !f.ver;
      requestAnimationFrame(() => { if (!c) return; c.focus(); if (ini !== null && ini !== undefined) c.setSelectionRange(ini, fin); });
    };
    const mirarMayusculas = (e) => { if (e.getModifierState) f.mayusculas = e.getModifierState("CapsLock"); };
    const enviar = async () => {
      f.ver = false; // al enviar, se vuelve a ocultar
      if (!f.email.trim() || !f.clave) { f.error = "Escribe tu correo y tu contraseña."; return; }
      f.enviando = true; f.error = "";
      try {
        await entrar(f.email, f.clave);
        f.clave = ""; // la app ve la sesión nueva y carga los datos (app.js)
      } catch (e) {
        f.error = e.message;
      } finally {
        f.enviando = false;
      }
    };
    return { f, enviar, sesion, esPrueba, esPrivado, campoClave, alternarVer, mirarMayusculas };
  },
  template: `<main class="entrar" id="contenido">
    <form class="entrar-caja" @submit.prevent="enviar" novalidate>
      <div class="entrar-marca"><Marca :tam="64" /><span><b>La Toledana</b><small>Asociación de Vecinos</small></span></div>
      <h1>Entrar</h1>
      <p v-if="esPrueba()" class="aviso-fijo aviso-peque"><Icono nombre="info" /> <span>Versión de pruebas: solo datos inventados.</span></p>
      <p v-if="esPrivado()" class="aviso-fijo aviso-peque aviso-privado"><Icono nombre="candado" /> <span><b>Copia privada con datos reales</b>, solo en este ordenador.</span></p>
      <label class="campo">
        <span>Correo</span>
        <input v-model="f.email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" spellcheck="false" required />
      </label>
      <div class="campo">
        <label for="entrar-clave">Contraseña</label>
        <div class="campo-clave">
          <input id="entrar-clave" ref="campoClave" v-model="f.clave" :type="f.ver ? 'text' : 'password'" autocomplete="current-password"
            autocapitalize="off" autocorrect="off" spellcheck="false" required @keydown="mirarMayusculas" @keyup="mirarMayusculas" @blur="f.mayusculas = false" />
          <button type="button" class="boton-ver-clave" @mousedown.prevent @click="alternarVer" :aria-pressed="f.ver" aria-controls="entrar-clave"
            :title="f.ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña'" :aria-label="f.ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña'">
            <Icono :nombre="f.ver ? 'ojo-tachado' : 'ojo'" :tam="18" />
          </button>
        </div>
        <small v-if="f.mayusculas" class="aviso-mayusculas" role="status"><Icono nombre="alerta" :tam="18" /> Las mayúsculas están activadas</small>
      </div>
      <p v-if="f.error" class="texto-error" role="alert">{{ f.error }}</p>
      <button class="boton boton-principal boton-enorme" type="submit" :disabled="f.enviando">
        <Icono nombre="candado" :tam="18" /> {{ f.enviando ? 'Entrando…' : 'Entrar' }}
      </button>
      <p class="nota">¿Has olvidado la contraseña? Pídele a la otra persona que gestiona la asociación que te ponga una nueva.</p>
    </form>
  </main>`,
};
