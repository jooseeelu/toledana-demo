// Componentes comunes: iconos, marca, ventana de diálogo y avisos.
import { onMounted, onUnmounted, nextTick, ref, watch } from "vue";
import { store } from "./store.js";

const ICONOS = {
  inicio: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  socios: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1"/><path d="M16 3.5a4 4 0 0 1 0 8"/><path d="M22 21v-1a6 6 0 0 0-4-5.6"/>',
  talleres: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A4.7 4.7 0 0 0 21 9.7C21 5.9 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15.5" cy="7.5" r="1.2"/>',
  visitas: '<path d="M12 22s7-6.1 7-12a7 7 0 0 0-14 0c0 5.9 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  imprimir: '<path d="M6 9V3h12v6"/><rect x="6" y="14" width="12" height="7" rx="1"/><path d="M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  atras: '<path d="M15 18l-6-6 6-6"/>',
  flecha: '<path d="M9 18l6-6-6-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  alerta: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5v.01"/>',
  euro: '<path d="M17 6.5A7 7 0 1 0 17 17.5"/><path d="M4 10h9"/><path d="M4 14h9"/>',
  transferencia: '<path d="M3 10h18L12 4z"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 21h18"/>',
  calendario: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2"/>',
  whatsapp: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.7-5.4A8.5 8.5 0 1 1 21 11.5z"/><path d="M9 8.6c0 3 2.4 5.9 5.6 6.6l1.1-1.3-1.8-.9-.8.8c-1.1-.5-2-1.4-2.5-2.5l.8-.8-.9-1.8z"/>',
  bizum: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/><path d="M9.5 8.5l2 2-2 2M12.5 8.5l2 2-2 2"/>',
  efectivo: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v.01M18 14.5v.01"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  correo: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  abajo: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  telefono: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  carnet: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6.5 16a3 3 0 0 1 5 0"/><path d="M14 10h4M14 13.5h3"/>',
  hoja: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M12 3v18M5 9h14M5 15h14"/>',
  reiniciar: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5v.01"/>',
  excursion: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/><path d="M7 18v2.5M17 18v2.5"/>',
  persona: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
  casa: '<path d="M4 21V10l8-6 8 6v11z"/><path d="M10 21v-6h4v6"/>',
  ajustes: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.5"/><circle cx="10" cy="17" r="2.5"/>',
  papelera: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
  llave: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9"/><path d="M16 7l3 3"/>',
  salir: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5"/><path d="M15 8l4 4-4 4"/><path d="M19 12H9"/>',
  registro: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  gestores: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/><path d="M16.5 3.5l1.5-1.5M7.5 3.5 6 2"/>',
  candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  ojo: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  "ojo-tachado": '<path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.9 3.8M6.6 6.6A17.3 17.3 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/>',
  filtro: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
};

export const Icono = {
  props: { nombre: { type: String, required: true }, tam: { type: [Number, String], default: 20 } },
  setup(props) {
    return { props, svg: () => ICONOS[props.nombre] || "" };
  },
  template: `<svg class="icono" :width="tam" :height="tam" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="svg()"></svg>`,
};

// Marca: triángulo invertido con un sol naciente, en el espíritu del emblema de la asociación (no es una copia).
export const Marca = {
  props: { tam: { type: Number, default: 44 } },
  setup(props) { return { props }; },
  template: `<svg class="marca" :width="tam" :height="tam" viewBox="0 0 48 48" aria-hidden="true">
    <path d="M5 8h38L24 43z" fill="var(--marca-fondo)" stroke="var(--marca-trazo)" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M15 21a9 9 0 0 1 18 0z" fill="var(--sol)"/>
    <path d="M24 9.5v4M15.5 13l2.4 3M32.5 13l-2.4 3M10.5 18.5l3.3 1.4M37.5 18.5l-3.3 1.4" stroke="var(--sol)" stroke-width="2" stroke-linecap="round"/>
    <path d="M13.5 24.5h21" stroke="var(--marca-trazo)" stroke-width="2" stroke-linecap="round"/>
  </svg>`,
};

// Ventana de diálogo grande y clara. Se cierra con «Cancelar», con la X o con la tecla Esc.
export const Dialogo = {
  components: { Icono },
  props: { abierto: Boolean, titulo: String },
  emits: ["cerrar"],
  setup(props, { emit }) {
    const caja = ref(null);
    const tecla = (e) => { if (e.key === "Escape" && props.abierto) emit("cerrar"); };
    onMounted(() => document.addEventListener("keydown", tecla));
    onUnmounted(() => document.removeEventListener("keydown", tecla));
    watch(() => props.abierto, async (si) => {
      document.body.classList.toggle("sin-scroll", si);
      if (si) { await nextTick(); (caja.value?.querySelector("[autofocus]") || caja.value?.querySelector("button, input, select"))?.focus(); }
    });
    const cerrar = () => emit("cerrar");
    return { caja, cerrar };
  },
  template: `<Teleport to="body">
    <div v-if="abierto" class="velo" @click.self="cerrar">
      <div ref="caja" class="dialogo" role="dialog" aria-modal="true" :aria-label="titulo">
        <header class="dialogo-cab">
          <h2>{{ titulo }}</h2>
          <button class="boton-icono" type="button" @click="cerrar" aria-label="Cerrar"><Icono nombre="cerrar" /></button>
        </header>
        <div class="dialogo-cuerpo"><slot /></div>
        <footer class="dialogo-pie"><slot name="pie" /></footer>
      </div>
    </div>
  </Teleport>`,
};

export const Avisos = {
  components: { Icono },
  setup() { return { store }; },
  template: `<div class="avisos" role="status" aria-live="polite">
    <div v-for="a in store.avisos" :key="a.id" class="aviso" :class="'aviso-' + a.tipo">
      <Icono :nombre="a.tipo === 'ok' ? 'check' : 'info'" />
      <span>{{ a.texto }}</span>
    </div>
  </div>`,
};
