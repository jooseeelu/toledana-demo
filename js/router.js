// Rutas por hash: #/nombre/id (y, si se llega desde otra pantalla, ?desde=horario para saber adónde volver)
import { ref } from "vue";

const leer = () => {
  const [camino, consulta = ""] = (location.hash || "").replace(/^#\/?/, "").split("?");
  const p = camino.split("/");
  return { nombre: p[0] || "inicio", id: p[1] || "", desde: new URLSearchParams(consulta).get("desde") || "" };
};

export const ruta = ref(leer());

window.addEventListener("hashchange", () => {
  ruta.value = leer();
  window.scrollTo(0, 0);
});

export const ir = (destino) => { location.hash = "#/" + destino; };
export const volver = (porDefecto) => { if (history.length > 1) history.back(); else ir(porDefecto); };
// Ir sin dejar rastro en el historial (p. ej. tras dar de alta, para que «Volver» no regrese al formulario).
export const reemplazar = (destino) => { history.replaceState(null, "", "#/" + destino); ruta.value = leer(); window.scrollTo(0, 0); };
