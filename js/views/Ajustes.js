// Ajustes: lo que la asociación aún tiene que confirmar se deja aquí, para cambiarlo sin tocar el programa.
import { computed } from "vue";
import { store, ANIO, avisar, familiasVivas, enPapelera, cargarDatosDePrueba, revisionesPendientes, solicitudesNuevas } from "../store.js";
import { sesion, esPrueba, miNombre, puede, miPapel } from "../api.js";
import { PAPELES, NOMBRE_PAPEL, AYUDA_PAPEL } from "../permisos.js";
import { salir } from "../sync.js";
import { num, euros } from "../util.js";
import { Icono } from "../ui.js";
import { PLANTILLAS, textoPlantilla, cambiarPlantilla } from "../whatsapp.js";

export default {
  components: { Icono },
  setup() {
    const a = store.ajustes;
    const activosAhora = computed(() => familiasVivas.value.filter((f) => !f.baja && (f.pagado_hasta || 0) >= ANIO).length);
    const cambiarCuota = (e) => {
      const v = Number(String(e.target.value).replace(",", "."));
      if (v > 0 && v < 100) { a.cuota = v; avisar(`Cuota cambiada a ${euros(v)}. Los pagos anteriores conservan su importe.`); }
      else e.target.value = a.cuota;
    };
    const conServidor = computed(() => store.modo === "servidor");
    const puedeCargarPrueba = computed(() => conServidor.value && esPrueba());
    const cambiada = (p) => !!(a.mensajes || {})[p.clave];
    const guardarPlantilla = (p, e) => { cambiarPlantilla(p.clave, e.target.value); e.target.value = textoPlantilla(p.clave); avisar("Mensaje guardado."); };
    const volverPlantilla = (p) => { cambiarPlantilla(p.clave, ""); avisar("Vuelve a estar el mensaje de siempre."); };
    // En la demostración se puede probar cómo lo ve cada papel (con el servidor, lo da la cuenta con la que se entra).
    const verComo = (p) => { sesion.papelDemo = p; avisar(`Ahora ves la demostración como ${NOMBRE_PAPEL[p].toLowerCase()}.`); };
    return { verComo, puede, miPapel, PAPELES, NOMBRE_PAPEL, AYUDA_PAPEL, PLANTILLAS, textoPlantilla, cambiada, guardarPlantilla, volverPlantilla, familiasVivas, a, ANIO, activosAhora, cambiarCuota, num, euros, store, sesion, conServidor, puedeCargarPrueba, cargarDatosDePrueba, enPapelera, revisionesPendientes, solicitudesNuevas, salir, miNombre };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla"><h1>Ajustes</h1></header>
    <div class="aviso-fijo">
      <Icono nombre="info" />
      <p>Lo marcado como <b>«Por confirmar»</b> está pendiente de que lo decida la asociación. Se puede cambiar aquí en cualquier momento.</p>
    </div>

    <nav class="tarjeta solo-movil menu-configuracion" aria-label="Configuración">
      <a v-if="puede('socios')" href="#/solicitudes" class="fila-enlace"><Icono nombre="socios" /><span class="fila-enlace-texto"><b>Solicitudes de la web</b><span v-if="solicitudesNuevas.length">{{ solicitudesNuevas.length }} nuevas</span></span><Icono nombre="flecha" /></a>
      <a v-if="store.revisiones.length" href="#/revisiones" class="fila-enlace"><Icono nombre="alerta" /><span class="fila-enlace-texto"><b>Revisar importación</b><span>{{ revisionesPendientes.length ? revisionesPendientes.length + " pendientes" : "todo revisado" }}</span></span><Icono nombre="flecha" /></a>
      <a v-if="puede('papelera')" href="#/papelera" class="fila-enlace"><Icono nombre="papelera" /><span class="fila-enlace-texto"><b>Papelera</b><span v-if="enPapelera.length">{{ enPapelera.length }} para recuperar</span></span><Icono nombre="flecha" /></a>
      <template v-if="conServidor">
        <a href="#/gestores" class="fila-enlace"><Icono nombre="gestores" /><span class="fila-enlace-texto"><b>Personas con acceso</b></span><Icono nombre="flecha" /></a>
        <a v-if="puede('registro')" href="#/registro" class="fila-enlace"><Icono nombre="registro" /><span class="fila-enlace-texto"><b>Registro de acciones</b></span><Icono nombre="flecha" /></a>
        <button class="fila-enlace" @click="salir"><Icono nombre="salir" /><span class="fila-enlace-texto"><b>Salir</b><span>{{ miNombre() }}</span></span></button>
      </template>
    </nav>

    <section v-if="store.modo === 'demo'" class="tarjeta">
      <h2>Ver como…</h2>
      <p class="nota">Solo en la demostración: elige un papel para ver lo que puede hacer cada persona. Con la app de verdad, depende de la cuenta con la que se entra.</p>
      <div class="opciones-papel">
        <button v-for="p in PAPELES" :key="p" type="button" class="opcion" :class="{ elegida: miPapel() === p }" :aria-pressed="miPapel() === p" @click="verComo(p)"><b>{{ NOMBRE_PAPEL[p] }}</b><small>{{ AYUDA_PAPEL[p] }}</small></button>
      </div>
    </section>
    <p v-if="!puede('ajustes')" class="aviso-fijo"><Icono nombre="candado" /> <span>Eres <b>{{ NOMBRE_PAPEL[miPapel()].toLowerCase() }}</b>: puedes ver los ajustes, pero solo un administrador los cambia.</span></p>

    <section v-if="puedeCargarPrueba" class="tarjeta">
      <h2>Datos de prueba</h2>
      <p>Versión de pruebas: hay <b>{{ num(familiasVivas.length) }}</b> familias. Puedes añadir <b>120 familias inventadas</b> para probar.</p>
      <button class="boton boton-secundario" @click="cargarDatosDePrueba(120)"><Icono nombre="mas" /> Añadir 120 familias inventadas</button>
    </section>

    <fieldset class="sin-marco" :disabled="!puede('ajustes')">
    <div class="ficha-rejilla">
      <section class="tarjeta">
        <h2>Cuota de socio</h2>
        <label class="campo campo-corto">
          <span>Cuota anual por familia (€)</span>
          <input type="number" min="1" max="99" step="1" :value="a.cuota" @change="cambiarCuota" inputmode="numeric" />
        </label>
        <p class="nota">Si cambia, solo afecta a los pagos nuevos. Cada pago anterior guarda el importe de su momento.</p>
      </section>

      <section class="tarjeta">
        <h2>¿Quién es «socio activo»?</h2>
        <p>Quien ha pagado la cuota de <b>{{ ANIO }}</b>, el año en curso: ahora son <b>{{ num(activosAhora) }}</b> familias. El 1 de enero empieza a contar el año nuevo.</p>
      </section>

      <section class="tarjeta">
        <h2>Carnet de socio</h2>
        <p>Al pagar la cuota no se hace carnet nuevo: se <b>sella el año</b> en el dorso. El carnet se imprime al dar de alta (o cuando hay que rehacerlo, desde la ficha).</p>
        <p><b>¿Añadir el carnet a la cola al dar de alta una familia?</b></p>
        <div class="opciones-grandes">
          <button type="button" class="opcion" :class="{ elegida: a.carnetAlDarDeAlta }" :aria-pressed="a.carnetAlDarDeAlta" @click="a.carnetAlDarDeAlta = true"><b>Sí</b><small>se añade solo</small></button>
          <button type="button" class="opcion" :class="{ elegida: !a.carnetAlDarDeAlta }" :aria-pressed="!a.carnetAlDarDeAlta" @click="a.carnetAlDarDeAlta = false"><b>No</b><small>lo pido yo</small></button>
        </div>
      </section>

      <section class="tarjeta">
        <h2>Carnet de taller</h2>
        <p>Como el de socio, se <b>sella el cuatrimestre</b> en la cuadrícula del dorso. Solo se imprime la primera vez que alguien se apunta a un taller (al cobrarle) o si hay que rehacerlo; al cobrar se puede marcar «Hacerle un carnet nuevo».</p>
      </section>
    </div>

    <section class="tarjeta mensajes-whatsapp">
      <h2><Icono nombre="whatsapp" /> Mensajes de WhatsApp</h2>
      <p class="nota">Al pulsar el botón de WhatsApp en una ficha, una visita o un grupo, se abre tu WhatsApp con uno de estos mensajes ya escrito; tú lo revisas y lo envías. Lo que va entre llaves se rellena solo: <b>{nombre}</b> es el nombre de la persona, <b>{anio}</b> el año… Los cambios valen para todos los que llevan la asociación.</p>
      <div class="lista-plantillas">
        <div v-for="p in PLANTILLAS" :key="p.clave" class="campo">
          <label :for="'plantilla-' + p.clave">{{ p.titulo }} <small v-if="cambiada(p)" class="texto-aviso">(cambiado)</small></label>
          <textarea :id="'plantilla-' + p.clave" :value="textoPlantilla(p.clave)" rows="4" maxlength="1500" @change="guardarPlantilla(p, $event)"></textarea>
          <small class="nota">Se rellena: {{ p.variables.map((v) => "{" + v + "}").join(" ") }}</small>
          <button v-if="cambiada(p)" type="button" class="boton boton-texto" @click="volverPlantilla(p)"><Icono nombre="reiniciar" :tam="16" /> Volver al de siempre</button>
        </div>
      </div>
    </section>
    </fieldset>
  </section>`,
};
