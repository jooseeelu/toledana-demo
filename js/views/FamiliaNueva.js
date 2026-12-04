// Alta de una familia nueva: el titular y la dirección. Lo demás se completa después en la ficha.
import { computed, reactive, ref } from "vue";
import { familiaVacia, personaVacia, revisarFamilia, avisoNumero, revisarPersona, avisoDni, crearFamilia } from "../store.js";
import { reemplazar, volver } from "../router.js";
import { normalizarDni } from "../normalizar.js";
import { Icono } from "../ui.js";
import { CamposFamilia, CamposPersona } from "../formularios.js";

export default {
  components: { Icono, CamposFamilia, CamposPersona },
  setup() {
    const familia = reactive(familiaVacia());
    const titular = reactive(personaVacia("titular"));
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
      reemplazar("familia/" + id);
    };
    return { avisoNumero, familia, titular, errores, intentado, aviso, guardar, volver };
  },
  template: `<section class="pantalla pantalla-estrecha">
    <button class="boton boton-texto volver" @click="volver('socios')"><Icono nombre="atras" /> Volver</button>
    <header class="cabecera-pantalla"><h1>Nueva familia</h1></header>
    <p class="nota">Primero el titular y la dirección. Después, en la ficha, puedes añadir más personas y cobrar la cuota.</p>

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
