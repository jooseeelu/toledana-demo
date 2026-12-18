// Partes de WhatsApp sin pantalla (se prueban con tests): el móvil, el enlace y rellenar las plantillas.

/** El primer móvil español del texto («920 22 11 00 / 666 11 22 33» → «34666112233»), o "" si no hay. */
export const movilWhatsApp = (tel) => {
  const valido = (d) => { const m = /^(?:0034|34)?([67]\d{8})$/.exec(d); return m ? "34" + m[1] : ""; };
  // Trozos de cifras separados por espacios, puntos o guiones; se prueban juntando trozos seguidos.
  for (const trozo of String(tel || "").match(/\+?\d[\d .\-()]*\d/g) || []) {
    const grupos = trozo.replace(/[()+]/g, "").split(/[ .\-]+/).filter(Boolean);
    for (let i = 0; i < grupos.length; i++) {
      let d = "";
      for (let j = i; j < grupos.length && d.length < 13; j++) { d += grupos[j]; const ok = valido(d); if (ok) return ok; }
    }
  }
  return "";
};
/** Enlace para abrir WhatsApp con el texto escrito (api.whatsapp.com: con wa.me, WhatsApp de escritorio estropeaba los emoticonos). */
export const urlWhatsApp = (tel, texto = "") => {
  const n = movilWhatsApp(tel);
  return n ? "https://api.whatsapp.com/send?phone=" + n + (texto ? "&text=" + encodeURIComponent(texto) : "") : "";
};

/** Rellena las {variables}; las que no tienen dato quedan vacías. */
export const rellenar = (texto, datos) => String(texto || "").replace(/\{(\w+)\}/g, (_, v) => (datos[v] ?? "") + "")
  .replace(/\(\s*\)/g, "").replace(/[ \t]+([.,:;)])/g, "$1").replace(/[ \t]{2,}/g, " ").trim();
