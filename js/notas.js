// Notas del equipo: un bloc de notas compartido entre quienes llevan la asociación (en el Inicio).
// Se escribe una nota, se puede pedir que «salga en el Inicio» un día concreto, fijarla arriba y marcarla
// como hecha (queda tachada en «Hechas»). Lo que escribe una persona le aparece a la otra al momento.
import { computed, reactive, ref } from "vue";
import { notasPendientes, notasHechas, autorNota, crearNota, cambiarNota, mandarAPapelera } from "./store.js";
import { miNombre } from "./api.js";
import { hoyMadrid, fechaCorta } from "./util.js";
import { Icono, Dialogo } from "./ui.js";

// «hoy a las 10:30», «ayer», «el 02/12/2026»
const cuando = (created) => {
  const s = String(created || "");
  if (!s) return "";
  const d = new Date(s.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return "";
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const hora = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  const hoy = hoyMadrid();
  const ayer = new Date(hoy + "T12:00:00Z"); ayer.setUTCDate(ayer.getUTCDate() - 1);
  if (dia === hoy) return `hoy a las ${hora}`;
  if (dia === ayer.toISOString().slice(0, 10)) return `ayer a las ${hora}`;
  return `el ${fechaCorta(dia)}`;
};
// Días rápidos para «sacarla en el Inicio»
const masDias = (n) => { const d = new Date(hoyMadrid() + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export const NotasEquipo = {
  components: { Icono, Dialogo },
  setup() {
    const nueva = reactive({ texto: "", recordar: "", conDia: false });
    const verHechas = ref(false);
    const hoy = hoyMadrid();
    const RAPIDOS = [{ texto: "Hoy", dias: 0 }, { texto: "Mañana", dias: 1 }, { texto: "En una semana", dias: 7 }];
    const guardar = () => {
      if (!crearNota(nueva.texto, nueva.conDia ? nueva.recordar : "", miNombre())) return;
      Object.assign(nueva, { texto: "", recordar: "", conDia: false });
    };
    const alGuardarTecla = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") guardar(); };

    // Cambiar una nota (texto y día) o mandarla a la papelera
    const edita = reactive({ abierto: false, id: "", texto: "", recordar: "" });
    const abrirEdita = (x) => Object.assign(edita, { abierto: true, id: x.id, texto: x.texto, recordar: x.recordar || "" });
    const guardarEdita = () => { cambiarNota(edita.id, { texto: edita.texto, recordar: edita.recordar }); edita.abierto = false; };
    const borrar = () => { mandarAPapelera("notas", edita.id); edita.abierto = false; };

    const textoRecordar = (x) => (x.recordar < hoy ? `Era para el ${fechaCorta(x.recordar)}` : x.recordar === hoy ? "Para hoy" : `Sale en el Inicio el ${fechaCorta(x.recordar)}`);
    return { nueva, guardar, alGuardarTecla, RAPIDOS, masDias, hoy, notasPendientes, notasHechas, verHechas, autorNota, cuando, cambiarNota, edita, abrirEdita, guardarEdita, borrar, textoRecordar };
  },
  template: `<section class="tarjeta notas-equipo" id="notas">
    <div class="tarjeta-cab">
      <h2>Notas del equipo <small v-if="notasPendientes.length">({{ notasPendientes.length }})</small></h2>
    </div>
    <p class="nota">Para apuntar recados y avisarse entre vosotros. Lo que escribe uno lo ve el otro al momento.</p>

    <div class="nota-nueva">
      <textarea v-model="nueva.texto" rows="2" maxlength="2000" placeholder="Escribe una nota… (por ejemplo: llamar a Carmen por la visita)" aria-label="Nota nueva" @keydown="alGuardarTecla"></textarea>
      <div class="nota-nueva-pie">
        <label class="casilla casilla-peque"><input type="checkbox" v-model="nueva.conDia" @change="nueva.conDia && !nueva.recordar && (nueva.recordar = masDias(0))" /><span>Recordármelo un día</span></label>
        <button class="boton boton-principal" :disabled="!nueva.texto.trim()" @click="guardar"><Icono nombre="check" :tam="16" /> Guardar nota</button>
      </div>
      <div v-if="nueva.conDia" class="nota-dia">
        <button v-for="r in RAPIDOS" :key="r.dias" type="button" class="chip-elegir" :class="{ elegido: nueva.recordar === masDias(r.dias) }" @click="nueva.recordar = masDias(r.dias)">{{ r.texto }}</button>
        <input v-model="nueva.recordar" type="date" :min="hoy" aria-label="Día para recordarla" />
        <small class="nota">Ese día saldrá arriba, en «Requiere atención».</small>
      </div>
    </div>

    <p v-if="!notasPendientes.length" class="nota notas-vacio">No hay notas pendientes.</p>
    <ul class="lista-notas">
      <li v-for="x in notasPendientes" :key="x.id" class="nota-item" :class="{ fijada: x.fijada, 'para-hoy': x.recordar && x.recordar <= hoy }">
        <button type="button" class="nota-check" :aria-label="'Marcar como hecha: ' + x.texto" title="Marcar como hecha" @click="cambiarNota(x.id, { hecha: true })"><Icono nombre="check" :tam="16" /></button>
        <div class="nota-cuerpo">
          <p class="nota-texto">{{ x.texto }}</p>
          <span class="nota-meta">
            <template v-if="autorNota(x)">{{ autorNota(x) }} · </template>{{ cuando(x.created) }}
            <span v-if="x.recordar" class="nota-recordar"><Icono nombre="alerta" :tam="13" /> {{ textoRecordar(x) }}</span>
          </span>
        </div>
        <div class="nota-acciones">
          <button type="button" class="boton-icono" :class="{ activa: x.fijada }" :aria-pressed="!!x.fijada" :title="x.fijada ? 'Quitar de arriba' : 'Fijar arriba'" :aria-label="x.fijada ? 'Quitar de arriba' : 'Fijar arriba'" @click="cambiarNota(x.id, { fijada: !x.fijada })"><Icono nombre="flecha" :tam="16" class="icono-arriba" /></button>
          <button type="button" class="boton-icono" title="Cambiar la nota" aria-label="Cambiar la nota" @click="abrirEdita(x)"><Icono nombre="editar" :tam="16" /></button>
        </div>
      </li>
    </ul>

    <button v-if="notasHechas.length" type="button" class="boton boton-texto" :aria-expanded="verHechas" @click="verHechas = !verHechas">{{ verHechas ? 'Ocultar las hechas' : 'Ver las hechas (' + notasHechas.length + ')' }}</button>
    <ul v-if="verHechas" class="lista-notas hechas">
      <li v-for="x in notasHechas.slice(0, 30)" :key="x.id" class="nota-item">
        <button type="button" class="nota-check hecha" :aria-label="'Volver a pendiente: ' + x.texto" title="Volver a pendiente" @click="cambiarNota(x.id, { hecha: false })"><Icono nombre="check" :tam="16" /></button>
        <div class="nota-cuerpo"><p class="nota-texto">{{ x.texto }}</p><span class="nota-meta"><template v-if="autorNota(x)">{{ autorNota(x) }} · </template>{{ cuando(x.created) }}</span></div>
      </li>
    </ul>

    <Dialogo :abierto="edita.abierto" titulo="Cambiar la nota" @cerrar="edita.abierto = false">
      <label class="campo"><span>Nota</span><textarea v-model="edita.texto" rows="4" maxlength="2000" autofocus></textarea></label>
      <label class="campo campo-corto"><span>Recordármelo el día (opcional)</span><input v-model="edita.recordar" type="date" /></label>
      <div class="zona-borrar">
        <button class="boton boton-texto texto-error" @click="borrar"><Icono nombre="papelera" :tam="18" /> Borrar la nota</button>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="edita.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="!edita.texto.trim()" @click="guardarEdita"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>
  </section>`,
};
