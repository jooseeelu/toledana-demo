// Raíz de la aplicación. En ordenador, menú lateral a la izquierda (como en el portal de prácticas);
// en móvil y tableta, barra de botones abajo, más fácil de alcanzar con el pulgar.
import { DialogoWhatsApp } from "./whatsapp.js";
import { createApp, computed, watch } from "vue";
import { store, pendientes, cargarDemo, enPapelera, avisar, revisionesPendientes, solicitudesNuevas, cuatrimestreElegido } from "./store.js";
import { sesion, iniciar, cerrarSesion, miNombre, esPrueba, esPrivado, puede, miPapel } from "./api.js";
import { NO_PUEDE, NOMBRE_PAPEL } from "./permisos.js";
import { arrancarSync, salir } from "./sync.js";
import { ir } from "./router.js";
import { ruta } from "./router.js";
import { Icono, Marca, Avisos } from "./ui.js";
import Inicio from "./views/Inicio.js";
import Socios from "./views/Socios.js";
import Familia from "./views/Familia.js";
import Talleres from "./views/Talleres.js";
import Taller from "./views/Taller.js";
import Grupo from "./views/Grupo.js";
import Visitas from "./views/Visitas.js";
import Visita from "./views/Visita.js";
import Excursiones from "./views/Excursiones.js";
import Etiquetas from "./views/Etiquetas.js";
import Ajustes from "./views/Ajustes.js";
import Papelera from "./views/Papelera.js";
import Revisiones from "./views/Revisiones.js";
import Solicitudes from "./views/Solicitudes.js";
import Gestores from "./views/Gestores.js";
import Registro from "./views/Registro.js";
import Entrar from "./views/Entrar.js";
import FamiliaNueva from "./views/FamiliaNueva.js";
import Monitores from "./views/Monitores.js";
import Monitor from "./views/Monitor.js";

// Pantalla para quien no tiene permiso (el servidor tampoco le daría los datos).
const NoPermitido = {
  components: { Icono },
  props: { cosa: String },
  setup() { return { NO_PUEDE, ir }; },
  template: `<section class="pantalla vacio"><Icono nombre="candado" :tam="40" /><p><b>{{ NO_PUEDE[cosa] }}</b></p><button class="boton boton-secundario" @click="ir('inicio')">Ir al inicio</button></section>`,
};
// Pantallas que necesitan un papel (ver permisos.js)
const PERMISO_DE = { monitores: "monitores", monitor: "monitores", papelera: "papelera", registro: "registro", solicitudes: "socios", "nueva-familia": "socios",
  talleres: "general", taller: "general", grupo: "general", etiquetas: "general", revisiones: "general", visitas: "visitas", visita: "visitas", excursiones: "excursiones", excursion: "excursiones" };

const VISTAS = { inicio: Inicio, socios: Socios, familia: Familia, talleres: Talleres, taller: Taller, grupo: Grupo, visitas: Visitas, visita: Visita, excursiones: Excursiones, excursion: Visita, etiquetas: Etiquetas, ajustes: Ajustes, "nueva-familia": FamiliaNueva, papelera: Papelera, revisiones: Revisiones, solicitudes: Solicitudes, gestores: Gestores, registro: Registro, monitores: Monitores, monitor: Monitor };

const MENU = [
  { ruta: "inicio", texto: "Inicio", icono: "inicio", permiso: "general" },
  { ruta: "socios", texto: "Socios", icono: "socios", tambien: ["familia", "nueva-familia"] },
  { ruta: "talleres", texto: "Talleres", icono: "talleres", tambien: ["taller", "grupo"], abajo: ["monitores", "monitor"], permiso: "general" },
  // En el móvil no cabe en la barra de abajo: se llega desde Talleres.
  { ruta: "monitores", texto: "Monitores", icono: "persona", tambien: ["monitor"], soloLateral: true, permiso: "monitores" },
  { ruta: "visitas", texto: "Visitas", icono: "visitas", tambien: ["visita"], abajo: ["excursiones", "excursion"], permiso: "visitas" },
  // En el móvil se llega desde Visitas (salvo quien solo lleva excursiones, que la tiene abajo).
  { ruta: "excursiones", texto: "Excursiones", icono: "excursion", tambien: ["excursion"], soloLateral: true, permiso: "excursiones" },
  { ruta: "etiquetas", texto: "Imprimir etiquetas", corto: "Etiquetas", icono: "imprimir", permiso: "general" },
];

