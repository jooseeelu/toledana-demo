// WhatsApp: la app NO envía nada sola. Abre el WhatsApp de quien pulsa con el mensaje ya escrito;
// esa persona lo revisa y lo envía (como en el portal de prácticas).
// - Solo con móviles (empiezan por 6 o 7): los fijos (920…) no tienen WhatsApp.
// - En la demo no se abre: los teléfonos son inventados y alguno podría ser de alguien de verdad.
// - Cada mensaje abierto se anota en el registro de acciones.
// - Los textos se cambian en Ajustes → Mensajes de WhatsApp (se guardan en los ajustes).
import { reactive, computed } from "vue";
import { store, anotar, avisar, ANIO } from "./store.js";
import { puede } from "./api.js";
import { telefonoBonito, euros } from "./util.js";
import { movilWhatsApp, urlWhatsApp, rellenar } from "./whatsappTexto.js";
export { movilWhatsApp, urlWhatsApp, rellenar };
import { Icono, Dialogo } from "./ui.js";

export const ASOCIACION = "Asociación de Vecinos Barrio de La Toledana";

// --- Plantillas ---
// {variables} que se rellenan solas. Si falta un dato, la variable se queda vacía.
export const PLANTILLAS = [
  { clave: "cuota", titulo: "Recordar la cuota", variables: ["nombre", "anio", "cuota", "asociacion"],
    texto: "Hola, {nombre}. Le escribimos de la {asociacion}. Le recordamos que la cuota de socio de {anio} ({cuota}) está pendiente de pago. Puede pagarla en la asociación, por transferencia o por Bizum. Muchas gracias." },
  { clave: "visita", titulo: "Aviso de la visita", variables: ["nombre", "visita", "cuando", "punto", "personas", "precio", "asociacion"],
    texto: "Hola, {nombre}. Le escribimos de la {asociacion} para recordarle la visita «{visita}»: {cuando}. Punto de encuentro: {punto}. Reserva para {personas}. Precio: {precio}. ¡Le esperamos!" },
  { clave: "excursion", titulo: "Aviso de la excursión", variables: ["nombre", "visita", "cuando", "punto", "personas", "precio", "asociacion"],
    texto: "Hola, {nombre}. Le escribimos de la {asociacion} para recordarle la excursión «{visita}»: {cuando}. Salida: {punto}. Reserva para {personas}. Precio: {precio}. ¡Buen viaje!" },
  { clave: "plaza_excursion", titulo: "Plaza libre en la excursión", variables: ["nombre", "visita", "cuando", "asociacion"],
    texto: "Hola, {nombre}. Le escribimos de la {asociacion}: se ha quedado una plaza libre en la excursión «{visita}» ({cuando}). ¿Quiere ir? Contéstenos por aquí, por favor." },
  { clave: "plaza_visita", titulo: "Plaza libre en la visita", variables: ["nombre", "visita", "cuando", "asociacion"],
    texto: "Hola, {nombre}. Le escribimos de la {asociacion}: se ha quedado una plaza libre en la visita «{visita}» ({cuando}). ¿Quiere ir? Contéstenos por aquí, por favor." },
  { clave: "taller_pago", titulo: "Recordar el pago del taller", variables: ["nombre", "taller", "grupo", "horario", "precio", "asociacion"],
    texto: "Hola, {nombre}. Le escribimos de la {asociacion}. Le recordamos que está pendiente el pago del taller de {taller} ({grupo}, de {horario}): {precio}. Muchas gracias." },
  { clave: "plaza_taller", titulo: "Plaza libre en el taller", variables: ["nombre", "taller", "grupo", "horario", "asociacion"],
    texto: "Hola, {nombre}. Le escribimos de la {asociacion}: se ha quedado una plaza libre en el taller de {taller} ({grupo}, de {horario}). ¿Le interesa? Contéstenos por aquí, por favor." },
];
const plantillaPorClave = (clave) => PLANTILLAS.find((p) => p.clave === clave);
/** El texto que se usa: el cambiado en Ajustes o, si no, el de siempre. */
export const textoPlantilla = (clave) => (store.ajustes.mensajes || {})[clave] || plantillaPorClave(clave)?.texto || "";
export const cambiarPlantilla = (clave, texto) => {
  const m = { ...(store.ajustes.mensajes || {}) };
  const t = String(texto || "").trim();
  if (!t || t === plantillaPorClave(clave)?.texto) delete m[clave]; else m[clave] = t.slice(0, 1500);
  store.ajustes.mensajes = m;
};
/** Un mensaje listo para elegir: { titulo, texto } */
export const mensaje = (clave, datos) => ({ titulo: plantillaPorClave(clave).titulo, texto: rellenar(textoPlantilla(clave), { asociacion: ASOCIACION, ...datos }) });

// Los demás mensajes de Ajustes, para poder elegir cualquiera (Vanesa, 18/12/2026). Lo que no se sabe desde esa
// pantalla (qué visita, qué taller…) sale entre corchetes para completarlo a mano.
const HUECO = { visita: "visita", cuando: "día y hora", punto: "sitio", personas: "cuántas personas", precio: "precio", taller: "taller", grupo: "grupo", horario: "horario" };
const permisoDe = (clave) => (clave.includes("excursion") ? "excursiones" : clave.includes("visita") ? "visitas" : "general");
const otrosMensajes = (opciones, nombre) => PLANTILLAS.filter((p) => puede(permisoDe(p.clave)) && !opciones.some((o) => o.titulo === p.titulo))
  .map((p) => mensaje(p.clave, { ...Object.fromEntries(Object.entries(HUECO).map(([k, t]) => [k, `[${t}]`])), nombre, anio: ANIO, cuota: euros(store.ajustes.cuota) }));

