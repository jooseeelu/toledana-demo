// Generador mínimo de PDF, sin dependencias: texto y rectángulos con medidas en MILÍMETROS.
// Basta para las etiquetas (no hace falta jsPDF). Funciones puras: se prueba con `node --test`.
//
// - Usa las letras Helvetica que trae cualquier lector de PDF (no hay que incrustar fuentes)
//   con la codificación WinAnsi, que cubre el castellano (á, ñ, ü, º, «», ¿, ¡, €, –).
// - Pide al lector que imprima a tamaño real (/PrintScaling /None), aunque conviene avisar igualmente.
// - Coordenadas: (0, 0) es la esquina superior izquierda de la página, como en la hoja de pegatinas.

const PT = 72 / 25.4; // puntos por milímetro
export const mmAPt = (mm) => mm * PT;

// Anchos de Helvetica (milésimas del cuerpo de letra) de los caracteres 32 a 126.
const ANCHOS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, // espacio a /
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, // 0 a ?
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, // @ a O
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, // P a _
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, // ` a o
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, // p a ~
];
const ESPECIALES = { "º": 365, "ª": 370, "«": 556, "»": 556, "–": 556, "—": 1000, "€": 556, "¿": 611, "¡": 333, "·": 278, "…": 1000, "‘": 222, "’": 222, "“": 333, "”": 333 };

// Ancho de un texto en mm con un cuerpo de letra en puntos. Las letras con tilde miden como sin ella.
export function anchoTexto(texto, tam) {
  let total = 0;
  for (const c of String(texto)) {
    const base = c.normalize("NFD")[0];
    const codigo = base.charCodeAt(0);
    total += ESPECIALES[c] ?? (codigo >= 32 && codigo <= 126 ? ANCHOS[codigo - 32] : 556);
  }
  return (total / 1000) * tam / PT;
}

// Texto → bytes WinAnsi (Windows-1252). Lo que no existe en esa codificación se cambia por «?».
const WINANSI = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };
export function aWinAnsi(texto) {
  let s = "";
  for (const c of String(texto).normalize("NFC")) {
    const n = c.charCodeAt(0);
    const b = WINANSI[c] ?? ((n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) ? n : 0x3f);
    s += b === 0x28 || b === 0x29 || b === 0x5c ? "\\" + String.fromCharCode(b) : String.fromCharCode(b);
  }
  return s;
}

const num = (n) => (Math.round(n * 1000) / 1000).toString();

// Crea un documento. Uso:
//   const doc = crearPdf({ ancho: 210, alto: 297, titulo: "Etiquetas" });
//   doc.pagina(); doc.texto(10, 20, "Hola", { tam: 11 }); doc.rect(0, 11, 105, 25);
//   const bytes = doc.generar(); // Uint8Array
export function crearPdf({ ancho = 210, alto = 297, titulo = "" } = {}) {
  const paginas = [];
  let actual = null;
  const y = (mm) => num(mmAPt(alto - mm));
  const doc = {
    pagina() { actual = []; paginas.push(actual); return doc; },
    // x, base: punto de partida de la línea de texto (la base de las letras), en mm
    texto(x, base, texto, { tam = 11, negrita = false, centrado = false, gris = 0 } = {}) {
      if (!actual) doc.pagina();
      const ax = centrado ? x - anchoTexto(texto, tam) / 2 : x;
      actual.push(`BT ${num(gris)} g /${negrita ? "F2" : "F1"} ${num(tam)} Tf ${num(mmAPt(ax))} ${y(base)} Td (${aWinAnsi(texto)}) Tj ET`);
      return doc;
    },
    rect(x, ry, w, h, { grosor = 0.2, discontinua = false, gris = 0 } = {}) {
      if (!actual) doc.pagina();
      actual.push(`q ${num(gris)} G ${num(mmAPt(grosor))} w ${discontinua ? "[3 2] 0 d " : ""}${num(mmAPt(x))} ${y(ry + h)} ${num(mmAPt(w))} ${num(mmAPt(h))} re S Q`);
      return doc;
    },
    // Rectángulo relleno, sin borde. color: [r, g, b] de 0 a 1. Los colores de la app son muy suaves
    // (José Luis, 13/12/2026): en una impresora de blanco y negro salen como un gris muy claro.
    fondo(x, ry, w, h, { color = [0.93, 0.93, 0.93] } = {}) {
      if (!actual) doc.pagina();
      actual.push(`q ${color.map(num).join(" ")} rg ${num(mmAPt(x))} ${y(ry + h)} ${num(mmAPt(w))} ${num(mmAPt(h))} re f Q`);
      return doc;
    },
    linea(x1, y1, x2, y2, { grosor = 0.2, gris = 0 } = {}) {
      if (!actual) doc.pagina();
      actual.push(`q ${num(gris)} G ${num(mmAPt(grosor))} w ${num(mmAPt(x1))} ${y(y1)} m ${num(mmAPt(x2))} ${y(y2)} l S Q`);
      return doc;
    },
    get numPaginas() { return paginas.length; },
    generar() {
      if (!paginas.length) doc.pagina();
      const objetos = []; // texto de cada objeto (el nº es la posición + 1)
      const nuevo = (t) => { objetos.push(t); return objetos.length; };
      const catalogo = nuevo(""); // se rellena al final
      const raiz = nuevo("");
      const f1 = nuevo("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      const f2 = nuevo("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      const hijos = [];
      for (const ops of paginas) {
        const contenido = ops.join("\n");
        const c = nuevo(`<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`);
        hijos.push(nuevo(`<< /Type /Page /Parent ${raiz} 0 R /MediaBox [0 0 ${num(mmAPt(ancho))} ${num(mmAPt(alto))}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`));
      }
      objetos[raiz - 1] = `<< /Type /Pages /Kids [${hijos.map((h) => h + " 0 R").join(" ")}] /Count ${hijos.length} >>`;
      objetos[catalogo - 1] = `<< /Type /Catalog /Pages ${raiz} 0 R /ViewerPreferences << /PrintScaling /None >> >>`;
      const info = nuevo(`<< /Title (${aWinAnsi(titulo)}) /Producer (La Toledana) >>`);

      let salida = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
      const posiciones = [];
      objetos.forEach((t, i) => { posiciones.push(salida.length); salida += `${i + 1} 0 obj\n${t}\nendobj\n`; });
      const xref = salida.length;
      salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n` + posiciones.map((p) => String(p).padStart(10, "0") + " 00000 n \n").join("");
      salida += `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogo} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const bytes = new Uint8Array(salida.length);
      for (let i = 0; i < salida.length; i++) bytes[i] = salida.charCodeAt(i) & 0xff;
      return bytes;
    },
  };
  return doc;
}
