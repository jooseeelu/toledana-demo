// Una visita guiada: datos, cómo va, apuntadas (con filtros y acompañantes por nombre) y lista de espera.
// Botones grandes para marcar pagado, no fue y avisada (con día y hora del aviso).
import { computed, reactive, ref } from "vue";
import { store, ANIO, visitaPorId, reservasDe, familiaPorId, personaPorId, personasDe, titular, nombreCompleto, resumenVisita, cambiarReserva, avisar,
  familiasVivas, buscar, personaBuscada, alDia, enEspera, quienesVan, nombresAcompanantes, textoAviso, revisarVisita, guardarVisita, borrarVisita,
  reservarVisita, cambiarAcompanantes, pasarAApuntadas, cancelarReserva, anotar } from "../store.js";
import { pdfHojaVisita } from "../hojaVisita.js";
import { nombreExportacion, abrirPdf } from "../exportar.js";
import { CamposVisita } from "../formularios.js";
import { ir } from "../router.js";
import { fechaDeTexto, telefonoBonito, euros, plural, fechaCorta, normal, hoyMadrid } from "../util.js";
import { Icono, Dialogo } from "../ui.js";
import { BotonWhatsApp, mensaje } from "../whatsapp.js";

const ESTADOS = [
  { valor: "pagado", texto: "Pagado", icono: "check" },
  { valor: "no_pagado", texto: "Sin pagar", icono: "alerta" },
  { valor: "no_fue", texto: "No fue", icono: "cerrar" },
];
const ROLES = { titular: "Titular", conyuge: "Cónyuge", hijo: "Hijo/a", otro: "Otro" };

// Quién acompaña: se marcan personas de la familia o se escribe el nombre de cualquier otra.
const EditorAcompanantes = {
  components: { Icono },
  props: { lista: Array, familia: String, persona: String },
  setup(props) {
    const otro = ref("");
    const deLaFamilia = computed(() => (personasDe.value.get(props.familia) || []).filter((p) => p.id !== props.persona).map((p) => nombreCompleto(p)));
    const esta = (n) => props.lista.some((x) => normal(x) === normal(n));
    const alternar = (n) => { const i = props.lista.findIndex((x) => normal(x) === normal(n)); if (i >= 0) props.lista.splice(i, 1); else props.lista.push(n); };
    const anadir = () => { const n = otro.value.trim(); if (n && !esta(n)) props.lista.push(n.slice(0, 80)); otro.value = ""; };
    const quitar = (i) => props.lista.splice(i, 1);
    return { otro, deLaFamilia, esta, alternar, anadir, quitar };
  },
  template: `<fieldset class="elige">
    <legend>¿Va con alguien? <small>(opcional)</small></legend>
    <div v-if="deLaFamilia.length" class="chips-elegir">
      <button v-for="n in deLaFamilia" :key="n" type="button" class="chip-elegir" :class="{ elegido: esta(n) }" :aria-pressed="esta(n)" @click="alternar(n)">
        <Icono v-if="esta(n)" nombre="check" :tam="14" />{{ n }}
      </button>
    </div>
    <div class="fila-anadir">
      <input v-model="otro" maxlength="80" autocomplete="off" placeholder="Nombre de otra persona" aria-label="Nombre del acompañante" @keydown.enter.prevent="anadir" />
      <button type="button" class="boton boton-secundario" :disabled="!otro.trim()" @click="anadir"><Icono nombre="mas" :tam="18" /> Añadir</button>
    </div>
    <ul v-if="lista.length" class="lista-acompanantes">
      <li v-for="(n, i) in lista" :key="n"><span>{{ n }}</span><button type="button" class="boton-icono" :aria-label="'Quitar a ' + n" @click="quitar(i)"><Icono nombre="cerrar" :tam="16" /></button></li>
    </ul>
  </fieldset>`,
};

