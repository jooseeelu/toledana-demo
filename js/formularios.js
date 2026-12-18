// Campos de los formularios de familia y de persona (se usan en el alta y en la ficha).
// Reciben un objeto reactivo y lo modifican; quien los usa decide cuándo guardar.
import { ref, computed } from "vue";
import { Icono } from "./ui.js";
import { monitoresVivos, numerosLibres, store, tallerPorId } from "./store.js";
import { SALAS, aulaDelGrupo } from "./aulas.js";
import { opcionesPeriodo } from "./periodos.js";
import { hoyMadrid } from "./util.js";

const ROLES = [
  { valor: "titular", texto: "Titular" },
  { valor: "conyuge", texto: "Cónyuge" },
  { valor: "hijo", texto: "Hijo/a" },
  { valor: "otro", texto: "Otro" },
];

export const CamposFamilia = {
  components: { Icono },
  props: { modelo: Object, errores: { type: Object, default: () => ({}) }, conNumero: { type: Boolean, default: true }, avisoNumero: { type: String, default: "" }, completo: { type: Boolean, default: true },
    conCorreo: { type: Boolean, default: false } },
  setup() {
    // Números libres para reutilizar (los primeros); se pulsan para ponerlos.
    const verLibres = ref(false);
    return { numerosLibres, verLibres };
  },
  template: `<div class="formulario">
    <label v-if="conNumero" class="campo campo-corto">
      <span>Nº de socio</span>
      <input v-model.number="modelo.numero" type="number" min="1" inputmode="numeric" :aria-invalid="!!(errores.numero || avisoNumero)" />
      <small v-if="errores.numero || avisoNumero" class="texto-error" role="alert">{{ errores.numero || avisoNumero }}</small>
    </label>
    <div v-if="conNumero && numerosLibres.length" class="numeros-libres">
      <button type="button" class="boton boton-texto" :aria-expanded="verLibres" @click="verLibres = !verLibres">{{ verLibres ? 'Ocultar los números libres' : 'Ver números libres para reutilizar (' + numerosLibres.length + ')' }}</button>
      <div v-if="verLibres" class="chips-elegir">
        <button v-for="n in numerosLibres.slice(0, 40)" :key="n" type="button" class="chip-elegir" :class="{ elegido: modelo.numero === n }" :aria-pressed="modelo.numero === n" @click="modelo.numero = n">{{ n }}</button>
        <small v-if="numerosLibres.length > 40" class="nota">y {{ numerosLibres.length - 40 }} más</small>
      </div>
    </div>
    <label class="campo">
      <span>Calle</span>
      <input v-model="modelo.calle" autocomplete="off" placeholder="Por ejemplo: Calle del Olmo" :aria-invalid="!!errores.calle" />
      <small v-if="errores.calle" class="texto-error">{{ errores.calle }}</small>
    </label>
    <div class="campos-fila">
      <label class="campo"><span>Número</span><input v-model="modelo.portal" autocomplete="off" /></label>
      <label class="campo"><span>Piso</span><input v-model="modelo.piso" autocomplete="off" placeholder="2º A" /></label>
    </div>
    <div class="campos-fila">
      <label class="campo">
        <span>Código postal</span>
        <input v-model="modelo.cp" inputmode="numeric" maxlength="5" :aria-invalid="!!errores.cp" />
        <small v-if="errores.cp" class="texto-error">{{ errores.cp }}</small>
      </label>
      <label class="campo"><span>Localidad</span><input v-model="modelo.localidad" autocomplete="off" /></label>
    </div>
    <fieldset class="elige">
      <legend>¿Vive en el barrio?</legend>
      <div class="opciones-grandes">
        <button type="button" class="opcion" :class="{ elegida: modelo.en_barrio }" :aria-pressed="modelo.en_barrio" @click="modelo.en_barrio = true"><b>Sí</b><small>le llega la revista</small></button>
        <button type="button" class="opcion" :class="{ elegida: !modelo.en_barrio }" :aria-pressed="!modelo.en_barrio" @click="modelo.en_barrio = false"><b>No</b><small>de fuera del barrio</small></button>
      </div>
    </fieldset>
    <label class="campo">
      <span>Teléfono de la familia</span>
      <input v-model="modelo.telefono" type="tel" inputmode="tel" autocomplete="off" :aria-invalid="!!errores.telefono" />
      <small v-if="errores.telefono" class="texto-error">{{ errores.telefono }}</small>
    </label>
    <label v-if="conCorreo" class="campo">
      <span>Correo electrónico de la persona titular (opcional)</span>
      <input v-model="modelo.correo_titular" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="nombre@ejemplo.es" :aria-invalid="!!errores.correo_titular" />
      <small v-if="errores.correo_titular" class="texto-error">{{ errores.correo_titular }}</small>
    </label>
    <label class="campo">
      <span>Observaciones</span>
      <textarea v-model="modelo.observaciones" rows="3" maxlength="2000"></textarea>
    </label>
    <template v-if="completo">
      <label class="campo campo-corto">
        <span>Socio desde</span>
        <input v-model="modelo.fecha_alta" type="date" :aria-invalid="!!errores.fecha_alta" />
        <small v-if="errores.fecha_alta" class="texto-error">{{ errores.fecha_alta }}</small>
      </label>
      <label class="casilla"><input type="checkbox" v-model="modelo.baja" /><span>Se ha dado de baja</span></label>
      <label v-if="modelo.baja" class="campo campo-corto"><span>Fecha de baja</span><input v-model="modelo.fecha_baja" type="date" /></label>
      <details class="mas-opciones">
        <summary>Más opciones</summary>
        <label class="casilla"><input type="checkbox" v-model="modelo.colaborador" /><span>Colaborador <small>(se le puede pedir ayuda a la asociación)</small></span></label>
        <label class="campo campo-corto"><span>Suele pagar otra cantidad al año (€; vacío = la cuota normal)</span><input v-model.number="modelo.cuota_especial" type="number" min="0" max="99" inputmode="numeric" /></label>
      </details>
    </template>
  </div>`,
};

