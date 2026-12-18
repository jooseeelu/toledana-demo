// Ficha de un monitor: sus datos, los grupos que da, sus pagos (histórico) y el «recibí» para firmar.
import { computed, reactive } from "vue";
import { ANIO, familiasVivas, monitorPorId, gruposDeMonitor, pagosDeMonitor, resumenMonitor, tallerPorId, horario, nombreMes,
  revisarMonitor, guardarMonitor, borrarMonitor, revisarPagoMonitor, registrarPagoMonitor, anularPagoMonitor, anotar } from "../store.js";
import { puede } from "../api.js";
import { ir } from "../router.js";
import { euros, plural, telefonoBonito, fechaCorta, hoyMadrid } from "../util.js";
import { mesesDebidos, faltasDe, textoFaltas, pagosRepetidos } from "../pagosMonitores.js";
import { pdfRecibi } from "../recibi.js";
import { nombreExportacion, abrirPdf } from "../exportar.js";
import { Icono, Dialogo } from "../ui.js";
import { BotonWhatsApp } from "../whatsapp.js";

const FORMAS = { transferencia: "Transferencia", bizum: "Bizum", efectivo: "Efectivo" };

// Mes que se suele pagar: a primeros de mes, el anterior; a partir del día 16, el que está en curso.
const mesPorDefecto = () => {
  const hoy = hoyMadrid();
  let a = Number(hoy.slice(0, 4)), m = Number(hoy.slice(5, 7));
  if (Number(hoy.slice(8, 10)) <= 15) { m -= 1; if (m === 0) { m = 12; a -= 1; } }
  return `${a}-${String(m).padStart(2, "0")}`;
};

