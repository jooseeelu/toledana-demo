// Excursiones (Vanesa, 17/12/2026): las de uno o varios días (Sevilla, los Fiordos leoneses…). Son la misma
// pantalla que las visitas guiadas, con salida y vuelta, destino y una frase para la web.
import Visitas from "./Visitas.js";

export default {
  components: { Visitas },
  template: `<Visitas tipo="excursion" />`,
};