const FILTROS = [
  { valor: "todas", texto: "Todas", cumple: () => true },
  { valor: "pagado", texto: "Pagado", cumple: (x) => x.estado === "pagado" },
  { valor: "no_pagado", texto: "Sin pagar", cumple: (x) => x.estado === "no_pagado" },
  { valor: "avisadas", texto: "Avisadas", cumple: (x) => !!x.avisada },
  { valor: "sin_avisar", texto: "Sin avisar", cumple: (x) => !x.avisada },
  { valor: "no_fue", texto: "No fue", cumple: (x) => x.estado === "no_fue" },
];

export default {
  components: { Icono, Dialogo, CamposVisita, EditorAcompanantes, BotonWhatsApp },
  props: { id: String },
  setup(props) {
    const visita = computed(() => visitaPorId.value.get(props.id));
    const r = computed(() => resumenVisita(visita.value));
    const filas = computed(() => (reservasDe.value.get(props.id) || []).map((x) => {
      const f = familiaPorId.value.get(x.familia);
      const quien = personaPorId.value.get(x.persona) || titular(f);
      const nombre = nombreCompleto(quien);
      return { ...x, numero: f.numero, telefono: f.telefono, nombre, pila: quien?.nombre || "", quienes: quienesVan(x, nombre) };
    }));
    const apuntadas = computed(() => filas.value.filter((x) => !enEspera(x)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
    const espera = computed(() => filas.value.filter(enEspera)); // por orden de llegada
    const fecha = computed(() => fechaDeTexto(visita.value.fecha));

    // --- Filtros de las apuntadas ---
    const filtro = ref("todas");
    const cuenta = (f) => apuntadas.value.filter(f.cumple).length;
    const vistas = computed(() => apuntadas.value.filter(FILTROS.find((f) => f.valor === filtro.value).cumple));

    const marcar = (fila, estado) => cambiarReserva(fila.id, { estado });
    const alternarAviso = (fila) => cambiarReserva(fila.id, { avisada: fila.avisada ? "" : true });
    // Hoja para llevar el día de la visita (PDF). Lleva teléfonos: se anota en el registro.
    const PAGO = { pagado: "Pagado", no_pagado: "SIN PAGAR", no_fue: "No fue" };
    const avisoCorto = (a) => { const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})$/.exec(a || ""); return m ? `${m[3]}/${m[2]} ${m[4]}` : a || ""; };
    const fila = (x) => ({ quienes: x.quienes, numero: x.numero, telefono: telefonoBonito(x.telefono || ""), personas: x.personas, pago: PAGO[x.estado] || "", avisada: avisoCorto(x.avisada) });
    const hoja = () => {
      const v = visita.value;
      const datos = {
        titulo: v.titulo,
        lineas: [
          fecha.value[0].toUpperCase() + fecha.value.slice(1) + (v.hora ? `, a las ${v.hora}` : ""),
          v.punto ? `Punto de encuentro: ${v.punto}` : "",
          [`Guías: ${v.guias}`, v.precio ? `${euros(v.precio)} por persona` : "Gratis"].join(" · "),
          v.nota || "",
        ].filter(Boolean),
        resumen: `${plural(r.value.personas, "persona", "personas")} de ${v.plazas} plazas · ${r.value.pagado} pagadas · ${r.value.no_pagado} sin pagar${r.value.espera ? ` · ${r.value.espera} en espera` : ""}`,
        apuntadas: apuntadas.value.map(fila),
        espera: espera.value.map(fila),
        impreso: fechaCorta(hoyMadrid()),
      };
      abrirPdf(pdfHojaVisita(datos), nombreExportacion("Hoja-visita", v.titulo, v.fecha, "pdf"));
      anotar("Imprimió la hoja de una visita", `${v.titulo} (${fechaCorta(v.fecha)}) · ${plural(apuntadas.value.length + espera.value.length, "reserva", "reservas")}`);
    };

    // --- Apuntar a alguien (solo familias socias) ---
    const alta = reactive({ abierto: false, texto: "", familia: null, persona: "", acompanantes: [], nota: "", error: "" });
    const abrirAlta = () => Object.assign(alta, { abierto: true, texto: "", familia: null, persona: "", acompanantes: [], nota: "", error: "" });
    // Un nº de socio se busca desde la primera cifra («7») y solo sale ese socio; un nombre, desde 2 letras.
    const numeroBuscado = computed(() => (/^\d{1,4}$/.test(alta.texto.trim()) ? alta.texto.trim() : ""));
    const buscando = computed(() => alta.texto.trim().length >= 2 || !!numeroBuscado.value);
    const resultados = computed(() => (!buscando.value ? [] : buscar(familiasVivas.value, alta.texto).slice(0, 6)));
    const elegirFamilia = (f) => {
      Object.assign(alta, { familia: f, error: "", acompanantes: [] });
      const ps = personasDe.value.get(f.id) || [], buscada = personaBuscada(f, alta.texto);
      alta.persona = buscada ? buscada.id : ps.length === 1 ? ps[0].id : "";
    };
    const permiso = computed(() => (!alta.familia || alDia(alta.familia) ? { ok: true }
      : { ok: false, motivo: `La familia nº ${alta.familia.numero} no ha pagado la cuota de socio de ${ANIO}. Para apuntarse a una visita hay que tener pagada la cuota del año.` }));
    const personasFamilia = computed(() => (alta.familia ? personasDe.value.get(alta.familia.id) || [] : []));
    const elegirPersona = (id) => { alta.persona = id; const n = nombreCompleto(personaPorId.value.get(id)); alta.acompanantes = alta.acompanantes.filter((x) => normal(x) !== normal(n)); };
    const iranAlta = computed(() => 1 + alta.acompanantes.length);
    const apuntar = () => {
      const res = reservarVisita(props.id, { familia: alta.familia.id, persona: alta.persona, acompanantes: alta.acompanantes, nota: alta.nota });
      if (res.ok) alta.abierto = false; else alta.error = res.motivo;
    };
    const irAFicha = () => { const id = alta.familia.id; alta.abierto = false; ir("familia/" + id); };

    // --- Cambiar quién va (acompañantes) y la nota de una reserva ---
    const edita = reactive({ abierto: false, fila: null, acompanantes: [], nota: "" });
    const abrirEdita = (fila) => Object.assign(edita, { abierto: true, fila, acompanantes: nombresAcompanantes(fila), nota: fila.nota || "" });
    const guardarEdita = () => { cambiarAcompanantes(edita.fila.id, edita.acompanantes, edita.nota); edita.abierto = false; };

    // --- Cancelar una reserva o quitar de la espera (no se borra: queda como cancelada) ---
    const cancela = reactive({ abierto: false, fila: null });
    const pedirCancelar = (fila) => Object.assign(cancela, { abierto: true, fila });
    const confirmarCancelar = () => { cancelarReserva(cancela.fila.id); cancela.abierto = false; };

    // --- Cambiar los datos de la visita ---
    const editar = reactive({ abierto: false, modelo: {}, errores: {}, error: "" });
    const abrirEditar = () => Object.assign(editar, { abierto: true, modelo: { ...visita.value }, errores: {}, error: "" });
    const guardarEditar = () => {
      const { errores, datos } = revisarVisita(editar.modelo);
      editar.errores = errores;
      if (Object.keys(errores).length) return;
      guardarVisita(props.id, datos);
      editar.abierto = false;
    };
    const borrar = () => {
      const res = borrarVisita(props.id);
      if (!res.ok) { editar.error = res.motivo; return; }
      editar.abierto = false;
      ir("visitas");
    };

    // Mensajes de WhatsApp
    const cuandoVisita = () => { const v = visita.value; return "el " + fechaDeTexto(v.fecha, { weekday: "long", day: "numeric", month: "long" }).replace(",", "") + (v.hora ? " a las " + v.hora : ""); };
    const mensajesAviso = (x) => () => {
      const v = visita.value, precio = v.precio ? euros(x.personas * v.precio) + (x.personas > 1 ? " (" + euros(v.precio) + " por persona)" : "") : "gratis";
      return [mensaje("visita", { nombre: x.pila, visita: v.titulo, cuando: cuandoVisita(), punto: v.punto || "por confirmar", personas: plural(x.personas, "persona", "personas"), precio })];
    };
    const mensajesPlaza = (x) => () => [mensaje("plaza_visita", { nombre: x.pila, visita: visita.value.titulo, cuando: cuandoVisita() })];
    const marcarAvisada = (x) => () => { if (!x.avisada) cambiarReserva(x.id, { avisada: true }); };
    return { numeroBuscado, buscando, mensajesAviso, mensajesPlaza, marcarAvisada, store, ANIO, visita, r, apuntadas, espera, fecha, FILTROS, filtro, cuenta, vistas, marcar, alternarAviso, hoja, alta, abrirAlta, resultados, elegirFamilia,
      permiso, personasFamilia, elegirPersona, iranAlta, apuntar, irAFicha, edita, abrirEdita, guardarEdita, cancela, pedirCancelar, confirmarCancelar,
      editar, abrirEditar, guardarEditar, borrar, pasarAApuntadas, textoAviso, ESTADOS, ROLES, ir, telefonoBonito, euros, plural, fechaCorta, nombreCompleto, titular, alDia, personaBuscada };
  },
  template: `<section class="pantalla" v-if="visita">
    <button class="boton boton-texto volver" @click="ir('visitas')"><Icono nombre="atras" /> Todas las visitas</button>
    <header class="cabecera-pantalla">
      <div>
        <h1>{{ visita.titulo }}</h1>
        <p class="subtitulo primera-mayuscula">{{ fecha }}<template v-if="visita.hora">, a las {{ visita.hora }}</template></p>
      </div>
      <div class="acciones-lista">
        <button class="boton boton-secundario" @click="abrirEditar"><Icono nombre="editar" :tam="18" /> Cambiar la visita</button>
      </div>
    </header>

    <div class="ficha-rejilla">
      <section class="tarjeta">
        <h2>Datos de la visita</h2>
        <dl class="datos">
          <div><dt>Punto de encuentro</dt><dd>{{ visita.punto || '—' }}</dd></div>
          <div><dt>Guías</dt><dd>{{ visita.guias }}</dd></div>
          <div><dt>Precio</dt><dd>{{ visita.precio ? euros(visita.precio) + ' por persona' : 'Gratis' }}</dd></div>
          <div v-if="visita.nota"><dt>Nota</dt><dd>{{ visita.nota }}</dd></div>
        </dl>
      </section>
      <section class="tarjeta">
        <h2>Cómo va</h2>
        <ul class="lista-cifras">
          <li><span>Personas apuntadas</span><b>{{ r.personas }} <small>de {{ visita.plazas }}</small></b></li>
          <li><span>Reservas pagadas</span><b class="texto-ok">{{ r.pagado }}</b></li>
          <li><span>Sin pagar</span><b class="texto-error">{{ r.no_pagado }}</b></li>
          <li><span>No fueron</span><b>{{ r.no_fue }}</b></li>
          <li><span>Avisadas</span><b>{{ r.avisadas }} <small>de {{ r.reservas }}</small></b></li>
          <li><span>En lista de espera</span><b>{{ r.espera }}<small v-if="r.espera"> ({{ plural(r.personasEspera, 'persona', 'personas') }})</small></b></li>
        </ul>
      </section>
    </div>

    <div class="acciones-ficha">
      <button class="boton boton-principal boton-enorme" @click="abrirAlta"><Icono nombre="mas" :tam="18" /> Apuntar a alguien</button>
      <button class="boton boton-secundario" @click="hoja"><Icono nombre="imprimir" /> Hoja de la visita</button>
    </div>

    <section class="tarjeta">
      <h2>Apuntadas <small>({{ apuntadas.length }} {{ apuntadas.length === 1 ? 'reserva' : 'reservas' }}, {{ plural(r.personas, 'persona', 'personas') }})</small></h2>
      <div v-if="apuntadas.length" class="chips-elegir filtros-reservas" role="group" aria-label="Ver reservas">
        <button v-for="f in FILTROS" :key="f.valor" type="button" class="chip-elegir" :class="{ elegido: filtro === f.valor }" :aria-pressed="filtro === f.valor" @click="filtro = f.valor">{{ f.texto }} ({{ cuenta(f) }})</button>
      </div>
      <p v-if="!apuntadas.length" class="nota">Todavía no hay nadie apuntado. Pulsa «Apuntar a alguien».</p>
      <p v-else-if="!vistas.length" class="nota">No hay ninguna reserva así.</p>
      <ul class="reservas">
        <li v-for="x in vistas" :key="x.id" class="reserva" :class="{ impago: x.estado === 'no_pagado' }">
          <div class="reserva-datos">
            <b>{{ x.quienes }}</b>
            <span>Socio nº {{ x.numero }} · {{ plural(x.personas, 'persona', 'personas') }}<template v-if="x.personas > 1 && visita.precio"> · {{ euros(x.personas * visita.precio) }}</template></span>
            <span v-if="x.estado === 'pagado' && x.fecha_pago" class="texto-ok fecha-pago"><Icono nombre="check" :tam="14" /> Pagó el {{ fechaCorta(x.fecha_pago) }}</span>
            <span v-if="x.nota" class="alumno-nota">«{{ x.nota }}»</span>
            <span v-if="x.telefono" class="telefono-con-whatsapp">
              <a class="enlace-tel" :href="'tel:' + x.telefono"><Icono nombre="telefono" :tam="20" /> {{ telefonoBonito(x.telefono) }}</a>
              <BotonWhatsApp :telefono="x.telefono" :quien="x.nombre" :mensajes="mensajesAviso(x)" :marcar="marcarAvisada(x)" :texto-marcar="x.avisada ? 'Ya estaba avisada' : 'Marcar como avisada'" texto="WhatsApp" />
            </span>
          </div>
          <div class="reserva-acciones">
            <div class="segmentado" role="group" :aria-label="'Estado de la reserva de ' + x.nombre">
              <button v-for="e in ESTADOS" :key="e.valor" type="button" :class="['seg-' + e.valor, { elegido: x.estado === e.valor }]" :aria-pressed="x.estado === e.valor" @click="marcar(x, e.valor)">
                <Icono :nombre="e.icono" :tam="18" /> {{ e.texto }}
              </button>
            </div>
            <button type="button" class="boton-aviso" :class="{ hecho: x.avisada }" :aria-pressed="!!x.avisada" @click="alternarAviso(x)">
              <Icono :nombre="x.avisada ? 'check' : 'telefono'" :tam="20" /> {{ x.avisada ? 'Avisada ' + textoAviso(x.avisada) : 'Marcar como avisada' }}
            </button>
            <div class="reserva-mas">
              <button type="button" class="boton boton-texto" @click="abrirEdita(x)"><Icono nombre="editar" :tam="16" /> Acompañantes y nota</button>
              <button type="button" class="boton boton-texto texto-error" @click="pedirCancelar(x)"><Icono nombre="cerrar" :tam="16" /> Cancelar</button>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <section class="tarjeta">
      <h2>Reservas en lista de espera <small>({{ espera.length }})</small></h2>
      <p v-if="espera.length && r.libres" class="aviso-fijo aviso-plaza"><Icono nombre="info" /> <span>{{ r.libres === 1 ? 'Queda 1 plaza libre' : 'Quedan ' + r.libres + ' plazas libres' }}: llama a la primera de la lista y, si quiere ir, pulsa «Pasar a apuntadas».</span></p>
      <p v-else class="nota">Por orden de llegada. <b>Se rellena sola</b>: cuando ya no quedan plazas, quien se apunta con «Apuntar a alguien» entra aquí. Si alguien cancela, se llama a la primera.</p>
      <ol class="alumnos">
        <li v-for="(x, n) in espera" :key="x.id" class="alumno">
          <span class="alumno-orden">{{ n + 1 }}</span>
          <span class="alumno-datos">
            <b>{{ x.quienes }}</b>
            <span>Socio nº {{ x.numero }} · {{ plural(x.personas, 'persona', 'personas') }}<template v-if="x.telefono"> · {{ telefonoBonito(x.telefono) }}</template><template v-if="x.fecha"> · desde el {{ fechaCorta(x.fecha) }}</template></span>
          </span>
          <span class="alumno-pago">
            <BotonWhatsApp :telefono="x.telefono" :quien="x.nombre" :mensajes="mensajesPlaza(x)" />
            <button class="boton boton-cobrar" :class="r.libres >= x.personas ? 'boton-principal' : 'boton-secundario'" @click="pasarAApuntadas(x.id)"><Icono nombre="check" :tam="18" /> Pasar a apuntadas</button>
            <button class="boton-icono boton-baja" type="button" :aria-label="'Quitar de la lista de espera a ' + x.nombre" title="Quitar de la espera" @click="pedirCancelar(x)"><Icono nombre="cerrar" :tam="18" /></button>
          </span>
        </li>
      </ol>
    </section>

    <Dialogo :abierto="alta.abierto" titulo="Apuntar a la visita" @cerrar="alta.abierto = false">
      <p class="nota">Solo pueden apuntarse <b>socios</b>. Busca por el nº de socio o por el nombre de cualquier persona de la familia.</p>
      <template v-if="!alta.familia">
        <label class="buscador buscador-peque">
          <Icono nombre="buscar" />
          <input v-model="alta.texto" type="search" placeholder="Nº de socio, nombre o apellido" aria-label="Buscar familia" autocomplete="off" autofocus />
        </label>
        <ul v-if="resultados.length" class="lista-simple">
          <li v-for="f in resultados" :key="f.id">
            <button class="fila-enlace" @click="elegirFamilia(f)">
              <span class="num-socio num-socio-peque">{{ f.numero }}</span>
              <span class="fila-enlace-texto"><b>{{ nombreCompleto(titular(f)) }}</b><span v-if="personaBuscada(f, alta.texto)" class="persona-encontrada">{{ nombreCompleto(personaBuscada(f, alta.texto)) }} · {{ personaBuscada(f, alta.texto).papel }}</span><span>{{ f.calle }}, {{ f.portal }}</span></span>
              <span v-if="alDia(f)" class="estado estado-ok">Socia {{ ANIO }}</span>
              <span v-else class="estado estado-impago">No socia {{ ANIO }}</span>
            </button>
          </li>
        </ul>
        <p v-else-if="numeroBuscado" class="nota">No hay ningún socio con el nº {{ numeroBuscado }}.</p>
        <p v-else-if="buscando" class="nota">No encuentro ninguna familia con esos datos.</p>
      </template>
      <template v-else>
        <div class="familia-elegida">
          <span class="num-socio num-socio-peque">{{ alta.familia.numero }}</span>
          <b>{{ nombreCompleto(titular(alta.familia)) }}</b>
          <button class="boton boton-texto" @click="alta.familia = null">Cambiar</button>
        </div>
        <div v-if="!permiso.ok" class="aviso-fijo aviso-error">
          <Icono nombre="alerta" />
          <div>
            <p>{{ permiso.motivo }}</p>
            <button class="boton boton-secundario" @click="irAFicha"><Icono nombre="euro" :tam="20" /> Ir a su ficha para cobrar la cuota</button>
          </div>
        </div>
        <template v-else>
          <fieldset class="elige">
            <legend>¿Quién se apunta?</legend>
            <div class="opciones-lista">
              <button v-for="p in personasFamilia" :key="p.id" type="button" class="opcion opcion-fila" :class="{ elegida: alta.persona === p.id }" :aria-pressed="alta.persona === p.id" @click="elegirPersona(p.id)">
                <Icono nombre="persona" /><b>{{ nombreCompleto(p) }}</b><small>{{ ROLES[p.rol] }}</small>
              </button>
            </div>
          </fieldset>
          <EditorAcompanantes v-if="alta.persona" :lista="alta.acompanantes" :familia="alta.familia.id" :persona="alta.persona" />
          <label v-if="alta.persona" class="campo"><span>Nota (opcional)</span><input v-model="alta.nota" maxlength="1000" autocomplete="off" placeholder="Por ejemplo: va en silla de ruedas" /></label>
          <p v-if="alta.persona" class="total">Van: <b>{{ plural(iranAlta, 'persona', 'personas') }}</b></p>
          <p v-if="alta.persona && r.libres < iranAlta" class="texto-aviso">{{ r.libres ? 'Solo quedan ' + plural(r.libres, 'plaza', 'plazas') : 'No quedan plazas' }}: quedará en la lista de espera.</p>
        </template>
        <p v-if="alta.error" class="texto-error">{{ alta.error }}</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="alta.abierto = false">Cancelar</button>
        <button class="boton boton-principal" :disabled="!alta.familia || !permiso.ok || !alta.persona" @click="apuntar"><Icono nombre="check" /> {{ alta.persona && r.libres < iranAlta ? 'Apuntar en espera' : 'Apuntar' }}</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="edita.abierto" titulo="Acompañantes y nota" @cerrar="edita.abierto = false">
      <template v-if="edita.fila">
        <p class="dialogo-quien"><b>{{ edita.fila.nombre }}</b> · Socio nº {{ edita.fila.numero }}</p>
        <EditorAcompanantes :lista="edita.acompanantes" :familia="edita.fila.familia" :persona="edita.fila.persona" />
        <label class="campo"><span>Nota</span><input v-model="edita.nota" maxlength="1000" autocomplete="off" /></label>
        <p class="total">Van: <b>{{ plural(1 + edita.acompanantes.length, 'persona', 'personas') }}</b></p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="edita.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarEdita"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="cancela.abierto" :titulo="cancela.fila && cancela.fila.lista === 'espera' ? 'Quitar de la lista de espera' : 'Cancelar la reserva'" @cerrar="cancela.abierto = false">
      <template v-if="cancela.fila">
        <p class="dialogo-quien"><b>{{ cancela.fila.quienes }}</b> · Socio nº {{ cancela.fila.numero }}</p>
        <p v-if="cancela.fila.lista === 'espera'">Deja de estar en la lista de espera de esta visita.</p>
        <p v-else>Deja de estar apuntada y {{ cancela.fila.personas === 1 ? 'su plaza queda libre' : 'sus ' + cancela.fila.personas + ' plazas quedan libres' }}<template v-if="espera.length"> para la primera de la lista de espera ({{ espera[0].nombre }})</template>.</p>
        <p class="nota">No se borra: queda anotada como cancelada.</p>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="cancela.abierto = false">Volver</button>
        <button class="boton boton-peligro" @click="confirmarCancelar"><Icono nombre="check" /> {{ cancela.fila && cancela.fila.lista === 'espera' ? 'Quitar de la espera' : 'Cancelar la reserva' }}</button>
      </template>
    </Dialogo>

    <Dialogo :abierto="editar.abierto" titulo="Cambiar la visita" @cerrar="editar.abierto = false">
      <CamposVisita :modelo="editar.modelo" :errores="editar.errores" />
      <p v-if="editar.modelo.plazas < r.personas" class="texto-aviso">Hay {{ r.personas }} personas apuntadas: con {{ editar.modelo.plazas }} plazas la visita quedará por encima del límite (no se quita a nadie).</p>
      <div class="zona-borrar">
        <button class="boton boton-texto texto-error" @click="borrar"><Icono nombre="papelera" :tam="18" /> Borrar esta visita</button>
        <p v-if="editar.error" class="texto-error">{{ editar.error }}</p>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="editar.abierto = false">Cancelar</button>
        <button class="boton boton-principal" @click="guardarEditar"><Icono nombre="check" /> Guardar</button>
      </template>
    </Dialogo>
  </section>
  <section v-else class="pantalla vacio"><p><b>No encuentro esa visita.</b></p><button class="boton boton-secundario" @click="ir('visitas')">Volver a Visitas</button></section>`,
};
