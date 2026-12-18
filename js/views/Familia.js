// Ficha de una familia: datos, personas, pagos y el botón grande para cobrar la cuota.
import { computed, reactive, ref } from "vue";
import { store, ANIO, familiaPorId, personasDe, pagosDe, inscripcionesDeFamilia, grupoPorId, tallerPorId, personaPorId, pagoDeInscripcion, esGratis, nombreGrupo, cuotaDe, titular, nombreCompleto, direccion, cpLocalidad, alDia, esActivo, registrarPago, fechaCobroValida, importeAnualValido, IMPORTE_MAXIMO_ANUAL, encolarCarnet, encolarCarnetTaller, avisar, pagosAnuladosDe, anularPago, mandarAPapelera, recuperarDePapelera, revisarFamilia, avisoNumero, revisarPersona, cambiarFamilia, guardarPersona, personaVacia, avisoDni, revisionesDeFamilia, resolverRevision, cambiarCorreoTitular } from "../store.js";
import { puede } from "../api.js";
import { CamposFamilia, CamposPersona } from "../formularios.js";
import { normalizarDni, normalizarCorreo, correoValido } from "../normalizar.js";
import { volver, ir } from "../router.js";
import { fechaCorta, euros, telefonoBonito, hoyMadrid } from "../util.js";
import { Icono, Dialogo } from "../ui.js";
import { BotonWhatsApp, movilWhatsApp, mensaje } from "../whatsapp.js";
import { nombreTipo } from "../revisiones.js";

const ROLES = { titular: "Titular", conyuge: "Cónyuge", hijo: "Hijo/a", otro: "Otro" };
const FORMAS = { transferencia: "Transferencia", bizum: "Bizum", efectivo: "Efectivo", sin_dato: "Sin dato" };

