// Imprimir etiquetas: carnets pendientes y etiquetas de reparto en la hoja de pegatinas en curso.
// Se genera un PDF con medidas exactas (web/js/imprimir.js). Las casillas solo se marcan como usadas
// cuando la persona confirma que se ha impreso bien. «Medidas de la hoja» permite ajustar el perfil.
import { computed, ref, reactive, watch } from "vue";
import { store, pendientes, lineasEtiqueta, lineasReparto, descripcionCola, confirmarImpresion, impresosRecientes, volverAImprimir, quitarDeCola, familiaPorId, avisar, anotar, ordenarFamilias, ORDENES } from "../store.js";
import { posicionCasilla, totalCasillas, repartirEnCasillas, primeraLibre, erroresPerfil, PERFIL_PROVISIONAL } from "../etiquetas.js";
import { pdfEtiquetas, pdfCalibracion, etiquetasQueNoCaben } from "../imprimir.js";
import { nombreExportacion, descargar, abrirPdf } from "../exportar.js";
import { ir } from "../router.js";
import { plural, fechaCorta, hoyMadrid } from "../util.js";
import { Icono, Dialogo } from "../ui.js";

// Copia simple de las medidas (structuredClone no acepta los objetos reactivos de Vue).
const copiar = (p) => JSON.parse(JSON.stringify(p));