export default {
  components: { Icono, Dialogo, BotonWhatsApp },
  props: { id: String },
  setup(props) {
    const monitor = computed(() => monitorPorId.value.get(props.id));
    const grupos = computed(() => gruposDeMonitor(props.id).map((g) => ({ ...g, tallerNombre: tallerPorId.value.get(g.taller)?.nombre || "" })));
    const talleres = computed(() => [...new Map(grupos.value.map((g) => [g.taller, g.tallerNombre])).entries()].map(([id, nombre]) => ({ id, nombre })));
    // Sin taller elegido = todos los que da (Vanesa, 13/12/2026: con dos talleres salía una raya).
    const todosSusTalleres = computed(() => (talleres.value.length > 1 ? "Todos (" + talleres.value.map((t) => t.nombre).join(", ") + ")" : talleres.value[0]?.nombre || "—"));
    const pagos = computed(() => pagosDeMonitor(props.id).map((p) => ({ ...p, tallerNombre: tallerPorId.value.get(p.taller)?.nombre || todosSusTalleres.value })));
    const faltan = computed(() => (grupos.value.length ? textoFaltas(faltasDe(pagosDeMonitor(props.id), mesesDebidos(hoyMadrid())), (id) => tallerPorId.value.get(id)?.nombre || "") : ""));
    const resumen = computed(() => (monitor.value ? resumenMonitor(monitor.value) : null));
    const hoy = hoyMadrid();

    // --- Recibí ---
    const imprimirRecibi = (p) => {
      const taller = tallerPorId.value.get(p.taller)?.nombre;
      const mes = nombreMes(p.mes);
      const suyos = talleres.value.map((t) => t.nombre);
      const deQue = taller ? `monitor del taller de ${taller}`
        : suyos.length ? `monitor de los talleres de ${suyos.length > 1 ? suyos.slice(0, -1).join(", ") + " y " + suyos.at(-1) : suyos[0]}`
        : "monitor de los talleres de la asociación";
      const concepto = deQue + (p.clases ? `: ${p.clases === 1 ? "1 clase" : p.clases + " clases"}${mes ? " de " + mes : ""}` : mes ? `, mes de ${mes}` : "");
      const bytes = pdfRecibi({ monitor: monitor.value.nombre, importe: p.importe, forma: p.forma, fecha: p.fecha, concepto });
      abrirPdf(bytes, nombreExportacion("Recibi", `${monitor.value.nombre}-${p.mes || ""}`, p.fecha, "pdf"));
      anotar("Imprimió un recibí de pago a monitor", `${monitor.value.nombre} · ${mes || "sin mes"} · ${euros(p.importe)}`);
    };

    // --- Registrar un pago ---
    const pago = reactive({ abierto: false, modelo: {}, errores: {}, recibi: true, otro: false });
    // ¿Ya se le ha pagado ese mes? Se avisa y hay que confirmar que es otro pago distinto.
    const repetidos = computed(() => (pago.abierto ? pagosRepetidos(pagos.value, pago.modelo) : []));
    const socio = computed(() => familiasVivas.value.find((f) => f.numero === monitor.value?.numero_socio) || null);
    const abrirPago = () => Object.assign(pago, {
      abierto: true, errores: {}, recibi: true, otro: false,
      modelo: (() => {
        // Se propone lo del último pago (el importe lo pone siempre quien paga: los precios van cambiando).
        const ultimo = pagos.value.find((p) => !p.anulado);
        const porClases = !!ultimo?.clases;
        return { tipo: porClases ? "clases" : "mes", clases: null, precioClase: porClases ? Math.round((ultimo.importe / ultimo.clases) * 100) / 100 : null,
          importe: porClases ? null : ultimo?.importe || null, forma: "", fecha: hoyMadrid(), mes: mesPorDefecto(), taller: talleres.value.length === 1 ? talleres.value[0].id : "", nota: "" };
      })(),
    });
    // Por clases: nº de clases × precio de la clase (si se pone el precio, el importe se calcula solo).
    const calcularClases = () => {
      const m = pago.modelo;
      if (m.tipo === "clases" && m.clases > 0 && m.precioClase > 0) m.importe = Math.round(m.clases * m.precioClase * 100) / 100;
    };
    const guardarPago = () => {
      const { errores, datos } = revisarPagoMonitor(pago.modelo);
      pago.errores = errores;
      if (Object.keys(errores).length || (repetidos.value.length && !pago.otro)) return;
      const id = registrarPagoMonitor(props.id, datos);
      pago.abierto = false;
      if (pago.recibi) imprimirRecibi({ id, ...datos });
    };

    // --- Anular un pago (queda en el histórico, tachado) ---
    const anular = reactive({ abierto: false, pago: null, motivo: "", error: "" });
    const pedirAnular = (p) => Object.assign(anular, { abierto: true, pago: p, motivo: "", error: "" });
    const confirmarAnular = () => {
      if (anular.motivo.trim().length < 4) { anular.error = "Escribe brevemente por qué se anula."; return; }
      anularPagoMonitor(anular.pago.id, anular.motivo);
      anular.abierto = false;
    };

    // --- Cambiar los datos ---
    const editar = reactive({ abierto: false, modelo: {}, errores: {}, error: "" });
    const abrirEditar = () => Object.assign(editar, { abierto: true, modelo: { nombre: monitor.value.nombre, telefono: monitor.value.telefono || "", numero_socio: monitor.value.numero_socio || null, nota: monitor.value.nota || "" }, errores: {}, error: "" });
    const guardarEditar = () => {
      const { errores, datos } = revisarMonitor(editar.modelo, props.id);
      editar.errores = errores;
      if (Object.keys(errores).length) return;
      guardarMonitor(props.id, datos);
      editar.abierto = false;
    };
    const borrar = () => {
      const r = borrarMonitor(props.id);
      if (!r.ok) { editar.error = r.motivo; return; }
      editar.abierto = false;
      ir("monitores");
    };

    return { repetidos, socio, puede, faltan, calcularClases, ANIO, hoy, monitor, grupos, talleres, pagos, resumen, pago, abrirPago, guardarPago, imprimirRecibi, anular, pedirAnular, confirmarAnular,
      editar, abrirEditar, guardarEditar, borrar, horario, nombreMes, ir, euros, plural, telefonoBonito, fechaCorta, FORMAS };
  },
  template: `<section class="pantalla" v-if="monitor">
    <button class="boton boton-texto volver" @click="ir('monitores')"><Icono nombre="atras" /> Monitores</button>
    <header class="cabecera-pantalla">
      <div>
        <h1>{{ monitor.nombre }}</h1>
        <p class="subtitulo"><template v-if="socio"><button type="button" class="boton-enlace" @click="ir('familia/' + socio.id)">Socio nº {{ monitor.numero_socio }}</button> · </template><template v-else-if="monitor.numero_socio">Socio nº {{ monitor.numero_socio }} · </template><template v-else><span class="falta">Sin nº de socio</span> · </template><template v-if="monitor.telefono">{{ telefonoBonito(monitor.telefono) }} · </template>{{ talleres.length ? talleres.map((t) => t.nombre).join(', ') : 'No da ningún grupo ahora' }}</p>
        <p v-if="monitor.nota" class="nota">{{ monitor.nota }}</p>
      </div>
      <div class="acciones-lista">
        <BotonWhatsApp :telefono="monitor.telefono" :quien="monitor.nombre" texto="WhatsApp" />
        <button class="boton boton-secundario" @click="abrirEditar"><Icono nombre="editar" :tam="18" /> Cambiar datos</button>
        <button class="boton boton-principal" @click="abrirPago"><Icono nombre="euro" :tam="18" /> Registrar pago</button>
      </div>
    </header>

    <div class="cifras cifras-tres">
      <div class="cifra cifra-fija"><span class="cifra-titulo">Pagado en {{ ANIO }}</span><b>{{ euros(resumen.pagadoAnio) }}</b><span class="cifra-pie">sin contar los anulados</span></div>
      <div class="cifra cifra-fija"><span class="cifra-titulo">Último pago</span><b>{{ resumen.ultimo ? euros(resumen.ultimo.importe) : '—' }}</b><span class="cifra-pie">{{ resumen.ultimo ? (nombreMes(resumen.ultimo.mes) || 'sin mes') + ' · ' + fechaCorta(resumen.ultimo.fecha) : 'todavía ninguno' }}</span></div>
      <div class="cifra cifra-fija"><span class="cifra-titulo">Grupos</span><b>{{ grupos.length }}</b><span class="cifra-pie">{{ plural(talleres.length, 'taller', 'talleres') }}</span></div>
    </div>

    <p v-if="faltan.length" class="aviso-fijo aviso-error"><Icono nombre="alerta" /> <span>Le falta por pagar: <b>{{ faltan }}</b>.</span></p>

    <section class="tarjeta">
      <h2>Grupos que da</h2>
      <p v-if="!grupos.length" class="nota">Ninguno. Para ponerle en un grupo, abre el grupo y pulsa «Cambiar el grupo».</p>
      <ul class="lista-simple">
        <li v-for="g in grupos" :key="g.id">
          <button class="fila-enlace" @click="ir('grupo/' + g.id)">
            <span class="fila-enlace-texto"><b>{{ g.tallerNombre }} · Grupo {{ g.numero }}</b><span>{{ g.dias }}, de {{ horario(g) }}<template v-if="g.sala"> · {{ g.sala }}</template></span></span>
            <Icono nombre="flecha" />
          </button>
        </li>
      </ul>
    </section>

    <section class="tarjeta tarjeta-ancha">
      <h2>Pagos</h2>
      <p class="nota">Los pagos no se borran ni se cambian. Si uno está mal, se anula y queda tachado. El «recibí» sale en un folio para que lo firmen el monitor y la asociación.</p>
      <p v-if="!pagos.length" class="nota">Todavía no hay pagos.</p>
      <table v-else class="tabla">
        <thead><tr><th>Mes</th><th>Taller</th><th>Importe</th><th>Forma</th><th>Fecha</th><th><span class="solo-lectores">Acciones</span></th></tr></thead>
        <tbody>
          <tr v-for="p in pagos" :key="p.id" :class="{ 'pago-anulado': p.anulado }">
            <td data-titulo="Mes"><b class="tachable">{{ nombreMes(p.mes) || '—' }}</b><template v-if="p.clases"><br><small>{{ p.clases === 1 ? '1 clase' : p.clases + ' clases' }}</small></template><template v-if="p.anulado"><br><span class="estado estado-impago">Anulado</span></template></td>
            <td data-titulo="Taller">{{ p.tallerNombre || '—' }}</td>
            <td data-titulo="Importe"><span class="tachable">{{ euros(p.importe) }}</span></td>
            <td data-titulo="Forma">{{ FORMAS[p.forma] }}</td>
            <td data-titulo="Fecha">{{ fechaCorta(p.fecha) }}</td>
            <td data-titulo="">
              <small v-if="p.anulado" class="nota">Motivo: {{ p.motivo_anulacion }}</small>
              <span v-else class="acciones-pago">
                <button class="boton boton-texto" @click="imprimirRecibi(p)"><Icono nombre="imprimir" :tam="18" /> Recibí</button>
                <button v-if="puede('anular')" class="boton boton-texto" @click="pedirAnular(p)">Anular</button>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <Dialogo :abierto="pago.abierto" titulo="Registrar un pago al monitor" @cerrar="pago.abierto = false">
      <p class="dialogo-quien"><b>{{ monitor.nombre }}</b></p>
      <fieldset class="elige">
        <legend>¿Cómo se le paga?</legend>
        <div class="opciones-grandes">
          <button type="button" class="opcion" :class="{ elegida: pago.modelo.forma === 'transferencia' }" :aria-pressed="pago.modelo.forma === 'transferencia'" @click="pago.modelo.forma = 'transferencia'"><Icono nombre="transferencia" :tam="18" /><b>Transferencia</b></button>
          <button type="button" class="opcion" :class="{ elegida: pago.modelo.forma === 'bizum' }" :aria-pressed="pago.modelo.forma === 'bizum'" @click="pago.modelo.forma = 'bizum'"><Icono nombre="bizum" :tam="18" /><b>Bizum</b></button>
          <button type="button" class="opcion" :class="{ elegida: pago.modelo.forma === 'efectivo' }" :aria-pressed="pago.modelo.forma === 'efectivo'" @click="pago.modelo.forma = 'efectivo'"><Icono nombre="efectivo" :tam="18" /><b>Efectivo</b></button>
        </div>
        <small v-if="pago.errores.forma" class="texto-error">{{ pago.errores.forma }}</small>
      </fieldset>
      <fieldset class="elige">
        <legend>¿Qué se le paga?</legend>
        <div class="segmentos" role="group">
          <button type="button" :class="{ elegido: pago.modelo.tipo === 'mes' }" :aria-pressed="pago.modelo.tipo === 'mes'" @click="pago.modelo.tipo = 'mes'">El mes</button>
          <button type="button" :class="{ elegido: pago.modelo.tipo === 'clases' }" :aria-pressed="pago.modelo.tipo === 'clases'" @click="pago.modelo.tipo = 'clases'">Por clases</button>
        </div>
      </fieldset>
      <div v-if="pago.modelo.tipo === 'clases'" class="campos-fila">
        <label class="campo">
          <span>Nº de clases</span>
          <input v-model.number="pago.modelo.clases" type="number" min="1" max="200" inputmode="numeric" :aria-invalid="!!pago.errores.clases" @input="calcularClases" />
          <small v-if="pago.errores.clases" class="texto-error">{{ pago.errores.clases }}</small>
        </label>
        <label class="campo">
          <span>Precio por clase (€)</span>
          <input v-model.number="pago.modelo.precioClase" type="number" min="0" step="0.5" inputmode="decimal" placeholder="Opcional" @input="calcularClases" />
        </label>
      </div>
      <div class="campos-fila">
        <label class="campo">
          <span>{{ pago.modelo.tipo === 'clases' ? 'Total (€)' : '¿Cuánto? (€)' }}</span>
          <input v-model.number="pago.modelo.importe" type="number" min="1" max="10000" step="0.5" inputmode="decimal" :aria-invalid="!!pago.errores.importe" />
          <small v-if="pago.errores.importe" class="texto-error">{{ pago.errores.importe }}</small>
        </label>
        <label class="campo">
          <span>¿De qué mes?</span>
          <input v-model="pago.modelo.mes" type="month" :aria-invalid="!!pago.errores.mes" />
          <small v-if="pago.errores.mes" class="texto-error">{{ pago.errores.mes }}</small>
        </label>
      </div>
      <div class="campos-fila">
        <label class="campo">
          <span>Taller</span>
          <select v-model="pago.modelo.taller">
            <option value="">{{ talleres.length > 1 ? 'Todos sus talleres' : 'Sin taller' }}</option>
            <option v-for="t in talleres" :key="t.id" :value="t.id">{{ t.nombre }}</option>
          </select>
        </label>
        <label class="campo">
          <span>Fecha del pago</span>
          <input v-model="pago.modelo.fecha" type="date" min="2000-01-01" :max="hoy" :aria-invalid="!!pago.errores.fecha" />
          <small v-if="pago.errores.fecha" class="texto-error">{{ pago.errores.fecha }}</small>
        </label>
      </div>
      <label class="campo"><span>Nota (opcional)</span><input v-model="pago.modelo.nota" autocomplete="off" maxlength="500" placeholder="Por ejemplo: incluye una clase de recuperación" /></label>
      <div v-if="repetidos.length" class="aviso-fijo aviso-error" role="alert"><Icono nombre="alerta" /><div>
        <p><b>Ya hay {{ repetidos.length === 1 ? 'un pago' : repetidos.length + ' pagos' }} de {{ nombreMes(pago.modelo.mes) }}:</b> {{ repetidos.map((p) => euros(p.importe) + ' el ' + fechaCorta(p.fecha) + ' (' + p.tallerNombre + ')').join('; ') }}.</p>
        <label class="casilla"><input type="checkbox" v-model="pago.otro" /><span>Es otro pago distinto, quiero guardarlo</span></label>
      </div></div>
      <label class="casilla"><input type="checkbox" v-model="pago.recibi" /><span>Imprimir el recibí para que lo firme</span></label>
      <template #pie>
        <button class="boton boton-secundario" @click="pago.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="repetidos.length > 0 && !pago.otro" @click="guardarPago"><Icono nombre="check" /> Guardar pago</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="anular.abierto" titulo="Anular el pago" @cerrar="anular.abierto = false">
      <template v-if="anular.pago">
        <p>Pago de <b>{{ euros(anular.pago.importe) }}</b> de {{ nombreMes(anular.pago.mes) || 'sin mes' }} ({{ fechaCorta(anular.pago.fecha) }}).</p>
        <p class="nota">No se borra: queda tachado en el histórico con el motivo.</p>
        <label class="campo">
          <span>¿Por qué se anula?</span>
          <input v-model="anular.motivo" autofocus autocomplete="off" maxlength="300" :aria-invalid="!!anular.error" />
          <small v-if="anular.error" class="texto-error">{{ anular.error }}</small>
        </label>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="anular.abierto = false">Cancelar</button>
        <button class="boton boton-peligro" @click="confirmarAnular"><Icono nombre="check" /> Anular el pago</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="editar.abierto" titulo="Cambiar los datos del monitor" @cerrar="editar.abierto = false">
      <div class="formulario">
        <label class="campo">
          <span>Nombre y apellidos</span>
          <input v-model="editar.modelo.nombre" autocomplete="off" :aria-invalid="!!editar.errores.nombre" />
          <small v-if="editar.errores.nombre" class="texto-error">{{ editar.errores.nombre }}</small>
        </label>
        <label class="campo">
          <span>Teléfono</span>
          <input v-model="editar.modelo.telefono" type="tel" inputmode="tel" autocomplete="off" :aria-invalid="!!editar.errores.telefono" />
          <small v-if="editar.errores.telefono" class="texto-error">{{ editar.errores.telefono }}</small>
        </label>
        <label class="campo">
          <span>Nº de socio</span>
          <input v-model.number="editar.modelo.numero_socio" type="number" min="1" inputmode="numeric" autocomplete="off" placeholder="Si no lo sabes, déjalo vacío" :aria-invalid="!!editar.errores.numero_socio" />
          <small v-if="editar.errores.numero_socio" class="texto-error">{{ editar.errores.numero_socio }}</small>
        </label>
        <label class="campo"><span>Nota</span><textarea v-model="editar.modelo.nota" rows="2" maxlength="1000"></textarea></label>
        <div v-if="puede('papelera')" class="zona-borrar">
          <button class="boton boton-texto texto-error" @click="borrar"><Icono nombre="papelera" :tam="18" /> Borrar este monitor</button>
          <p v-if="editar.error" class="texto-error">{{ editar.error }}</p>
        </div>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="editar.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarEditar"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>
  </section>
  <section v-else class="pantalla vacio"><p><b>No encuentro ese monitor.</b></p><button class="boton boton-secundario" @click="ir('monitores')">Volver a Monitores</button></section>`,
};
