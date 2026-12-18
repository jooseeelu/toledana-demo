// Lista de socios: buscador, filtros combinables con recuento, filtros guardados, exportar y lista de familias.
import { computed, reactive, ref, watch } from "vue";
import { store, ANIO, familiasVivas, buscar, contextoFiltros, titular, nombreCompleto, direccion, alDia, personaBuscada, avisar, anotar, guardarFiltro, borrarFiltro, ordenarFamilias, ORDENES } from "../store.js";
import { MODOS_ANIO, OPCIONES_BARRIO, OPCIONES_FORMA, OPCIONES_SITUACION, CLAVES_FILTRO, aplicarFiltros, describirFiltros, filtrosVacios } from "../filtros.js";
import { textoCsv, nombreExportacion, descargar } from "../exportar.js";
import { ir } from "../router.js";
import { puede } from "../api.js";
import { num, plural, hoyMadrid } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

const POR_PAGINA = 40;

export default {
  components: { Icono, Dialogo },
  setup() {
    const f = store.filtros;
    const anios = Array.from({ length: ANIO + 2 - 1990 + 1 }, (_, i) => ANIO + 2 - i);
    const usaAnio = computed(() => ["desde", "exacto", "entre"].includes(f.anioModo));
    const entreAnios = computed(() => f.anioModo === "entre");

    const filtradas = computed(() => aplicarFiltros(familiasVivas.value, f, contextoFiltros.value));
    const resultado = computed(() => buscar(filtradas.value, f.texto).slice().sort((a, b) => a.numero - b.numero));
    const descripcion = computed(() => describirFiltros(f, contextoFiltros.value));
    const hayFiltros = computed(() => descripcion.value.length > 0 || f.texto.trim() !== "");

    const mostrar = ref(POR_PAGINA);
    watch(() => CLAVES_FILTRO.map((k) => f[k]), () => { mostrar.value = POR_PAGINA; });
    const visibles = computed(() => resultado.value.slice(0, mostrar.value));

    const verFiltros = ref(false);
    const quitarFiltros = () => Object.assign(f, filtrosVacios(ANIO));
    const nuevaFamilia = () => ir("nueva-familia");
    // Etiquetas de reparto: se prepara la lista y se imprime en «Imprimir etiquetas» (allí se anota en el registro).
    const verEtiquetas = () => { store.reparto = { familias: resultado.value.map((x) => x.id), descripcion: textoFiltros.value }; ir("etiquetas"); };

    // --- Filtros guardados ---
    const guardados = computed(() => store.ajustes.filtrosGuardados || []);
    const esElPuesto = (g) => CLAVES_FILTRO.filter((k) => k !== "texto").every((k) => (g.filtros[k] ?? filtrosVacios(ANIO)[k]) === f[k]);
    const aplicar = (g) => { Object.assign(f, filtrosVacios(ANIO), g.filtros, { texto: "" }); };
    const dialogoFiltro = reactive({ abierto: false, modo: "guardar", nombre: "", error: "", filtro: null });
    const pedirGuardar = () => Object.assign(dialogoFiltro, { abierto: true, modo: "guardar", nombre: descripcion.value.map((d) => d.texto).join(" · ").slice(0, 60), error: "", filtro: null });
    const pedirBorrar = (g) => Object.assign(dialogoFiltro, { abierto: true, modo: "borrar", filtro: g, error: "" });
    const confirmarFiltro = () => {
      if (dialogoFiltro.modo === "borrar") { borrarFiltro(dialogoFiltro.filtro.id); dialogoFiltro.abierto = false; return; }
      const r = guardarFiltro(dialogoFiltro.nombre, { ...f });
      if (!r.ok) { dialogoFiltro.error = r.motivo; return; }
      dialogoFiltro.abierto = false;
    };

    // --- Exportar la lista (datos personales: se pide confirmación y se anota en el registro) ---
    const exportando = ref(false);
    const ordenExportar = ref("numero");
    const textoFiltros = computed(() => [...descripcion.value.map((d) => d.texto), f.texto.trim() ? `búsqueda «${f.texto.trim()}»` : ""].filter(Boolean).join(" · "));
    const exportar = () => {
      const cabecera = ["Nº de socio", "Nombre", "Apellidos", "Calle", "Número", "Piso", "Código postal", "Localidad", "Teléfono", "Correo", "Del barrio", "Pagado hasta", "Colaborador", "Baja", "Observaciones"];
      const filas = ordenarFamilias(resultado.value, ordenExportar.value).map((fam) => {
        const t = titular(fam) || {};
        return [fam.numero, t.nombre, t.apellidos, fam.calle, fam.portal, fam.piso, fam.cp, fam.localidad, fam.telefono, t.correo || "", fam.en_barrio ? "Sí" : "No", fam.pagado_hasta || "", fam.colaborador ? "Sí" : "", fam.baja ? "Sí" : "", fam.observaciones];
      });
      const nombre = nombreExportacion("Socios", textoFiltros.value, hoyMadrid());
      descargar(nombre, textoCsv([cabecera, ...filas]));
      anotar("Exportó la lista de socios", `${plural(filas.length, "familia", "familias")} · ${textoFiltros.value || "sin filtros"} · ${nombre}`);
      avisar(`Lista descargada: ${nombre}`);
      exportando.value = false;
    };

    return { puede, store, f, verFiltros, familiasVivas, ANIO, anios, usaAnio, entreAnios, MODOS_ANIO, OPCIONES_BARRIO, OPCIONES_FORMA, OPCIONES_SITUACION, resultado, visibles, mostrar, POR_PAGINA,
      descripcion, hayFiltros, quitarFiltros, nuevaFamilia, verEtiquetas, guardados, esElPuesto, aplicar, dialogoFiltro, pedirGuardar, pedirBorrar, confirmarFiltro,
      exportando, ordenExportar, ORDENES, exportar, textoFiltros, personaBuscada, titular, nombreCompleto, direccion, alDia, ir, num, plural };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla">
      <div>
        <h1>Socios</h1>
        <p class="socios-subtitulo">{{ num(familiasVivas.length) }} familias · {{ num(resultado.length) }} con los filtros actuales</p>
      </div>
    </header>

    <div class="acciones-lista">
      <button v-if="puede('general')" class="boton boton-secundario" @click="exportando = true" :disabled="!resultado.length"><Icono nombre="registro" :tam="16" /> Descargar lista</button>
      <button v-if="puede('socios')" class="boton boton-principal" @click="nuevaFamilia"><Icono nombre="mas" :tam="16" /> Nueva familia</button>
    </div>

    <div class="barra-socios">
      <label class="buscador">
        <Icono nombre="buscar" :tam="20" />
        <input v-model="f.texto" type="search" placeholder="Nº, nombre, teléfono o DNI" aria-label="Buscar socio" autocomplete="off" />
        <button v-if="f.texto" class="boton-icono" type="button" @click="f.texto = ''" aria-label="Borrar búsqueda"><Icono nombre="cerrar" :tam="18" /></button>
      </label>
      <button class="boton boton-filtros" type="button" :aria-expanded="verFiltros" @click="verFiltros = !verFiltros">
        <Icono nombre="filtro" :tam="18" /> Filtros <span v-if="descripcion.length" class="contador">{{ descripcion.length }}</span>
      </button>
    </div>

    <div v-if="guardados.length" class="filtros-guardados" role="group" aria-label="Filtros guardados">
      <span class="filtros-guardados-titulo">Guardados:</span>
      <span v-for="g in guardados" :key="g.id" class="chip-filtro" :class="{ elegido: esElPuesto(g) }">
        <button type="button" class="chip-filtro-nombre" :aria-pressed="esElPuesto(g)" @click="aplicar(g)">{{ g.nombre }}</button>
        <button type="button" class="chip-filtro-borrar" :aria-label="'Borrar el filtro ' + g.nombre" @click="pedirBorrar(g)"><Icono nombre="cerrar" :tam="14" /></button>
      </span>
    </div>

    <fieldset v-if="verFiltros" class="filtros tarjeta panel-filtros">
      <legend class="solo-lectores">Filtros</legend>
      <label class="campo">
        <span>Año pagado</span>
        <select v-model="f.anioModo"><option v-for="o in MODOS_ANIO" :key="o.valor" :value="o.valor">{{ o.etiqueta }}</option></select>
      </label>
      <p v-if="f.anioModo === 'desde' || f.anioModo === 'exacto' || f.anioModo === 'entre'" class="nota ayuda-filtro">Cuenta el <b>último año que ha pagado</b> cada familia. Por ejemplo, «2025 o posterior» incluye a quien pagó 2025 aunque todavía no haya pagado {{ ANIO }}. Para ver solo a quien está al día, elige «Al día».</p>
      <label v-if="usaAnio" class="campo campo-corto">
        <span>{{ entreAnios ? 'Desde' : 'Año' }}</span>
        <select v-model.number="f.anio"><option v-for="a in anios" :key="a" :value="a">{{ a }}</option></select>
      </label>
      <label v-if="entreAnios" class="campo campo-corto">
        <span>Hasta</span>
        <select v-model.number="f.anioHasta"><option v-for="a in anios" :key="a" :value="a">{{ a }}</option></select>
      </label>
      <label class="campo">
        <span>Barrio</span>
        <select v-model="f.barrio"><option v-for="o in OPCIONES_BARRIO" :key="o.valor" :value="o.valor">{{ o.etiqueta }}</option></select>
      </label>
      <label class="campo">
        <span>Forma de pago</span>
        <select v-model="f.forma"><option v-for="o in OPCIONES_FORMA" :key="o.valor" :value="o.valor">{{ o.etiqueta }}</option></select>
      </label>
      <label class="campo">
        <span>Situación</span>
        <select v-model="f.situacion"><option v-for="o in OPCIONES_SITUACION" :key="o.valor" :value="o.valor">{{ o.etiqueta }}</option></select>
      </label>
    </fieldset>

    <div class="recuento">
      <p class="etiquetas-filtro">
        <span v-for="d in descripcion" :key="d.clave" class="etiqueta-filtro">{{ d.texto }}</span>
        <span v-if="f.texto.trim()" class="etiqueta-filtro">«{{ f.texto.trim() }}»</span>
      </p>
      <div class="recuento-acciones">
        <button v-if="hayFiltros" class="boton boton-texto" @click="quitarFiltros"><Icono nombre="reiniciar" :tam="16" /> Quitar filtros</button>
        <button v-if="descripcion.length" class="boton boton-texto" @click="pedirGuardar"><Icono nombre="check" :tam="16" /> Guardar filtro</button>
        <button v-if="puede('general')" class="boton boton-texto" @click="verEtiquetas" :disabled="!resultado.length"><Icono nombre="imprimir" :tam="16" /> Etiquetas de esta lista</button>
      </div>
    </div>


    <ul v-if="resultado.length" class="lista-familias">
      <li v-for="fam in visibles" :key="fam.id">
        <button class="tarjeta-familia" :class="{ impago: !alDia(fam) }" @click="ir('familia/' + fam.id)">
          <span class="num-socio" :aria-label="'Socio número ' + fam.numero">{{ fam.numero }}</span>
          <span class="tarjeta-datos">
            <b>{{ nombreCompleto(titular(fam)) }}</b>
            <span v-if="personaBuscada(fam, f.texto)" class="persona-encontrada">{{ nombreCompleto(personaBuscada(fam, f.texto)) }} · {{ personaBuscada(fam, f.texto).papel }}</span>
            <span>{{ direccion(fam) }} · {{ fam.localidad }}</span>
          </span>
          <span v-if="alDia(fam)" class="estado estado-ok"><Icono nombre="check" :tam="14" /> Pagado {{ fam.pagado_hasta }}</span>
          <span v-else class="estado estado-impago"><Icono nombre="alerta" :tam="14" /> Sin pagar {{ ANIO }}<small>último: {{ fam.pagado_hasta || '—' }}</small></span>
          <Icono class="tarjeta-flecha" nombre="flecha" :tam="18" />
        </button>
      </li>
    </ul>
    <div v-else class="vacio">
      <Icono nombre="buscar" :tam="40" />
      <p><b>No hay ninguna familia con esos datos.</b></p>
      <p>Prueba con otra búsqueda o quita los filtros.</p>
      <button class="boton boton-secundario" @click="quitarFiltros">Quitar filtros</button>
    </div>

    <div v-if="resultado.length > mostrar" class="mas-resultados">
      <p>Se ven {{ num(visibles.length) }} de {{ num(resultado.length) }}.</p>
      <button class="boton boton-secundario" @click="mostrar += POR_PAGINA">Ver {{ POR_PAGINA }} más</button>
    </div>

    <Dialogo :abierto="dialogoFiltro.abierto" :titulo="dialogoFiltro.modo === 'borrar' ? 'Borrar filtro guardado' : 'Guardar este filtro'" @cerrar="dialogoFiltro.abierto = false">
      <template v-if="dialogoFiltro.modo === 'borrar'">
        <p>¿Borrar el filtro <b>«{{ dialogoFiltro.filtro?.nombre }}»</b>? Las familias no se tocan; solo desaparece el atajo.</p>
      </template>
      <template v-else>
        <p>Guarda los filtros puestos con un nombre para volver a usarlos con un toque. Lo verán las dos personas que llevan la asociación.</p>
        <label class="campo">
          <span>Nombre</span>
          <input v-model="dialogoFiltro.nombre" maxlength="60" placeholder="Por ejemplo: Reparto de la revista" :aria-invalid="!!dialogoFiltro.error" @keyup.enter="confirmarFiltro" />
          <small v-if="dialogoFiltro.error" class="texto-error">{{ dialogoFiltro.error }}</small>
        </label>
      </template>
      <template #pie>
        <button class="boton boton-secundario" @click="dialogoFiltro.abierto = false">Cancelar</button>
        <button class="boton" :class="dialogoFiltro.modo === 'borrar' ? 'boton-peligro' : 'boton-principal'" @click="confirmarFiltro">
          <Icono :nombre="dialogoFiltro.modo === 'borrar' ? 'papelera' : 'check'" /> {{ dialogoFiltro.modo === 'borrar' ? 'Borrar' : 'Guardar' }}
        </button>
      </template>
    </Dialogo>

    <Dialogo :abierto="exportando" titulo="Descargar la lista" @cerrar="exportando = false">
      <p>Se descargará un fichero para Excel con <b>{{ plural(resultado.length, 'familia', 'familias') }}</b><span v-if="textoFiltros"> ({{ textoFiltros }})</span>: nombre, dirección y teléfono del titular.</p>
      <fieldset class="elige">
        <legend>¿En qué orden?</legend>
        <div class="chips-elegir">
          <button v-for="(texto, clave) in ORDENES" :key="clave" type="button" class="chip-elegir" :class="{ elegido: ordenExportar === clave }" :aria-pressed="ordenExportar === clave" @click="ordenExportar = clave">
            <Icono v-if="ordenExportar === clave" nombre="check" :tam="14" />{{ texto }}
          </button>
        </div>
      </fieldset>
      <div class="aviso-fijo aviso-peque"><Icono nombre="candado" /> <span>Son <b>datos personales</b>. Guárdalo solo en el ordenador de la asociación, no lo envíes por WhatsApp ni por correo, y bórralo cuando ya no lo necesites. Queda anotado en el registro.</span></div>
      <template #pie>
        <button class="boton boton-secundario" @click="exportando = false">Cancelar</button>
        <button class="boton boton-principal" @click="exportar"><Icono nombre="check" /> Descargar</button>
      </template>
    </Dialogo>
  </section>`,
};