export default {
  components: { Icono, Dialogo },
  setup() {
    const vista = ref(store.reparto ? "reparto" : "carnets");
    const perfil = computed(() => store.perfil);
    const total = computed(() => totalCasillas(perfil.value));
    const usadas = computed(() => new Set(store.hoja.usadas));
    const libres = computed(() => total.value - usadas.value.size);

    // --- Carnets elegidos (por defecto, todos los pendientes) ---
    // Lo que entra en la cola (nuevo o devuelto con «Otra vez») llega marcado; lo que ya estaba conserva su marca.
    let anteriores = new Set(pendientes.value.map((c) => c.id));
    const elegidos = ref(new Set(anteriores));
    watch(() => pendientes.value.map((c) => c.id).join(), () => {
      const s = new Set();
      for (const c of pendientes.value) if (elegidos.value.has(c.id) || !anteriores.has(c.id)) s.add(c.id);
      anteriores = new Set(pendientes.value.map((c) => c.id));
      elegidos.value = s;
    });
    const elegirTodos = (si) => { elegidos.value = new Set(si ? pendientes.value.map((c) => c.id) : []); };
    const alternar = (id) => { const s = new Set(elegidos.value); s.has(id) ? s.delete(id) : s.add(id); elegidos.value = s; };
    const carnetsElegidos = computed(() => pendientes.value.filter((c) => elegidos.value.has(c.id)));

    // --- Reparto preparado desde Socios ---
    // Por calle por defecto: el repartidor va calle a calle (Vanesa, 4/12/2026).
    const ordenReparto = ref("domicilio");
    const familiasReparto = computed(() => ordenarFamilias((store.reparto?.familias || []).map((id) => familiaPorId.value.get(id)).filter(Boolean), ordenReparto.value));
    const quitarReparto = () => { store.reparto = null; vista.value = "carnets"; };

    // Lo que se va a imprimir ahora: [{ lineas, actividad, colaId? }]
    const trabajo = computed(() => vista.value === "reparto"
      ? familiasReparto.value.map((f) => ({ lineas: lineasReparto(f), tipo: "reparto" }))
      : carnetsElegidos.value.map((c) => ({ lineas: lineasEtiqueta(c), tipo: c.tipo, colaId: c.id })));

    // --- Casilla de inicio: la primera libre, salvo que elijan otra ---
    const inicio = ref(primeraLibre(perfil.value, store.hoja.usadas) || 1);
    watch(() => store.hoja.usadas.slice(), (u) => { inicio.value = primeraLibre(perfil.value, u) || 1; });

    const reparto = computed(() => repartirEnCasillas(perfil.value, store.hoja.usadas, inicio.value, trabajo.value.length));
    const hojasNecesarias = computed(() => (reparto.value.length ? reparto.value[reparto.value.length - 1].hoja : 1));
    const enEstaHoja = computed(() => {
      const m = new Map();
      reparto.value.forEach((r, i) => { if (r.hoja === 1) m.set(r.casilla, trabajo.value[i]); });
      return m;
    });
    const noCaben = computed(() => etiquetasQueNoCaben(perfil.value, trabajo.value.map((t) => t.lineas)).map((i) => trabajo.value[i].lineas[vista.value === "reparto" ? 0 : 1]));

    // Dibujo de la hoja: posiciones reales en mm convertidas a porcentaje de la página
    const casillas = computed(() => Array.from({ length: total.value }, (_, i) => {
      const n = i + 1, p = posicionCasilla(perfil.value, n), pag = perfil.value.pagina;
      const item = enEstaHoja.value.get(n);
      return {
        n, usada: usadas.value.has(n), lineas: item ? item.lineas : null, tipo: item?.tipo,
        estilo: { left: (p.x / pag.ancho) * 100 + "%", top: (p.y / pag.alto) * 100 + "%", width: (p.ancho / pag.ancho) * 100 + "%", height: (p.alto / pag.alto) * 100 + "%" },
      };
    }));
    const proporcion = computed(() => `${perfil.value.pagina.ancho} / ${perfil.value.pagina.alto}`);

    const tocarCasilla = (c) => {
      // También se puede marcar una casilla donde iba a ir un carnet: los carnets pasan a la siguiente libre.
      const s = new Set(store.hoja.usadas);
      s.has(c.n) ? s.delete(c.n) : s.add(c.n);
      store.hoja.usadas = [...s].sort((a, b) => a - b);
    };
    const hojaNueva = () => { store.hoja.usadas = []; avisar(`Hoja nueva: las ${total.value} casillas están libres.`); };

    // --- Imprimir: se genera el PDF y después se pregunta si ha salido bien ---
    const hecho = reactive({ abierto: false, bytes: null, nombre: "", colaIds: [], inicio: 1, cantidad: 0, hojas: 1 });
    const imprimir = () => {
      const lista = trabajo.value;
      if (!lista.length) return;
      const etiquetas = reparto.value.map((r, i) => ({ ...r, lineas: lista[i].lineas }));
      const que = vista.value === "reparto" ? "Etiquetas-reparto" : "Carnets";
      const nombre = nombreExportacion(que, vista.value === "reparto" ? store.reparto?.descripcion : "", hoyMadrid(), "pdf");
      const bytes = pdfEtiquetas(perfil.value, etiquetas, { titulo: que.replace("-", " de ") });
      Object.assign(hecho, { abierto: true, bytes, nombre, colaIds: lista.map((t) => t.colaId).filter(Boolean), inicio: inicio.value, cantidad: lista.length, hojas: hojasNecesarias.value });
      anotar(vista.value === "reparto" ? "Imprimió etiquetas de reparto" : "Imprimió carnets",
        `${plural(lista.length, "etiqueta", "etiquetas")} en ${plural(hojasNecesarias.value, "hoja", "hojas")}${vista.value === "reparto" && store.reparto?.descripcion ? " · " + store.reparto.descripcion : ""}`);
      abrirPdf(bytes, nombre);
    };
    const abrirOtraVez = () => abrirPdf(hecho.bytes, hecho.nombre);
    const descargarPdf = () => descargar(hecho.nombre, hecho.bytes, "application/pdf");
    const salioBien = () => {
      confirmarImpresion({ colaIds: hecho.colaIds, inicio: hecho.inicio, cantidad: hecho.cantidad });
      if (vista.value === "reparto") store.reparto = null, vista.value = "carnets";
      hecho.abierto = false; hecho.bytes = null;
      avisar("Hecho. Las casillas quedan marcadas como usadas.");
    };
    const salioMal = () => { hecho.abierto = false; hecho.bytes = null; avisar("No se ha cambiado nada. Puedes volver a imprimir.", "info"); };

    // --- Medidas de la hoja ---
    const borrador = ref(copiar(store.perfil));
    watch(() => store.perfil, (p) => { borrador.value = copiar(p); });
    const erroresMedidas = ref([]);
    const guardarMedidas = () => {
      erroresMedidas.value = erroresPerfil(borrador.value);
      if (erroresMedidas.value.length) return;
      store.perfil = copiar(borrador.value);
      if (store.hoja.usadas.some((n) => n > totalCasillas(store.perfil))) store.hoja.usadas = store.hoja.usadas.filter((n) => n <= totalCasillas(store.perfil));
      avisar("Medidas guardadas.");
    };
    const medidasDeFabrica = () => { borrador.value = copiar(PERFIL_PROVISIONAL); erroresMedidas.value = []; };
    const hojaPrueba = () => {
      const e = erroresPerfil(borrador.value);
      if (e.length) { erroresMedidas.value = e; return; }
      abrirPdf(pdfCalibracion(borrador.value), "Hoja-de-prueba-etiquetas.pdf");
    };

    return { ordenReparto, ORDENES, elegirTodos, carnetsElegidos, store, vista, perfil, total, libres, pendientes, elegidos, alternar, carnetsElegidos, familiasReparto, quitarReparto, trabajo, inicio, hojasNecesarias, noCaben,
      casillas, proporcion, tocarCasilla, hojaNueva, imprimir, hecho, abrirOtraVez, descargarPdf, salioBien, salioMal,
      impresosRecientes, volverAImprimir, quitarDeCola, borrador, erroresMedidas, guardarMedidas, medidasDeFabrica, hojaPrueba,
      descripcionCola, ir, plural, fechaCorta };
  },
  template: `<section class="pantalla">
    <header class="cabecera-pantalla">
      <h1>Imprimir etiquetas</h1>
    </header>

    <div class="selector-vista selector-tres" role="group" aria-label="Qué imprimir">
      <button type="button" class="pestana-grande" :class="{ elegida: vista === 'carnets' }" :aria-pressed="vista === 'carnets'" @click="vista = 'carnets'">
        <span class="pestana-icono"><Icono nombre="carnet" :tam="22" /></span>
        <span class="pestana-texto"><b>Carnets</b><small>{{ pendientes.length ? plural(pendientes.length, 'pendiente', 'pendientes') : 'Ninguno pendiente' }}</small></span>
        <span v-if="pendientes.length" class="pestana-cuenta">{{ pendientes.length }}</span>
      </button>
      <button type="button" class="pestana-grande" :class="{ elegida: vista === 'reparto' }" :aria-pressed="vista === 'reparto'" @click="vista = 'reparto'">
        <span class="pestana-icono"><Icono nombre="casa" :tam="22" /></span>
        <span class="pestana-texto"><b>Reparto</b><small>{{ familiasReparto.length ? plural(familiasReparto.length, 'familia', 'familias') : 'Se prepara desde Socios' }}</small></span>
      </button>
      <button type="button" class="pestana-grande" :class="{ elegida: vista === 'medidas' }" :aria-pressed="vista === 'medidas'" @click="vista = 'medidas'">
        <span class="pestana-icono"><Icono nombre="ajustes" :tam="22" /></span>
        <span class="pestana-texto"><b>Medidas</b><small>De la hoja de pegatinas</small></span>
      </button>
    </div>

    <!-- ======== Medidas de la hoja ======== -->
    <template v-if="vista === 'medidas'">
      <div class="impresion impresion-sola">
        <section class="tarjeta">
          <h2>Medidas de la hoja de pegatinas</h2>
          <p class="nota">Todo en milímetros. Si al imprimir el texto sale algo movido, imprime la <b>hoja de prueba</b> en papel normal, ponla encima de una hoja de pegatinas a contraluz y corrige el <b>ajuste fino</b>.</p>
          <div class="rejilla-medidas">
            <label class="campo"><span>Columnas</span><input type="number" inputmode="numeric" min="1" max="6" v-model.number="borrador.columnas" /></label>
            <label class="campo"><span>Filas</span><input type="number" inputmode="numeric" min="1" max="30" v-model.number="borrador.filas" /></label>
            <label class="campo"><span>Ancho de etiqueta</span><input type="number" inputmode="decimal" step="0.1" v-model.number="borrador.etiqueta.ancho" /></label>
            <label class="campo"><span>Alto de etiqueta</span><input type="number" inputmode="decimal" step="0.1" v-model.number="borrador.etiqueta.alto" /></label>
            <label class="campo"><span>Margen de arriba</span><input type="number" inputmode="decimal" step="0.1" v-model.number="borrador.margen.superior" /></label>
            <label class="campo"><span>Margen de la izquierda</span><input type="number" inputmode="decimal" step="0.1" v-model.number="borrador.margen.izquierdo" /></label>
            <label class="campo"><span>Hueco entre columnas</span><input type="number" inputmode="decimal" step="0.1" v-model.number="borrador.hueco.columnas" /></label>
            <label class="campo"><span>Hueco entre filas</span><input type="number" inputmode="decimal" step="0.1" v-model.number="borrador.hueco.filas" /></label>
          </div>
          <h3>Ajuste fino</h3>
          <p class="nota">Si todo sale movido igual: <b>derecha</b> e <b>abajo</b> en positivo, <b>izquierda</b> y <b>arriba</b> en negativo.</p>
          <div class="rejilla-medidas">
            <label class="campo"><span>Mover a la derecha (mm)</span><input type="number" inputmode="decimal" step="0.5" v-model.number="borrador.ajuste.x" /></label>
            <label class="campo"><span>Mover hacia abajo (mm)</span><input type="number" inputmode="decimal" step="0.5" v-model.number="borrador.ajuste.y" /></label>
          </div>
          <label class="campo">
            <span>Orden de las casillas</span>
            <select v-model="borrador.orden">
              <option value="columnas">Por columnas: hacia abajo por la izquierda y luego la derecha</option>
              <option value="filas">Por filas: de izquierda a derecha, fila a fila</option>
            </select>
          </label>
          <ul v-if="erroresMedidas.length" class="lista-errores" role="alert"><li v-for="e in erroresMedidas" :key="e">{{ e }}</li></ul>
          <div class="acciones-columna">
            <button class="boton boton-principal" @click="guardarMedidas"><Icono nombre="check" /> Guardar medidas</button>
            <button class="boton boton-secundario" @click="hojaPrueba"><Icono nombre="hoja" /> Imprimir hoja de prueba</button>
            <button class="boton boton-secundario" @click="medidasDeFabrica"><Icono nombre="reiniciar" /> Volver a las medidas de la hoja 20895</button>
          </div>
        </section>
      </div>
    </template>

    <!-- ======== Carnets y reparto ======== -->
    <template v-else>
      <div class="aviso-fijo">
        <Icono nombre="info" />
        <p>Al imprimir, elige siempre <b>tamaño real (100 %)</b>. No uses «Ajustar a la página» o las etiquetas no coincidirán con las casillas.</p>
      </div>

      <div class="impresion">
        <section class="tarjeta">
          <template v-if="vista === 'carnets'">
            <h2>Carnets pendientes <small>({{ pendientes.length }})</small></h2>
            <ol v-if="pendientes.length" class="pasos">
              <li><b>Marca</b> en la lista los carnets que quieres imprimir ahora (quita la marca a los que no).</li>
              <li>En el dibujo de la hoja, <b>toca las pegatinas que ya estén gastadas</b>: los carnets se colocan en las libres.</li>
              <li>Pulsa <b>Imprimir</b>. Al terminar te preguntará si ha salido bien.</li>
            </ol>
            <p v-if="pendientes.length" class="acciones-seleccion">
              <b>{{ carnetsElegidos.length }} de {{ pendientes.length }}</b> marcados ·
              <button class="boton-enlace" type="button" @click="elegirTodos(true)">Marcar todos</button> ·
              <button class="boton-enlace" type="button" @click="elegirTodos(false)">Ninguno</button>
            </p>
            <p v-if="!pendientes.length" class="nota">No hay carnets pendientes. Aparecen aquí al dar de alta una familia, al cobrar un taller o al pulsar «Imprimir carnet otra vez» en una ficha.</p>
            <ul v-else class="cola">
              <li v-for="c in pendientes" :key="c.id">
                <label class="casilla casilla-cola">
                  <input type="checkbox" :checked="elegidos.has(c.id)" @change="alternar(c.id)" />
                  <span class="cola-datos">
                    <b>{{ descripcionCola(c).titulo }}</b>
                    <span><span class="tipo-carnet" :class="{ 'tipo-actividad': c.tipo === 'carnet_actividad' }">{{ descripcionCola(c).detalle }}</span> · {{ fechaCorta(c.fecha) }}</span>
                  </span>
                </label>
                <button class="boton-icono" type="button" @click="quitarDeCola(c.id)" :aria-label="'Quitar de la cola: ' + descripcionCola(c).titulo" title="Quitar de la cola"><Icono nombre="cerrar" /></button>
              </li>
            </ul>
          </template>

          <template v-else>
            <h2>Etiquetas de reparto</h2>
            <template v-if="familiasReparto.length">
              <p><b>{{ plural(familiasReparto.length, 'familia', 'familias') }}</b><span v-if="store.reparto.descripcion"> · {{ store.reparto.descripcion }}</span>. Cada etiqueta lleva el nombre del titular y la dirección.</p>
              <fieldset class="elige">
                <legend>¿En qué orden salen?</legend>
                <div class="chips-elegir">
                  <button v-for="(texto, clave) in ORDENES" :key="clave" type="button" class="chip-elegir" :class="{ elegido: ordenReparto === clave }" :aria-pressed="ordenReparto === clave" @click="ordenReparto = clave">
                    <Icono v-if="ordenReparto === clave" nombre="check" :tam="14" />{{ texto }}
                  </button>
                </div>
              </fieldset>
              <button class="boton boton-secundario" @click="quitarReparto"><Icono nombre="cerrar" /> Quitar esta lista</button>
            </template>
            <p v-else class="nota">Para hacer etiquetas de reparto, ve a <a href="#/socios" @click.prevent="ir('socios')">Socios</a>, filtra (por ejemplo, «del barrio» y «pagado 2026 o después») y pulsa <b>«Etiquetas de esta lista»</b>.</p>
          </template>

          <template v-if="trabajo.length">
            <label class="campo">
              <span>Empezar en la casilla</span>
              <select v-model.number="inicio">
                <option v-for="c in casillas" :key="c.n" :value="c.n" :disabled="c.usada">{{ c.n }}{{ c.usada ? ' (usada)' : '' }}</option>
              </select>
            </label>

            <p class="resumen-hoja">
              Hoja en curso: <b>{{ plural(libres, 'casilla libre', 'casillas libres') }}</b> de {{ total }}.
              <template v-if="hojasNecesarias > 1"><br><span class="texto-aviso">No caben todas: harán falta {{ plural(hojasNecesarias - 1, 'hoja nueva', 'hojas nuevas') }} más.</span></template>
            </p>
            <div v-if="noCaben.length" class="aviso-fijo aviso-peque aviso-alerta" role="alert">
              <Icono nombre="alerta" />
              <span>{{ plural(noCaben.length, 'etiqueta tiene', 'etiquetas tienen') }} un texto muy largo y puede que no quepa entera ({{ noCaben.slice(0, 3).join(', ') }}{{ noCaben.length > 3 ? '…' : '' }}). Revisa la dirección en su ficha.</span>
            </div>
          </template>

          <div class="acciones-columna">
            <button class="boton boton-principal boton-enorme" :disabled="!trabajo.length" @click="imprimir">
              <Icono nombre="imprimir" :tam="18" /> Imprimir {{ plural(trabajo.length, 'etiqueta', 'etiquetas') }}
            </button>
            <button class="boton boton-secundario" @click="hojaNueva"><Icono nombre="hoja" /> He puesto una hoja nueva</button>
          </div>
          <p class="nota">Medidas: {{ perfil.nombre || 'hoja personalizada' }}. <a href="#" @click.prevent="vista = 'medidas'">Cambiar</a></p>
        </section>

        <section class="tarjeta">
          <h2>Así quedará la hoja</h2>
          <p class="nota">Toca una casilla para marcarla como <b>usada</b> o <b>libre</b>, igual que la tengas en la mano.</p>
          <div class="leyenda">
            <span><i class="muestra muestra-libre"></i> Libre</span>
            <span><i class="muestra muestra-usada"></i> Ya usada</span>
            <span v-if="vista === 'carnets'"><i class="muestra muestra-nueva"></i> Carnet de socio</span>
            <span v-if="vista === 'carnets'"><i class="muestra muestra-actividad"></i> Carnet de actividad</span>
            <span v-else><i class="muestra muestra-nueva"></i> Etiqueta de reparto</span>
          </div>
          <div class="hoja-a4" :style="{ aspectRatio: proporcion }" role="group" aria-label="Hoja de pegatinas">
            <button v-for="c in casillas" :key="c.n" type="button" class="casilla-hoja" :style="c.estilo"
              :class="{ usada: c.usada, nueva: !!c.lineas, actividad: c.tipo === 'carnet_actividad' }" @click="tocarCasilla(c)"
              :aria-label="'Casilla ' + c.n + (c.lineas ? ', se imprime ahora' : c.usada ? ', usada' : ', libre')">
              <span class="casilla-num">{{ c.n }}</span>
              <span v-if="c.lineas" class="casilla-texto">
                <span v-for="(l, i) in c.lineas" :key="i">{{ l }}</span>
              </span>
            </button>
          </div>
          <p v-if="hojasNecesarias > 1" class="nota">Se ve solo la primera hoja; las demás empiezan en la casilla 1.</p>
        </section>
      </div>

      <section v-if="vista === 'carnets' && impresosRecientes.length" class="tarjeta">
        <h2>Impresos hace poco</h2>
        <p class="nota">Si un carnet salió mal, vuelve a la cola con «Otra vez».</p>
        <ul class="cola">
          <li v-for="c in impresosRecientes" :key="c.id">
            <span class="cola-datos">
              <b>{{ descripcionCola(c).titulo }}</b>
              <span>{{ descripcionCola(c).detalle }}<template v-if="c.impreso_en"> · impreso el {{ fechaCorta(String(c.impreso_en).slice(0, 10)) }}</template></span>
            </span>
            <button class="boton boton-secundario boton-peque" @click="volverAImprimir(c.id)"><Icono nombre="reiniciar" :tam="18" /> Otra vez</button>
          </li>
        </ul>
      </section>
    </template>

    <Dialogo :abierto="hecho.abierto" titulo="¿Ha salido bien?" @cerrar="salioMal">
      <p>Se ha abierto el PDF con <b>{{ plural(hecho.cantidad, 'etiqueta', 'etiquetas') }}</b><span v-if="hecho.hojas > 1"> en {{ hecho.hojas }} hojas</span>. Imprímelo a <b>tamaño real (100 %)</b> con la hoja de pegatinas puesta.</p>
      <p>Cuando lo tengas en la mano, dime si ha salido bien. Así las casillas quedan marcadas como usadas.</p>
      <div class="acciones-fila">
        <button class="boton boton-secundario" @click="abrirOtraVez"><Icono nombre="imprimir" /> Abrir el PDF otra vez</button>
        <button class="boton boton-secundario" @click="descargarPdf"><Icono nombre="flecha" /> Descargar el PDF</button>
      </div>
      <template #pie>
        <button class="boton boton-secundario" @click="salioMal">No, no cambies nada</button>
        <button class="boton boton-principal" @click="salioBien"><Icono nombre="check" /> Sí, ha salido bien</button>
      </template>
    </Dialogo>
  </section>`,
};
