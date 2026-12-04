// Papelera: lo borrado se puede recuperar durante 30 días. Pasado ese plazo, el servidor lo elimina.
import { store, enPapelera, recuperarDePapelera, DIAS_PAPELERA } from "../store.js";
import { plural } from "../util.js";
import { Icono } from "../ui.js";

export default {
  components: { Icono },
  setup() {
    const textoDias = (n) => (n === 0 ? "Se elimina esta noche" : `Quedan ${plural(n, "día", "días")}`);
    return { store, enPapelera, recuperarDePapelera, DIAS_PAPELERA, textoDias };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla"><h1>Papelera</h1></header>
    <p class="nota">Lo que se borra se guarda aquí {{ DIAS_PAPELERA }} días. Mientras tanto se puede recuperar tal como estaba.</p>
    <div v-if="!enPapelera.length" class="vacio">
      <Icono nombre="papelera" :tam="40" />
      <p>La papelera está vacía.</p>
    </div>
    <ul v-else class="lista-simple tarjeta">
      <li v-for="e in enPapelera" :key="e.tipo + e.x.id" class="fila-papelera">
        <span class="fila-enlace-texto"><b>{{ e.texto }}</b><span>{{ e.etiqueta }} · {{ textoDias(e.dias) }}</span></span>
        <button class="boton boton-secundario" @click="recuperarDePapelera(e.tipo, e.x.id)"><Icono nombre="reiniciar" /> Recuperar</button>
      </li>
    </ul>
  </section>`,
};