// --- Ventana para elegir el mensaje y abrir WhatsApp (una sola para toda la app) ---
const estado = reactive({ abierto: false, telefono: "", quien: "", opciones: [], elegida: 0, texto: "", abiertoYa: false, marcar: null, textoMarcar: "" });

/**
 * Abre la ventana de WhatsApp.
 * opciones: [{ titulo, texto }], las que tocan en esa pantalla (detrás van «Mensaje en blanco» y las demás de Ajustes)
 * marcar: función opcional que se ofrece después de abrir WhatsApp («Marcar como avisada»), con textoMarcar.
 */
export const escribirWhatsApp = ({ telefono, quien, opciones = [], marcar = null, textoMarcar = "" }) => {
  if (!movilWhatsApp(telefono)) return avisar("Ese teléfono no es un móvil: no tiene WhatsApp.", "error");
  const todas = [...opciones, { titulo: "Mensaje en blanco", texto: "" }, ...otrosMensajes(opciones, String(quien || "").split(" ")[0])];
  Object.assign(estado, { abierto: true, telefono, quien, opciones: todas, elegida: 0, texto: todas[0].texto, abiertoYa: false, marcar, textoMarcar });
};

export const DialogoWhatsApp = {
  components: { Icono, Dialogo },
  setup() {
    const demo = computed(() => store.modo !== "servidor");
    const elegir = (n) => { estado.elegida = n; estado.texto = estado.opciones[n].texto; };
    const abrir = () => {
      const que = estado.opciones[estado.elegida]?.titulo || "Mensaje";
      if (demo.value) { estado.abiertoYa = true; avisar("En la demo no se abre WhatsApp: los teléfonos son inventados."); return; }
      const url = urlWhatsApp(estado.telefono, estado.texto.trim());
      window.open(url, "_blank", "noopener");
      anotar("Abrió WhatsApp", `${que} · ${estado.quien}`);
      estado.abiertoYa = true;
    };
    const marcarYCerrar = () => { estado.marcar?.(); estado.abierto = false; };
    const faltaAlgo = computed(() => /\[[^\]]+\]/.test(estado.texto));
    return { faltaAlgo, estado, demo, elegir, abrir, marcarYCerrar, telefonoBonito, movilWhatsApp };
  },
  template: `<Dialogo :abierto="estado.abierto" :titulo="'WhatsApp a ' + estado.quien" @cerrar="estado.abierto = false">
    <p class="dialogo-quien"><Icono nombre="whatsapp" :tam="18" /> {{ telefonoBonito(movilWhatsApp(estado.telefono).slice(2)) }}</p>
    <label class="campo"><span>¿Qué mensaje?</span>
      <select :value="estado.elegida" @change="elegir(Number($event.target.value))">
        <option v-for="(o, n) in estado.opciones" :key="o.titulo" :value="n">{{ o.titulo }}</option>
      </select>
    </label>
    <label class="campo"><span>Mensaje <small>(puedes cambiarlo aquí antes de abrir WhatsApp)</small></span>
      <textarea v-model="estado.texto" rows="6" maxlength="1500"></textarea>
    </label>
    <p v-if="faltaAlgo" class="texto-aviso">Completa lo que va entre corchetes [ ] antes de enviarlo.</p>
    <p v-if="demo" class="aviso-fijo"><Icono nombre="info" /> <span>Esto es la demo: no se abrirá WhatsApp porque los teléfonos son inventados.</span></p>
    <p v-else class="nota">Se abrirá tu WhatsApp con el mensaje escrito. Revísalo y pulsa enviar allí.</p>
    <div v-if="estado.abiertoYa && estado.marcar" class="aviso-fijo aviso-plaza whatsapp-despues">
      <span>¿Ya lo has enviado?</span>
      <button class="boton boton-principal" @click="marcarYCerrar"><Icono nombre="check" :tam="18" /> {{ estado.textoMarcar }}</button>
    </div>
    <template #pie>
      <button class="boton boton-secundario" @click="estado.abierto = false">{{ estado.abiertoYa ? 'Cerrar' : 'Cancelar' }}</button>
      <button class="boton boton-whatsapp" @click="abrir"><Icono nombre="whatsapp" :tam="18" /> {{ estado.abiertoYa ? 'Abrir otra vez' : 'Abrir WhatsApp' }}</button>
    </template>
  </Dialogo>`,
};

/** Botón pequeño de WhatsApp para una fila o una ficha. Solo sale si el teléfono es un móvil. */
export const BotonWhatsApp = {
  components: { Icono },
  props: { telefono: String, quien: String, mensajes: { type: Function, default: () => [] }, marcar: Function, textoMarcar: String, texto: { type: String, default: "" } },
  setup(props) {
    const tiene = computed(() => !!movilWhatsApp(props.telefono));
    const pulsar = () => escribirWhatsApp({ telefono: props.telefono, quien: props.quien, opciones: props.mensajes(), marcar: props.marcar || null, textoMarcar: props.textoMarcar || "" });
    return { tiene, pulsar };
  },
  template: `<button v-if="tiene" type="button" :class="texto ? 'boton boton-whatsapp-claro' : 'boton-icono boton-whatsapp-icono'" :aria-label="'Escribir por WhatsApp a ' + quien" title="Escribir por WhatsApp" @click.stop="pulsar"><Icono nombre="whatsapp" :tam="18" /><template v-if="texto"> {{ texto }}</template></button>`,
};