export default {
  components: { Icono, Dialogo, CamposFamilia, CamposPersona, BotonWhatsApp },
  props: { id: String },
  setup(props) {
    const fam = computed(() => familiaPorId.value.get(props.id));
    const personas = computed(() => personasDe.value.get(props.id) || []);
    const pagos = computed(() => [...(pagosDe.value.get(props.id) || []), ...(pagosAnuladosDe.value.get(props.id) || [])]
      .sort((a, b) => b.hasta - a.hasta || b.fecha.localeCompare(a.fecha)));

    // --- Anular un pago (queda en el histórico, tachado) ---
    const anular = reactive({ abierto: false, pago: null, motivo: "", error: "" });
    const pedirAnular = (p) => Object.assign(anular, { abierto: true, pago: p, motivo: "", error: "" });
    const confirmarAnular = () => {
      if (anular.motivo.trim().length < 4) { anular.error = "Escribe brevemente por qué se anula."; return; }
      anularPago(anular.pago.id, anular.motivo);
      anular.abierto = false;
    };

    // --- Cambiar los datos de la familia ---
    const editar = reactive({ abierto: false, modelo: null, errores: {} });
    // El correo de la persona titular también se cambia aquí (Vanesa, 13/12/2026: «si no se pone de primeras, luego ¿no se puede añadir?»)
    const abrirEditar = () => Object.assign(editar, { abierto: true, modelo: reactive({ ...fam.value, correo_titular: titular(fam.value).correo || "" }), errores: {} });
    const guardarEditar = () => {
      const r = revisarFamilia(editar.modelo, props.id);
      const correo = normalizarCorreo(editar.modelo.correo_titular);
      if (correo && !correoValido(correo)) r.errores.correo_titular = "Revisa el correo: tiene que ser como nombre@ejemplo.es.";
      editar.errores = r.errores;
      if (Object.keys(r.errores).length) return;
      cambiarCorreoTitular(props.id, correo);
      const campos = ["numero", "calle", "portal", "piso", "cp", "localidad", "en_barrio", "telefono", "observaciones", "fecha_alta", "baja", "fecha_baja", "cuota_especial", "colaborador"];
      cambiarFamilia(props.id, Object.fromEntries(campos.map((c) => [c, r.datos[c]])));
      editar.abierto = false;
    };

    // --- Baja de la familia: no se borra, queda marcada con la fecha (y se puede deshacer) ---
    const baja = reactive({ abierto: false, fecha: "" });
    const pedirBaja = () => Object.assign(baja, { abierto: true, fecha: hoyMadrid() });
    const confirmarBaja = () => { cambiarFamilia(props.id, { baja: true, fecha_baja: baja.fecha || hoyMadrid() }); baja.abierto = false; };
    const deshacerBaja = () => cambiarFamilia(props.id, { baja: false, fecha_baja: "" });

    // --- Personas: añadir, cambiar o quitar ---
    const persona = reactive({ abierto: false, id: null, modelo: null, errores: {}, quitar: false });
    const abrirPersona = (p = null) => Object.assign(persona, { abierto: true, id: p?.id || null, modelo: reactive(p ? { ...p } : personaVacia(personas.value.length ? "hijo" : "titular")), errores: {}, quitar: false });
    const avisoPersona = computed(() => (persona.modelo ? avisoDni(normalizarDni(persona.modelo.dni).valor, persona.id) : ""));
    const guardarPersonaForm = () => {
      const r = revisarPersona(persona.modelo);
      persona.errores = r.errores;
      if (Object.keys(r.errores).length) return;
      const { rol, nombre, apellidos, dni, nacimiento, telefono, profesion } = r.datos;
      guardarPersona(props.id, persona.id, { rol, nombre, apellidos, dni, nacimiento, telefono, profesion });
      persona.abierto = false;
    };
    const quitarPersona = () => { mandarAPapelera("personas", persona.id); persona.abierto = false; };

    // --- Papelera ---
    const borrar = ref(false);
    const confirmarBorrar = () => { mandarAPapelera("familias", props.id); borrar.value = false; volver("socios"); };
    const recuperar = () => recuperarDePapelera("familias", props.id);

    // --- Cobro de la cuota ---
    const abierto = ref(false);
    const pago = reactive({ desde: 0, anios: 1, forma: "", carnet: false, porAnio: 5, fecha: "" });
    const hoy = hoyMadrid();
    const fechaBien = computed(() => fechaCobroValida(pago.fecha));
    // Por defecto se cobra el primer año que no tiene pagado (desde el actual). También se puede pagar un año
    // anterior si lo quiere pagar (Vanesa, 4/12/2026: «tiene que poder pagarse un año anterior»).
    const aniosSinPagar = computed(() => Math.max(0, ANIO - 1 - (fam.value?.pagado_hasta || 0)));
    const primerAnio = computed(() => Math.max(ANIO, (fam.value?.pagado_hasta || 0) + 1));
    const aniosPosibles = computed(() => { const l = []; for (let a = ANIO - 5; a <= primerAnio.value; a++) l.push(a); return l; });
    const desde = computed(() => pago.desde || primerAnio.value);
    const opcionesAnios = computed(() => [1, 2, 3, 4].map((n) => ({ n, texto: n === 1 ? String(desde.value) : `${desde.value} ${n === 2 ? "y" : "a"} ${desde.value + n - 1}`, detalle: n === 1 ? "un año" : `${n} años` })));
    // Años que ya tiene pagados (pagos no anulados): no se cobran dos veces.
    const yaPagados = computed(() => {
      const s = new Set();
      for (const p of pagosDe.value.get(props.id) || []) for (let a = p.desde; a <= p.hasta; a++) s.add(a);
      return s;
    });
    const repetidos = computed(() => { const l = []; for (let a = desde.value; a < desde.value + pago.anios; a++) if (yaPagados.value.has(a)) l.push(a); return l; });
    const cuota = computed(() => cuotaDe(fam.value));
    const importeBien = computed(() => importeAnualValido(pago.porAnio));
    const total = computed(() => (importeBien.value ? Math.round(pago.porAnio * pago.anios * 100) / 100 : 0));
    const textoCarnet = "Hacer un carnet nuevo (solo si lo ha perdido o ya no caben más sellos)";
    const talleres = computed(() => (inscripcionesDeFamilia.value.get(props.id) || []).map((i) => { const g = grupoPorId.value.get(i.grupo); return { id: i.id, grupo: g.id, taller: tallerPorId.value.get(g.taller).nombre, grupoTexto: nombreGrupo(g), periodo: g.periodo || "", alumno: nombreCompleto(personaPorId.value.get(i.persona)), estado: i.estado, gratis: esGratis(g), pagado: !!pagoDeInscripcion.value.get(i.id), pago: pagoDeInscripcion.value.get(i.id) || null }; }));
    const abrirPago = () => { Object.assign(pago, { desde: primerAnio.value, anios: 1, forma: "", carnet: false, porAnio: cuota.value, fecha: hoyMadrid() }); abierto.value = true; };
    const guardarPago = () => {
      if (!pago.forma || !importeBien.value || !fechaBien.value || repetidos.value.length) return;
      registrarPago(props.id, { desde: desde.value, hasta: desde.value + pago.anios - 1, forma: pago.forma, carnet: pago.carnet, importeAnual: pago.porAnio, fecha: pago.fecha });
      abierto.value = false;
    };
    const porRevisar = computed(() => revisionesDeFamilia(props.id));
    const reimprimir = () => { encolarCarnet(props.id); avisar("Carnet añadido a la cola de impresión."); };
    const textoAnios = (p) => (p.desde === p.hasta ? String(p.desde) : `${p.desde} ${p.hasta - p.desde === 1 ? "y" : "a"} ${p.hasta}`);

    // WhatsApp: el móvil de la familia o, si es un fijo, el primero de sus personas que lo tenga
    const whatsapp = computed(() => {
      if (!fam.value) return null;
      const p = movilWhatsApp(fam.value.telefono) ? null : personas.value.find((x) => movilWhatsApp(x.telefono));
      const quien = p || titular(fam.value);
      const telefono = p ? p.telefono : fam.value.telefono;
      return movilWhatsApp(telefono) ? { telefono, quien: quien ? nombreCompleto(quien) : "Socio nº " + fam.value.numero, pila: quien?.nombre || "" } : null;
    });
    // Datos que faltan (Vanesa, 16/12/2026: «con poner un aviso claro, perfecto»): sin teléfono (ni de la familia
    // ni de nadie de ella) o sin el DNI de la persona titular. Se piden cuando vengan.
    const faltan = computed(() => {
      const f = fam.value;
      if (!f || f.baja || f.en_papelera) return null;
      const tel = !f.telefono && !personas.value.some((p) => p.telefono);
      const t = personas.value.find((p) => p.rol === "titular");
      const dni = !!t && !t.dni;
      if (!tel && !dni) return null;
      return { tel, dni, titular: t, texto: tel && dni ? "el teléfono y el DNI de la persona titular" : tel ? "un teléfono de contacto" : "el DNI de la persona titular" };
    });
    const mensajesFamilia = () => (alDia(fam.value) ? [] : [mensaje("cuota", { nombre: whatsapp.value?.pila, anio: ANIO, cuota: euros(cuotaDe(fam.value)) })]);
    return { faltan, puede, whatsapp, mensajesFamilia, hoy, fechaBien, aniosSinPagar, avisoNumero, baja, pedirBaja, confirmarBaja, deshacerBaja, editar, abrirEditar, guardarEditar, persona, abrirPersona, avisoPersona, guardarPersonaForm, quitarPersona,
      anular, pedirAnular, confirmarAnular, borrar, confirmarBorrar, recuperar,
      store, ANIO, fam, personas, pagos, abierto, pago, primerAnio, aniosPosibles, desde, repetidos, opcionesAnios, cuota, total, importeBien, IMPORTE_MAXIMO_ANUAL, textoCarnet, talleres, ir, abrirPago, guardarPago, reimprimir, encolarCarnetTaller, textoAnios,
      porRevisar, resolverRevision, nombreTipo, titular, nombreCompleto, direccion, cpLocalidad, alDia, esActivo, volver, fechaCorta, euros, telefonoBonito, ROLES, FORMAS };
  },
  template: `<section class="pantalla" v-if="fam">
    <button class="boton boton-texto volver" @click="volver('socios')"><Icono nombre="atras" /> Volver</button>

    <div v-if="fam.en_papelera" class="aviso-fijo aviso-error-fijo" role="status">
      <Icono nombre="papelera" />
      <p>Esta familia está <b>en la papelera</b>. No aparece en las listas.</p>
      <button v-if="puede('papelera') && puede('socios')" class="boton boton-secundario" @click="recuperar"><Icono nombre="reiniciar" /> Recuperar</button>
    </div>

    <div v-if="porRevisar.length" class="aviso-fijo revisiones-ficha" role="status">
      <Icono nombre="alerta" />
      <div>
        <p><b>Al pasar los datos del Access quedó algo por revisar en esta familia:</b></p>
        <ul>
          <li v-for="r in porRevisar" :key="r.id">{{ nombreTipo(r.tipo) }}: {{ r.detalle }} <button class="boton boton-texto" @click="resolverRevision(r.id, 'Revisado desde la ficha')"><Icono nombre="check" :tam="18" /> Ya está</button></li>
        </ul>
      </div>
    </div>

    <div v-if="faltan" class="aviso-fijo aviso-faltan" role="status">
      <Icono nombre="alerta" />
      <div>
        <p><b>Falta {{ faltan.texto }}.</b> Pídeselo cuando venga<template v-if="!puede('socios')"> y pásaselo al administrador para que lo apunte</template>.<template v-if="faltan.tel"> Sin teléfono no se le puede avisar de visitas ni de plazas libres.</template></p>
        <p v-if="puede('socios')" class="acciones-aviso">
          <button v-if="faltan.tel" class="boton boton-secundario" @click="abrirEditar"><Icono nombre="telefono" :tam="18" /> Poner el teléfono</button>
          <button v-if="faltan.dni" class="boton boton-secundario" @click="abrirPersona(faltan.titular)"><Icono nombre="editar" :tam="18" /> Poner el DNI</button>
        </p>
      </div>
    </div>

    <header class="ficha-cab">
      <div class="ficha-num"><small>Socio nº</small><b>{{ fam.numero }}</b></div>
      <div class="ficha-titulo">
        <h1>{{ nombreCompleto(titular(fam)) }}</h1>
        <p>
          <span v-if="alDia(fam)" class="estado estado-ok"><Icono nombre="check" :tam="18" /> Pagado hasta {{ fam.pagado_hasta }}</span>
          <span v-else class="estado estado-impago"><Icono nombre="alerta" :tam="18" /> Sin pagar {{ ANIO }} · último pago {{ fam.pagado_hasta || '—' }}</span>
          <span v-if="pagos.find((p) => !p.anulado)" class="estado estado-neutro">Último cobro: {{ fechaCorta(pagos.find((p) => !p.anulado).fecha) }}</span>
          <span class="estado estado-neutro">{{ fam.en_barrio ? 'Del barrio' : 'De fuera del barrio' }}</span>
          <span v-if="!esActivo(fam)" class="estado estado-neutro">No activo</span>
          <span v-if="fam.colaborador" class="estado estado-neutro">Colaborador</span>
          <span v-if="fam.baja" class="estado estado-impago">De baja{{ fam.fecha_baja ? ' desde ' + fechaCorta(fam.fecha_baja) : '' }}</span>
        </p>
      </div>
    </header>

    <div v-if="puede('general')" class="acciones-ficha">
      <button class="boton boton-principal boton-enorme" @click="abrirPago">
        <Icono nombre="euro" :tam="18" /> {{ alDia(fam) ? 'Cobrar ' + primerAnio + ' por adelantado' : 'Cobrar la cuota de ' + ANIO }}
      </button>
      <button class="boton boton-secundario" @click="reimprimir"><Icono nombre="carnet" /> Imprimir carnet otra vez</button>
    </div>

    <div class="ficha-rejilla">
      <section class="tarjeta">
        <div class="tarjeta-cab"><h2>Datos de contacto</h2><button v-if="puede('socios')" class="boton boton-texto" @click="abrirEditar">Cambiar datos</button></div>
        <dl class="datos">
          <div><dt>Dirección</dt><dd>{{ direccion(fam) }}<br>{{ cpLocalidad(fam) }}</dd></div>
          <div v-if="titular(fam).correo"><dt>Correo</dt><dd><a :href="'mailto:' + titular(fam).correo" class="enlace-tel"><Icono nombre="correo" :tam="20" /> {{ titular(fam).correo }}</a></dd></div>
          <div><dt>Teléfono</dt><dd v-if="fam.telefono" class="telefono-con-whatsapp"><a :href="'tel:' + fam.telefono" class="enlace-tel"><Icono nombre="telefono" :tam="20" /> {{ telefonoBonito(fam.telefono) }}</a></dd><dd v-else class="falta">Sin teléfono</dd>
            <dd v-if="whatsapp" class="telefono-con-whatsapp whatsapp-aparte"><BotonWhatsApp :telefono="whatsapp.telefono" :quien="whatsapp.quien" :mensajes="mensajesFamilia" :texto="'WhatsApp' + (whatsapp.telefono !== fam.telefono ? ' (' + whatsapp.pila + ')' : '')" /></dd></div>
          <div><dt>Socio desde</dt><dd>{{ fechaCorta(fam.fecha_alta) }}</dd></div>
          <div v-if="fam.observaciones"><dt>Observaciones</dt><dd>{{ fam.observaciones }}</dd></div>
        </dl>
      </section>

      <section class="tarjeta">
        <div class="tarjeta-cab"><h2>Personas de la familia <small>({{ personas.length }})</small></h2><button v-if="puede('socios')" class="boton boton-texto" @click="abrirPersona()"><Icono nombre="mas" /> Añadir</button></div>
        <ul class="personas">
          <li v-for="p in personas" :key="p.id">
            <button class="persona-boton" :disabled="!puede('socios')" @click="abrirPersona(p)" :aria-label="(puede('socios') ? 'Cambiar los datos de ' : '') + nombreCompleto(p)">
              <span class="persona-icono"><Icono nombre="persona" :tam="22" /></span>
              <span class="persona-datos"><b>{{ nombreCompleto(p) }}</b><span>{{ ROLES[p.rol] }}<template v-if="p.dni"> · DNI {{ p.dni }}</template><template v-if="p.telefono"> · {{ telefonoBonito(p.telefono) }}</template></span></span>
              <Icono v-if="puede('socios')" nombre="flecha" />
            </button>
          </li>
        </ul>
      </section>

      <section v-if="puede('general')" class="tarjeta tarjeta-ancha">
        <h2>Talleres <small>({{ talleres.length }})</small></h2>
        <p v-if="!talleres.length" class="nota">Nadie de esta familia está apuntado a un taller.</p>
        <ul v-else class="lista-simple">
          <li v-for="t in talleres" :key="t.id" class="fila-con-boton">
            <button class="fila-enlace" @click="ir('grupo/' + t.grupo)">
              <span class="fila-enlace-texto"><b>{{ t.taller }} · {{ t.alumno }}</b><span>{{ t.grupoTexto }}<template v-if="t.periodo"> · {{ t.periodo }}</template><template v-if="t.estado === 'lista_espera'"> · en lista de espera</template></span></span>
              <span v-if="t.estado === 'lista_espera'" class="estado estado-neutro">En espera</span>
              <span v-else-if="t.pagado" class="estado estado-ok"><Icono nombre="check" :tam="18" /> Pagado {{ euros(t.pago.importe) }} · {{ fechaCorta(t.pago.fecha) }}</span>
              <span v-else-if="t.gratis" class="estado estado-ok"><Icono nombre="check" :tam="18" /> Gratis</span>
              <span v-else class="estado estado-impago"><Icono nombre="alerta" :tam="18" /> Sin pagar</span>
              <Icono nombre="flecha" />
            </button>
            <button v-if="t.pagado" type="button" class="boton-icono boton-carnet" :aria-label="'Imprimir otra vez el carnet de ' + t.taller + ' de ' + t.alumno" title="Imprimir el carnet otra vez" @click="encolarCarnetTaller(t.id)"><Icono nombre="carnet" :tam="20" /></button>
          </li>
        </ul>
      </section>

      <section v-if="puede('general')" class="tarjeta tarjeta-ancha">
        <h2>Pagos de la cuota</h2>
        <p class="nota">Los pagos no se borran ni se cambian: cada uno guarda el importe de su momento. Si uno está mal, se anula y queda tachado.</p>
        <table class="tabla">
          <thead><tr><th>Años</th><th>Importe</th><th>Forma de pago</th><th>Fecha</th><th><span class="solo-lectores">Acciones</span></th></tr></thead>
          <tbody>
            <tr v-for="p in pagos" :key="p.id" :class="{ 'pago-anulado': p.anulado }">
              <td data-titulo="Años"><b>{{ textoAnios(p) }}</b><template v-if="p.anulado"><br><span class="estado estado-impago">Anulado</span></template></td>
              <td data-titulo="Importe"><span class="tachable">{{ euros(p.importe) }}</span></td>
              <td data-titulo="Forma de pago"><span :class="{ falta: p.forma === 'sin_dato' }">{{ FORMAS[p.forma] }}</span><small v-if="p.origen === 'importado'" class="origen"> (del Access)</small></td>
              <td data-titulo="Fecha">{{ p.origen === 'importado' ? '—' : fechaCorta(p.fecha) }}</td>
              <td data-titulo="">
                <small v-if="p.anulado" class="nota">Motivo: {{ p.motivo_anulacion }}</small>
                <button v-else-if="puede('anular')" class="boton boton-texto" @click="pedirAnular(p)">Anular</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>

    <div v-if="!fam.en_papelera && puede('socios')" class="zona-borrar">
      <button class="boton boton-texto" @click="abrirEditar"><Icono nombre="ajustes" /> Cambiar nº de socio</button>
      <button v-if="!fam.baja" class="boton boton-texto texto-baja" @click="pedirBaja"><Icono nombre="salir" /> Dar de baja</button>
      <button v-else class="boton boton-texto" @click="deshacerBaja"><Icono nombre="reiniciar" /> Volver a dar de alta</button>
      <button v-if="puede('papelera')" class="boton boton-texto" @click="borrar = true"><Icono nombre="papelera" /> Borrar esta familia</button>
    </div>

    <Dialogo :abierto="baja.abierto" titulo="Dar de baja" @cerrar="baja.abierto = false">
      <p>La familia nº <b>{{ fam.numero }}</b> ({{ nombreCompleto(titular(fam)) }}) quedará <b>de baja</b>. <b>No se borra nada</b>: sus datos y pagos se guardan y se puede volver a dar de alta.</p>
        <p v-if="talleres.length" class="texto-aviso">Está apuntada en talleres ({{ talleres.length }}): dejará de ocupar plaza y de salir en las listas, igual que en las visitas y excursiones que estén por venir. Si hay que devolverle dinero, hacedlo antes.</p>
        <p v-else class="nota">Si tenía visitas o excursiones por venir, dejará de ocupar plaza. Si hay que devolverle dinero, hacedlo antes.</p>
      <label class="campo campo-corto"><span>Fecha de baja</span><input v-model="baja.fecha" type="date" /></label>
      <template #pie>
        <button class="boton boton-secundario" @click="baja.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="confirmarBaja"><Icono nombre="check" /> Dar de baja</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="editar.abierto" titulo="Cambiar los datos de la familia" @cerrar="editar.abierto = false">
      <CamposFamilia v-if="editar.modelo" :modelo="editar.modelo" :errores="editar.errores" :con-correo="true" :aviso-numero="avisoNumero(editar.modelo.numero, id)" />
      <p v-if="Object.keys(editar.errores).length" class="texto-error" role="alert">Hay algo que revisar: está marcado en rojo.</p>
      <template #pie>
        <button class="boton boton-secundario" @click="editar.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarEditar"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="persona.abierto" :titulo="persona.id ? 'Cambiar los datos de la persona' : 'Añadir una persona a la familia'" @cerrar="persona.abierto = false">
      <template v-if="!persona.quitar">
        <CamposPersona v-if="persona.modelo" :modelo="persona.modelo" :errores="persona.errores" :aviso="avisoPersona" />
        <p v-if="Object.keys(persona.errores).length" class="texto-error" role="alert">Hay algo que revisar: está marcado en rojo.</p>
        <button v-if="persona.id && puede('papelera')" class="boton boton-texto texto-peligro" @click="persona.quitar = true"><Icono nombre="papelera" /> Quitar de la familia</button>
      </template>
      <template v-else>
        <p>¿Quitar a <b>{{ nombreCompleto(persona.modelo) }}</b> de la familia?</p>
        <p v-if="persona.modelo.rol === 'titular'" class="aviso-fijo aviso-peque"><Icono nombre="alerta" /> <span>Es el titular. Antes, conviene marcar a otra persona como titular.</span></p>
        <p class="nota">Va a la papelera: se puede recuperar durante 30 días.</p>
      </template>
      <template #pie>
        <template v-if="!persona.quitar">
          <button class="boton boton-secundario" @click="persona.abierto = false">Cancelar</button>
          <button class="boton boton-principal" @click="guardarPersonaForm"><Icono nombre="check" /> Guardar</button>
        </template>
        <template v-else>
          <button class="boton boton-secundario" @click="persona.quitar = false">No, volver</button>
          <button class="boton boton-principal boton-peligro" @click="quitarPersona"><Icono nombre="papelera" /> Quitar</button>
        </template>
      </template>
    </Dialogo>

    <Dialogo :abierto="anular.abierto" titulo="Anular un pago" @cerrar="anular.abierto = false">
      <p v-if="anular.pago">Pago de <b>{{ textoAnios(anular.pago) }}</b> · {{ euros(anular.pago.importe) }} · {{ fechaCorta(anular.pago.fecha) }}</p>
      <p class="nota">No se borra: queda en el histórico, tachado, con el motivo. «Pagado hasta» se vuelve a calcular.</p>
      <label class="campo"><span>¿Por qué se anula?</span><input v-model="anular.motivo" maxlength="300" placeholder="Por ejemplo: apuntado en la familia equivocada" /></label>
      <p v-if="anular.error" class="texto-error" role="alert">{{ anular.error }}</p>
      <template #pie>
        <button class="boton boton-secundario" @click="anular.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="confirmarAnular"><Icono nombre="check" /> Anular el pago</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="borrar" titulo="Borrar esta familia" @cerrar="borrar = false">
      <p>Socio nº <b>{{ fam.numero }}</b> · {{ nombreCompleto(titular(fam)) }}</p>
      <p>Irá a la <b>papelera</b> con sus personas y pagos. Durante 30 días se puede recuperar tal como estaba; después se elimina.</p>
      <template #pie>
        <button class="boton boton-secundario" @click="borrar = false">Cancelar</button>
        <button class="boton boton-principal boton-peligro" @click="confirmarBorrar"><Icono nombre="papelera" /> Mandar a la papelera</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="abierto" titulo="Cobrar la cuota de socio" @cerrar="abierto = false">
      <div class="cobro-cuota">
      <p class="dialogo-quien">Socio nº <b>{{ fam.numero }}</b> · {{ nombreCompleto(titular(fam)) }}</p>
      <p v-if="faltan" class="texto-aviso"><Icono nombre="alerta" :tam="18" /> Aprovecha para pedirle {{ faltan.texto }}.</p>

      <fieldset class="elige">
        <legend>¿Qué años paga?</legend>
        <label class="campo campo-en-linea">
          <span>Desde el año</span>
          <select v-model.number="pago.desde">
            <option v-for="a in aniosPosibles" :key="a" :value="a">{{ a }}{{ a < ANIO ? ' (anterior)' : a === ANIO ? ' (este año)' : '' }}</option>
          </select>
        </label>
        <div class="opciones-grandes opciones-anios">
          <button v-for="o in opcionesAnios" :key="o.n" type="button" class="opcion" :class="{ elegida: pago.anios === o.n }" :aria-pressed="pago.anios === o.n" @click="pago.anios = o.n">
            <b>{{ o.texto }}</b><small>{{ o.detalle }}</small>
          </button>
        </div>
        <p v-if="repetidos.length" class="texto-error">Ya tiene pagado {{ repetidos.join(', ') }}. Elige otros años.</p>
        <p v-else-if="desde < ANIO" class="nota">Paga un año anterior ({{ desde }}). Se guarda como pago de ese año.</p>
        <p v-else-if="aniosSinPagar" class="nota">Último pago: {{ fam.pagado_hasta || 'ninguno' }}. Para cobrar un año anterior, elígelo arriba.</p>
      </fieldset>

      <fieldset class="elige">
        <legend>¿Cómo ha pagado?</legend>
        <div class="opciones-grandes">
          <button type="button" class="opcion" :class="{ elegida: pago.forma === 'transferencia' }" :aria-pressed="pago.forma === 'transferencia'" @click="pago.forma = 'transferencia'">
            <Icono nombre="transferencia" :tam="18" /><b>Transferencia</b>
          </button>
          <button type="button" class="opcion" :class="{ elegida: pago.forma === 'bizum' }" :aria-pressed="pago.forma === 'bizum'" @click="pago.forma = 'bizum'">
            <Icono nombre="bizum" :tam="18" /><b>Bizum</b>
          </button>
          <button type="button" class="opcion" :class="{ elegida: pago.forma === 'efectivo' }" :aria-pressed="pago.forma === 'efectivo'" @click="pago.forma = 'efectivo'">
            <Icono nombre="efectivo" :tam="18" /><b>Efectivo</b>
          </button>
        </div>
      </fieldset>

      <div class="campos-fila">
      <label class="campo">
        <span>¿Cuánto paga al año? (€)</span>
        <input v-model.number="pago.porAnio" type="number" min="0.5" :max="IMPORTE_MAXIMO_ANUAL" step="0.5" inputmode="decimal" :aria-invalid="!importeBien" />
        <small v-if="!importeBien" class="texto-error">Escribe una cantidad entre 0,50 y {{ IMPORTE_MAXIMO_ANUAL }} €.</small>
        <small v-else-if="pago.porAnio !== store.ajustes.cuota" class="nota">La cuota normal es {{ euros(store.ajustes.cuota) }}. Se guarda lo que ha pagado.</small>
      </label>

      <label class="campo">
        <span>Fecha del cobro</span>
        <input v-model="pago.fecha" type="date" min="2000-01-01" :max="hoy" :aria-invalid="!fechaBien" />
        <small v-if="!fechaBien" class="texto-error">Pon una fecha de hoy o anterior.</small>
      </label>
      </div>

      <label class="casilla">
        <input type="checkbox" v-model="pago.carnet" />
        <span>{{ textoCarnet }}</span>
      </label>

      <p class="total">Total: <b>{{ euros(total) }}</b></p>
      </div>

      <template #pie>
        <button class="boton boton-secundario" @click="abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="!pago.forma || !importeBien || !fechaBien || repetidos.length > 0" @click="guardarPago">
          <Icono nombre="check" /> {{ pago.forma ? 'Guardar pago' : 'Elige cómo ha pagado' }}
        </button>
      </template>
    </Dialogo>
  </section>
  <section v-else class="pantalla vacio">
    <p><b>No encuentro esa familia.</b></p>
    <button class="boton boton-secundario" @click="volver('socios')">Volver a Socios</button>
  </section>`,
};
