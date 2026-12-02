import { analizarEscritorio } from "./coach.js";

const CLAVE_STORAGE = "erguido_clave_ia";
const LADO_MAXIMO = 1280;

const el = id => document.getElementById(id);
const entrada = el("fotoEscritorio");
const boton = el("btnAnalizarEscritorio");
const vista = el("vistaEscritorio");
const resultado = el("resultadoEscritorio");

let imagen = null;

async function prepararImagen(archivo) {
  const mapa = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(mapa.width, mapa.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(mapa.width * escala);
  lienzo.height = Math.round(mapa.height * escala);
  lienzo.getContext("2d").drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  const url = lienzo.toDataURL("image/jpeg", 0.85);
  return { url, base64: url.split(",")[1], tipo: "image/jpeg" };
}

function mensaje(texto) {
  resultado.innerHTML = "";
  const parrafo = document.createElement("p");
  parrafo.className = "mensaje";
  parrafo.textContent = texto;
  resultado.appendChild(parrafo);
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

function mostrarResultado(datos) {
  resultado.innerHTML = "";

  if (!datos.esValida) {
    mensaje(datos.motivoInvalida || "La foto no parece mostrar un puesto de trabajo. Probá con otra.");
    return;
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
}

entrada.addEventListener("change", async () => {
  const archivo = entrada.files[0];
  if (!archivo) {
    return;
  }
  try {
    imagen = await prepararImagen(archivo);
    vista.src = imagen.url;
    vista.classList.remove("oculto");
    boton.disabled = false;
    resultado.innerHTML = "";
  } catch (error) {
    console.error(error);
    imagen = null;
    boton.disabled = true;
    vista.classList.add("oculto");
    mensaje("No se pudo leer la imagen. Probá con una foto en JPG o PNG.");
  }
});

boton.addEventListener("click", async () => {
  const clave = el("claveIA").value.trim() || localStorage.getItem(CLAVE_STORAGE);
  if (!clave) {
    mensaje("Primero cargá tu API key de Gemini en la tarjeta Coach IA.");
    return;
  }
  if (!imagen) {
    return;
  }

  boton.disabled = true;
  mensaje("Analizando tu escritorio...");
  try {
    mostrarResultado(await analizarEscritorio(clave, imagen.base64, imagen.tipo, mensaje));
  } catch (error) {
    mensaje(error.message);
  } finally {
    boton.disabled = false;
  }
});