const CONFIGURACION = [
  { ruta: "ajustes", texto: "Ajustes", icono: "ajustes" },
  { ruta: "solicitudes", texto: "Solicitudes de la web", icono: "socios", permiso: "socios" },
  { ruta: "revisiones", texto: "Revisar importación", icono: "alerta", siHay: true, permiso: "general" },
  { ruta: "papelera", texto: "Papelera", icono: "papelera", permiso: "papelera" },
  { ruta: "gestores", texto: "Personas con acceso", icono: "gestores", servidor: true },
  { ruta: "registro", texto: "Registro de acciones", icono: "registro", servidor: true, permiso: "registro" },
];

const App = {
  components: { Icono, Marca, Avisos, Entrar, DialogoWhatsApp },
  setup() {
    const permisoVista = computed(() => PERMISO_DE[ruta.value.nombre] || "");
    // Quien solo lleva excursiones empieza en Excursiones (el Inicio es de talleres, cuotas y visitas).
    const vista = computed(() => (permisoVista.value && !puede(permisoVista.value) ? NoPermitido
      : ruta.value.nombre === "inicio" && !puede("general") ? Excursiones : VISTAS[ruta.value.nombre] || (puede("general") ? Inicio : Excursiones)));
    const propsVista = computed(() => (vista.value === NoPermitido ? { cosa: permisoVista.value } : ruta.value.id ? { id: ruta.value.id } : {}));
    const menu = computed(() => MENU.filter((m) => !m.permiso || puede(m.permiso)));
    const papel = computed(() => NOMBRE_PAPEL[miPapel()] || "");
    // El cuatrimestre elegido en Talleres solo vale allí: al salir, todo vuelve al que está en curso.
    const DE_TALLERES = ["talleres", "taller", "grupo", "monitores", "monitor"];
    watch(() => ruta.value.nombre, (n) => { if (!DE_TALLERES.includes(n)) cuatrimestreElegido.value = ""; });
    const marcado = (m) => m.ruta === ruta.value.nombre || (m.tambien || []).includes(ruta.value.nombre);
    const configuracion = computed(() => CONFIGURACION.filter((m) => (!m.servidor || store.modo === "servidor") && (!m.siHay || store.revisiones.length) && (!m.permiso || puede(m.permiso))));
    const pideEntrar = computed(() => store.modo === "servidor" && !sesion.usuario);
    const cargandoDatos = computed(() => store.modo === "cargando");
    const franja = computed(() => (store.modo === "demo" ? "Demostración con datos inventados. No se guarda nada." : store.modo === "servidor" && esPrivado() ? "Copia privada con datos reales, solo en este ordenador. No la compartas." : store.modo === "servidor" && esPrueba() ? "Versión de pruebas: solo datos inventados." : ""));
    const dentro = async () => { store.modo = "cargando"; await arrancarConServidor(); ir(puede("general") ? "inicio" : "excursiones"); };
    // Al entrar, la pantalla de acceso desaparece en cuanto hay sesión (y ya no puede avisar):
    // por eso se vigila la sesión aquí. Al arrancar con una sesión guardada, store.modo aún es «cargando»
    // y la carga la hace el arranque de abajo, no esto.
    watch(() => sesion.usuario?.id, (id, antes) => { if (id && !antes && store.modo === "servidor") dentro(); });
    const MENU_ABAJO = computed(() => menu.value.filter((m) => !m.soloLateral || (m.ruta === "excursiones" && !puede("visitas"))));
    const marcadoAbajo = (m) => marcado(m) || (m.abajo || []).includes(ruta.value.nombre);
    return { menu, papel, propsVista, MENU_ABAJO, marcadoAbajo, store, sesion, ruta, vista, MENU, marcado, pendientes, configuracion, revisionesPendientes, solicitudesNuevas, pideEntrar, cargandoDatos, franja, dentro, salir, miNombre, enPapelera };
  },
  template: `
    <Entrar v-if="pideEntrar" />
    <template v-else>
    <a class="saltar" href="#contenido">Saltar al contenido</a>
    <div class="armazon">
      <aside class="lateral">
        <a class="logo" href="#/inicio" aria-label="La Toledana, ir al inicio">
          <Marca :tam="48" />
          <span><b>La Toledana</b><small>Asociación de Vecinos</small></span>
        </a>
        <nav class="menu-lateral" aria-label="Menú principal">
          <a v-for="m in menu" :key="m.ruta" :href="'#/' + m.ruta" :class="{ activo: marcado(m) }" :aria-current="marcado(m) ? 'page' : null">
            <Icono :nombre="m.icono" :tam="26" /><span>{{ m.texto }}</span>
            <span v-if="m.ruta === 'etiquetas' && pendientes.length" class="contador contador-menu" :aria-label="pendientes.length + ' pendientes'">{{ pendientes.length }}</span>
          </a>
          <span class="menu-separador">Configuración</span>
          <a v-for="m in configuracion" :key="m.ruta" :href="'#/' + m.ruta" :class="{ activo: marcado(m) }" :aria-current="marcado(m) ? 'page' : null">
            <Icono :nombre="m.icono" :tam="26" /><span>{{ m.texto }}</span>
            <span v-if="m.ruta === 'papelera' && enPapelera.length" class="contador contador-menu contador-suave">{{ enPapelera.length }}</span>
            <span v-if="m.ruta === 'solicitudes' && solicitudesNuevas.length" class="contador contador-menu" :aria-label="solicitudesNuevas.length + ' nuevas'">{{ solicitudesNuevas.length }}</span>
            <span v-if="m.ruta === 'revisiones' && revisionesPendientes.length" class="contador contador-menu" :aria-label="revisionesPendientes.length + ' por revisar'">{{ revisionesPendientes.length }}</span>
          </a>
        </nav>
        <div v-if="store.modo === 'demo'" class="lateral-pie">
          <b><Icono nombre="info" :tam="18" /> Demostración</b>
          <span>Datos inventados. No se guarda nada.</span>
          <a href="#/ajustes">Viendo como: <b>{{ papel }}</b></a>
        </div>
        <div v-else-if="sesion.usuario" class="lateral-pie lateral-sesion">
          <span class="estado-guardado" :class="{ 'con-error': sesion.errorGuardado }" role="status">
            <template v-if="sesion.errorGuardado"><Icono nombre="alerta" :tam="18" /> Sin guardar</template>
            <template v-else-if="sesion.guardando"><Icono nombre="reiniciar" :tam="18" /> Guardando…</template>
            <template v-else><Icono nombre="check" :tam="18" /> Todo guardado</template>
          </span>
          <span><Icono nombre="persona" :tam="18" /> {{ miNombre() }}<template v-if="papel"> · {{ papel }}</template></span>
          <span v-if="franja"><Icono nombre="info" :tam="18" /> {{ franja }}</span>
          <button class="boton boton-texto" @click="salir"><Icono nombre="salir" /> Salir</button>
        </div>
      </aside>

      <div class="principal">
        <header class="barra-movil">
          <a class="logo" href="#/inicio" aria-label="La Toledana, ir al inicio">
            <Marca :tam="42" />
            <span><b>La Toledana</b><small>Asociación de Vecinos</small></span>
          </a>
          <a class="boton-icono" href="#/ajustes" aria-label="Ajustes"><Icono nombre="ajustes" :tam="26" /></a>
        </header>
        <div v-if="franja" class="franja-demo" role="note">
          <Icono nombre="info" :tam="20" /> {{ franja }}
        </div>
        <main id="contenido">
          <p v-if="cargandoDatos" class="cargando-datos" role="status">Cargando los datos…</p>
          <component v-else :is="vista" :key="ruta.nombre + '/' + ruta.id" v-bind="propsVista" />
        </main>
      </div>
    </div>

    <nav class="menu-abajo" aria-label="Menú principal">
      <a v-for="m in MENU_ABAJO" :key="m.ruta" :href="'#/' + m.ruta" :class="{ activo: marcadoAbajo(m) }" :aria-current="marcadoAbajo(m) ? 'page' : null">
        <span class="menu-abajo-icono"><Icono :nombre="m.icono" :tam="26" /><span v-if="m.ruta === 'etiquetas' && pendientes.length" class="contador contador-peque">{{ pendientes.length }}</span></span>
        <span>{{ m.corto || m.texto }}</span>
      </a>
    </nav>
    <DialogoWhatsApp />
    </template>
    <Avisos />
  `,
};

async function arrancarConServidor() {
  try {
    await arrancarSync();
    store.modo = "servidor";
  } catch (e) {
    store.modo = "servidor";
    if (sesion.usuario) cerrarSesion(); // sin datos no se puede trabajar: vuelve a la pantalla de acceso
    avisar(`No se pudieron cargar los datos: ${e.message}`, "error");
  }
}

// Al arrancar: si hay servidor, se trabaja con él (con inicio de sesión); si no, demostración con datos inventados.
createApp(App).mount("#app");
await iniciar();
if (sesion.modo === "demo") {
  cargarDemo();
  store.modo = "demo";
} else if (sesion.usuario) {
  await arrancarConServidor();
} else {
  store.modo = "servidor";
}