export const CamposPersona = {
  components: { Icono },
  props: { modelo: Object, errores: { type: Object, default: () => ({}) }, conRol: { type: Boolean, default: true }, aviso: { type: String, default: "" } },
  setup() { return { ROLES }; },
  template: `<div class="formulario">
    <fieldset v-if="conRol" class="elige">
      <legend>¿Quién es en la familia?</legend>
      <div class="opciones-grandes opciones-cuatro">
        <button v-for="r in ROLES" :key="r.valor" type="button" class="opcion" :class="{ elegida: modelo.rol === r.valor }" :aria-pressed="modelo.rol === r.valor" @click="modelo.rol = r.valor"><b>{{ r.texto }}</b></button>
      </div>
    </fieldset>
    <label class="campo">
      <span>Nombre</span>
      <input v-model="modelo.nombre" autocomplete="off" :aria-invalid="!!errores.nombre" />
      <small v-if="errores.nombre" class="texto-error">{{ errores.nombre }}</small>
    </label>
    <label class="campo"><span>Apellidos</span><input v-model="modelo.apellidos" autocomplete="off" /></label>
    <div class="campos-fila">
      <label class="campo">
        <span>DNI o NIE</span>
        <input v-model="modelo.dni" autocomplete="off" autocapitalize="characters" spellcheck="false" :aria-invalid="!!errores.dni" />
        <small v-if="errores.dni" class="texto-error">{{ errores.dni }}</small>
      </label>
      <label class="campo">
        <span>Nacimiento</span>
        <input v-model="modelo.nacimiento" type="date" :aria-invalid="!!errores.nacimiento" />
        <small v-if="errores.nacimiento" class="texto-error">{{ errores.nacimiento }}</small>
      </label>
    </div>
    <p v-if="aviso" class="aviso-fijo aviso-peque"><Icono nombre="info" /> <span>{{ aviso }}</span></p>
    <label class="campo">
      <span>Teléfono propio (si es distinto del de la familia)</span>
      <input v-model="modelo.telefono" type="tel" inputmode="tel" autocomplete="off" :aria-invalid="!!errores.telefono" />
      <small v-if="errores.telefono" class="texto-error">{{ errores.telefono }}</small>
    </label>
    <label v-if="modelo.rol === 'titular'" class="campo">
      <span>Correo electrónico (opcional)</span>
      <input v-model="modelo.correo" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="nombre@ejemplo.es" :aria-invalid="!!errores.correo" />
      <small v-if="errores.correo" class="texto-error">{{ errores.correo }}</small>
    </label>
  </div>`,
};

