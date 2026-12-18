// Alta de una familia nueva: el titular y la dirección. Lo demás se completa después en la ficha.
import { computed, reactive, ref } from "vue";
import { store, familiaVacia, personaVacia, revisarFamilia, avisoNumero, revisarPersona, avisoDni, crearFamilia, cambiarSolicitud } from "../store.js";
import { reemplazar, volver } from "../router.js";
import { normalizarDni } from "../normalizar.js";
import { Icono } from "../ui.js";
import { CamposFamilia, CamposPersona } from "../formularios.js";

export default {
  components: { Icono, CamposFamilia, CamposPersona },
  props: { id: String }, // si viene de una solicitud de la web, su id
  setup(props) {
    const familia = reactive(familiaVacia());
    const titular = reactive(personaVacia("titular"));
    const solicitud = store.solicitudes.find((s) => s.id === props.id && s.estado === "nueva");
    if (solicitud) {
      Object.assign(titular, { nombre: solicitud.nombre, apellidos: solicitud.apellidos, telefono: solicitud.telefono, correo: solicitud.correo });
      Object.assign(familia, { calle: solicitud.direccion, telefono: solicitud.telefono });
    }
    const errores = reactive({ familia: {}, titular: {} });
    const intentado = ref(false);
    const aviso = computed(() => avisoDni(normalizarDni(titular.dni).valor));

    const guardar = () => {
      intentado.value = true;
      const f = revisarFamilia(familia), p = revisarPersona(titular);
      errores.familia = f.errores; errores.titular = p.errores;
      if (Object.keys(f.errores).length || Object.keys(p.errores).length) {
        requestAnimationFrame(() => document.querySelector("[aria-invalid=true]")?.focus());
        return;
      }
      const id = crearFamilia(f.datos, p.datos);
      if (!id) return;
      if (solicitud) cambiarSolicitud(solicitud.id, "alta");
      reemplazar("familia/" + id);
    };
    return { solicitud, avisoNumero, familia, titular, errores, intentado, aviso, guardar, volver };
  },
  template: `<section class="pantalla pantalla-estrecha">
    <button class="boton boton-texto volver" @click="volver('socios')"><Icono nombre="atras" /> Volver</button>
    <header class="cabecera-pantalla"><h1>Nueva familia</h1></header>
    <p class="nota">Primero el titular y la dirección. Después, en la ficha, puedes añadir más personas y cobrar la cuota.</p>

    <p v-if="solicitud" class="aviso-fijo"><Icono nombre="info" /> <span>Datos de una solicitud de la web. Revisa la calle, el portal y el piso: vienen todos juntos.</span></p>

    <section class="tarjeta">
      <h2>Titular</h2>
      <CamposPersona :modelo="titular" :errores="errores.titular" :con-rol="false" :aviso="aviso" />
    </section>

    <section class="tarjeta">
      <h2>Dirección y contacto</h2>
      <CamposFamilia :modelo="familia" :errores="errores.familia" :aviso-numero="avisoNumero(familia.numero)" :completo="false" />
    </section>

    <p v-if="intentado && (Object.keys(errores.familia).length || Object.keys(errores.titular).length)" class="texto-error" role="alert">Falta algo o hay que revisarlo: está marcado en rojo.</p>
    <div class="acciones-ficha">
      <button class="boton boton-principal boton-enorme" @click="guardar"><Icono nombre="check" :tam="18" /> Dar de alta</button>
      <button class="boton boton-secundario" @click="volver('socios')">Cancelar</button>
    </div>
  </section>`,
};
