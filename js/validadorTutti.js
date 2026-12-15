const PALABRAS_CLAVE_CATEGORIA = {
  nombre: ["nombre propio", "nombre de pila", "antropónimo", "nombre masculino", "nombre femenino"],
  animal: ["animal", "especie", "mamífero", "ave", "pez", "reptil", "insecto", "anfibio", "género de"],
  "país / ciudad": ["país", "ciudad", "capital", "municipio", "localidad", "provincia", "estado", "república", "pueblo"],
  color: ["color", "tonalidad", "matiz", "pigmento"],
  "fruta / verdura": ["fruta", "fruto", "verdura", "hortaliza", "planta", "árbol", "comestible", "especia", "vegetal"],
  objeto: ["herramienta", "instrumento", "utensilio", "mueble", "dispositivo", "prenda", "vehículo", "objeto", "máquina"]
};

export function limpiarPalabra(texto) {
  return (texto || "")
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z\s]/g, "");
}

export function cumpleLetraBasica(palabraRaw, letraSorteada) {
  const limpia = limpiarPalabra(palabraRaw);
  const letraNorm = limpiarPalabra(letraSorteada);
  if (limpia.length < 2) return false;
  if (!limpia.startsWith(letraNorm)) return false;
  if (/^(.)\1+$/.test(limpia)) return false;
  return true;
}

export async function validarConDiccionario(palabraRaw, letraSorteada, categoria) {
  if (!cumpleLetraBasica(palabraRaw, letraSorteada)) {
    return { valida: false, motivo: "No empieza con la letra o es inválida" };
  }

  const termino = palabraRaw.trim();
  const catNorm = categoria.toLowerCase().trim();
  const keywords = PALABRAS_CLAVE_CATEGORIA[catNorm];

  try {
    const host = "es" + ".wikipedia" + ".org";
    const path = "/w/api" + ".php";
    const qs = "?action=query&list=search&format=json&origin=*&srlimit=3&srsearch=" + encodeURIComponent(termino);

    const resp = await fetch("https://" + host + path + qs);
    const data = await resp.json();
    const resultados = data?.query?.search || [];

    if (resultados.length === 0) {
      return { valida: false, motivo: "No existe en diccionario" };
    }

    if (!keywords) {
      return { valida: true, motivo: "Verificada" };
    }

    const textoSnippets = resultados
      .map((r) => `${r.title} ${r.snippet}`.toLowerCase())
      .join(" ");

    const coincideCategoria = keywords.some((kw) => textoSnippets.includes(kw));

    return coincideCategoria
      ? { valida: true, motivo: "Coincide con categoría" }
      : { valida: false, motivo: `No parece ser ${categoria}` };
  } catch {
    return { valida: true, motivo: "Sin conexión para verificar" };
  }
}