// Campos de un grupo de taller (crear y cambiar). Los monitores (uno o varios) se marcan en la lista o se escribe uno nuevo.
export const CamposGrupo = {
  components: { Icono },
  props: { modelo: Object, errores: { type: Object, default: () => ({}) } },
  setup(props) {
    const alternar = (id) => { const l = props.modelo.monitores || (props.modelo.monitores = []); const i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id); };
    // El periodo se elige de una lista (Vanesa: «mejor seleccionar»); si ya tenía otro texto, se conserva.
    const periodos = opcionesPeriodo(hoyMadrid(), props.modelo.periodo);
    // Salas: las de la lista de la asociación y las que ya se usan (se puede escribir otra).
    const salas = computed(() => [...new Set([...SALAS, ...store.grupos.map((g) => g.sala).filter(Boolean)])].sort((a, b) => a.localeCompare(b, "es")));
    // Lo que dice la lista de aulas y plazas para este taller y estos días, si no es lo que hay puesto.
    const sugerida = computed(() => {
      const a = aulaDelGrupo(tallerPorId.value.get(props.modelo.taller)?.nombre, props.modelo);
      return a && (a.sala !== props.modelo.sala || a.plazas !== props.modelo.aforo) ? a : null;
    });
    const ponerSugerida = () => { escribirSala.value = false; props.modelo.sala = sugerida.value.sala; props.modelo.aforo = sugerida.value.plazas; };
    // Desplegable normal, con «Otro sitio» para escribirlo (Vanesa, 18/12/2026: la lista del navegador salía rara)
    const escribirSala = ref(false);
    const salaElegida = computed({
      get: () => (escribirSala.value ? "__otro" : props.modelo.sala || ""),
      set: (v) => { escribirSala.value = v === "__otro"; props.modelo.sala = v === "__otro" ? "" : v; },
    });
    let plazasAntes = props.modelo.aforo || 15;
    const sinLimite = computed({
      get: () => props.modelo.aforo === 0,
      set: (si) => { if (si) { plazasAntes = props.modelo.aforo || plazasAntes; props.modelo.aforo = 0; } else props.modelo.aforo = plazasAntes; },
    });
    return { escribirSala, salaElegida, monitoresVivos, alternar, periodos, salas, sugerida, ponerSugerida, sinLimite };
  },
  template: `<div class="formulario">
    <div class="campos-fila">
      <label class="campo campo-corto">
        <span>Nº de grupo</span>
        <input v-model.number="modelo.numero" type="number" min="1" inputmode="numeric" :aria-invalid="!!errores.numero" />
        <small v-if="errores.numero" class="texto-error">{{ errores.numero }}</small>
      </label>
      <label class="campo">
        <span>Días</span>
        <input v-model="modelo.dias" autocomplete="off" placeholder="Lunes y miércoles" list="dias-habituales" :aria-invalid="!!errores.dias" />
        <datalist id="dias-habituales"><option>Lunes y miércoles</option><option>Martes y jueves</option><option>Lunes</option><option>Martes</option><option>Miércoles</option><option>Jueves</option><option>Viernes</option></datalist>
        <small v-if="errores.dias" class="texto-error">{{ errores.dias }}</small>
      </label>
    </div>
    <div class="campos-fila">
      <label class="campo">
        <span>Empieza</span>
        <input v-model="modelo.hora_inicio" type="time" step="300" :aria-invalid="!!errores.hora_inicio" />
        <small v-if="errores.hora_inicio" class="texto-error">{{ errores.hora_inicio }}</small>
      </label>
      <label class="campo">
        <span>Termina</span>
        <input v-model="modelo.hora_fin" type="time" step="300" :aria-invalid="!!errores.hora_fin" />
        <small v-if="errores.hora_fin" class="texto-error">{{ errores.hora_fin }}</small>
      </label>
    </div>
    <div class="campo">
      <label>Lugar (sala)
        <select v-model="salaElegida">
          <option value="">Sin elegir</option>
          <option v-for="s in salas" :key="s" :value="s">{{ s }}</option>
          <option value="__otro">Otro sitio (escribirlo)…</option>
        </select>
      </label>
      <input v-if="escribirSala" v-model="modelo.sala" autocomplete="off" maxlength="100" placeholder="Escribe el sitio" aria-label="Otro sitio" />
    </div>
    <p v-if="sugerida" class="sugerencia-aula">
      <span>Según la lista de aulas: <b>{{ sugerida.sala }}</b> · {{ sugerida.plazas ? sugerida.plazas + ' plazas' : 'sin límite de plazas' }}</span>
      <button type="button" class="boton boton-texto" @click="ponerSugerida">Poner esto</button>
    </p>
    <div class="campos-fila">
      <div class="campo">
        <label :for="'aforo-' + (modelo.taller || '')">Plazas</label>
        <input v-if="!sinLimite" :id="'aforo-' + (modelo.taller || '')" v-model.number="modelo.aforo" type="number" min="1" max="500" inputmode="numeric" :aria-invalid="!!errores.aforo" />
        <label class="casilla casilla-pequena"><input type="checkbox" v-model="sinLimite" /> Sin límite de plazas</label>
        <small v-if="errores.aforo" class="texto-error">{{ errores.aforo }}</small>
      </div>
      <label class="campo">
        <span>Precio (€)</span>
        <input v-model.number="modelo.precio" type="number" min="0" max="1000" step="0.5" inputmode="decimal" :aria-invalid="!!errores.precio" />
        <small v-if="modelo.precio === 0" class="nota">Gratis con el carnet de socio: no se cobra.</small>
        <small v-if="errores.precio" class="texto-error">{{ errores.precio }}</small>
      </label>
    </div>
    <fieldset class="elige">
      <legend>Monitores <small>(uno o varios)</small></legend>
      <div class="chips-elegir">
        <button v-for="m in monitoresVivos" :key="m.id" type="button" class="chip-elegir" :class="{ elegido: (modelo.monitores || []).includes(m.id) }" :aria-pressed="(modelo.monitores || []).includes(m.id)" @click="alternar(m.id)">
          <Icono v-if="(modelo.monitores || []).includes(m.id)" nombre="check" :tam="14" />{{ m.nombre }}
        </button>
      </div>
    </fieldset>
    <label class="campo">
      <span>¿Otro monitor? Escribe su nombre</span>
      <input v-model="modelo.monitorNuevo" autocomplete="off" placeholder="Opcional: se añade a la lista" />
    </label>
    <label class="campo"><span>Periodo</span>
      <select v-model="modelo.periodo">
        <option value="">Sin indicar</option>
        <option v-for="p in periodos" :key="p" :value="p">{{ p }}</option>
      </select>
    </label>
    <label class="campo"><span>Nota (nivel, material…)</span><textarea v-model="modelo.nota" rows="2" maxlength="2000"></textarea></label>
  </div>`,
};

