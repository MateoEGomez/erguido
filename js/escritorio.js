import { analizarEscritorio } from "./coach.js";
import { guardarEscritorio } from "./progreso.js";


const LADO_MAXIMO = 1280;

export async function prepararImagen(archivo) {
  const mapa = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(mapa.width, mapa.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(mapa.width * escala);
  lienzo.height = Math.round(mapa.height * escala);
  lienzo.getContext("2d").drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  const url = lienzo.toDataURL("image/jpeg", 0.85);
  return { url, base64: url.split(",")[1], tipo: "image/jpeg" };
}

function crear(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);
  if (clase) {
    elemento.className = clase;
  }
  if (texto !== undefined) {
    elemento.textContent = texto;
  }
  return elemento;
}

function nivel(puntaje) {
  if (puntaje >= 75) {
    return "bien";
  }
  return puntaje >= 50 ? "mejorable" : "mal";
}

/** Arma el bloque visual con el resultado del análisis del escritorio. */
export function construirResultado(datos) {
  const resultado = crear("div", "resultado-escritorio");

  if (!datos.esValida) {
    resultado.appendChild(crear("p", "mensaje", datos.motivoInvalida || "La foto no parece mostrar un puesto de trabajo. Probá con otra."));
    return resultado;
  }

  const encabezado = crear("div", "encabezado-resultado");
  encabezado.appendChild(crear("div", `puntaje-escritorio ${nivel(datos.puntaje)}`, datos.puntaje));
  encabezado.appendChild(crear("p", "", datos.resumen));
  resultado.appendChild(encabezado);

  const grilla = crear("div", "grilla-elementos");
  for (const item of datos.elementos || []) {
    const clase = item.estado.replace(/\s/g, "-");
    const tarjeta = crear("div", `elemento ${clase}`);
    const titulo = crear("div", "elemento-titulo");
    titulo.appendChild(crear("span", "", item.elemento));
    titulo.appendChild(crear("span", `insignia ${clase}`, item.estado));
    tarjeta.appendChild(titulo);
    tarjeta.appendChild(crear("span", "observacion", item.observacion));
    if (item.estado !== "bien") {
      tarjeta.appendChild(crear("span", "", item.recomendacion));
    }
    grilla.appendChild(tarjeta);
  }
  resultado.appendChild(grilla);

  if (datos.pasos?.length) {
    resultado.appendChild(crear("span", "etiqueta", "Qué cambiar primero"));
    const lista = crear("ol", "pasos");
    datos.pasos.forEach(paso => lista.appendChild(crear("li", "", paso)));
    resultado.appendChild(lista);
  }
  return resultado;
}

/** Resumen en texto del análisis, para que el coach lo tenga como contexto en la charla. */
export function resumirResultado(datos) {
  if (!datos.esValida) {
    return `No pude analizar la foto: ${datos.motivoInvalida || "no parece un puesto de trabajo"}.`;
  }
  const elementos = (datos.elementos || []).map(e => `- ${e.elemento}: ${e.estado}. ${e.observacion}`).join("\n");
  const pasos = (datos.pasos || []).map((p, i) => `${i + 1}. ${p}`).join("\n");
  return `Análisis de tu escritorio (puntaje ${datos.puntaje}/100): ${datos.resumen}\n${elementos}\nQué cambiar primero:\n${pasos}`;
}