// Campos de una visita guiada (crear y cambiar).
// Datos de una visita guiada o de una excursión (modelo.tipo = "excursion": salida y vuelta, destino y frase para la web).
export const CamposVisita = {
  props: { modelo: Object, errores: { type: Object, default: () => ({}) } },
  template: `<div class="formulario">
    <label class="campo">
      <span>{{ modelo.tipo === 'excursion' ? '¿Adónde se va?' : '¿Qué se visita?' }}</span>
      <input v-model="modelo.titulo" maxlength="150" autocomplete="off" :placeholder="modelo.tipo === 'excursion' ? 'Por ejemplo: Los Fiordos leoneses (Riaño)' : 'Por ejemplo: Murallas y adarve'" autofocus :aria-invalid="!!errores.titulo" />
      <small v-if="errores.titulo" class="texto-error">{{ errores.titulo }}</small>
    </label>
    <label v-if="modelo.tipo === 'excursion'" class="campo">
      <span>Provincia o zona <small>(opcional)</small></span>
      <input v-model="modelo.destino" maxlength="150" autocomplete="off" placeholder="Por ejemplo: León" />
    </label>
    <div class="campos-fila">
      <label class="campo">
        <span>{{ modelo.tipo === 'excursion' ? 'Salida' : 'Día' }}</span>
        <input v-model="modelo.fecha" type="date" min="2000-01-01" :aria-invalid="!!errores.fecha" />
        <small v-if="errores.fecha" class="texto-error">{{ errores.fecha }}</small>
      </label>
      <label v-if="modelo.tipo === 'excursion'" class="campo">
        <span>Vuelta <small>(si es más de un día)</small></span>
        <input v-model="modelo.fecha_fin" type="date" :min="modelo.fecha || '2000-01-01'" :aria-invalid="!!errores.fecha_fin" />
        <small v-if="errores.fecha_fin" class="texto-error">{{ errores.fecha_fin }}</small>
      </label>
      <label class="campo campo-corto">
        <span>{{ modelo.tipo === 'excursion' ? 'Hora de salida' : 'Hora' }}</span>
        <input v-model="modelo.hora" type="time" :aria-invalid="!!errores.hora" />
        <small v-if="errores.hora" class="texto-error">{{ errores.hora }}</small>
      </label>
    </div>
    <label class="campo">
      <span>{{ modelo.tipo === 'excursion' ? 'Lugar de salida del autobús' : 'Punto de encuentro' }}</span>
      <input v-model="modelo.punto" maxlength="200" autocomplete="off" :placeholder="modelo.tipo === 'excursion' ? 'Por ejemplo: Plaza de la Feria' : 'Por ejemplo: Puerta del Alcázar'" />
    </label>
    <div class="campos-fila">
      <label class="campo campo-corto">
        <span>Plazas</span>
        <input v-model.number="modelo.plazas" type="number" min="1" max="500" inputmode="numeric" :aria-invalid="!!errores.plazas" />
        <small v-if="errores.plazas" class="texto-error">{{ errores.plazas }}</small>
      </label>
      <label v-if="modelo.tipo !== 'excursion'" class="campo campo-corto">
        <span>Guías</span>
        <input v-model.number="modelo.guias" type="number" min="0" max="20" inputmode="numeric" :aria-invalid="!!errores.guias" />
        <small v-if="errores.guias" class="texto-error">{{ errores.guias }}</small>
      </label>
      <label class="campo campo-corto">
        <span>Precio por persona (€)</span>
        <input v-model.number="modelo.precio" type="number" min="0" :max="modelo.tipo === 'excursion' ? 5000 : 100" step="0.5" inputmode="decimal" :aria-invalid="!!errores.precio" />
        <small v-if="errores.precio" class="texto-error">{{ errores.precio }}</small>
      </label>
    </div>
    <label class="campo"><span>{{ modelo.tipo === 'excursion' ? 'Nota (qué incluye, qué llevar…)' : 'Nota (qué llevar, autobús…)' }}</span><textarea v-model="modelo.nota" rows="2" maxlength="2000"></textarea></label>
    <fieldset class="elige">
      <legend>En la web de la asociación</legend>
      <label class="campo">
        <span>Frase para la web <small>(opcional; se ve en internet)</small></span>
        <input v-model="modelo.descripcion" maxlength="300" autocomplete="off" :placeholder="modelo.tipo === 'excursion' ? 'Por ejemplo: Naturaleza espectacular en los Picos de Europa. Rutas y relax.' : 'Por ejemplo: Recorrido por el adarve con guía.'" />
      </label>
      <label class="casilla casilla-pequena"><input type="checkbox" v-model="modelo.ocultar_web" /> No sacarla en la web</label>
    </fieldset>
  </div>`,
};
