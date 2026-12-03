import { pedirAnalisis, conversar, analizarEscritorio, proveedorActual, datosProveedor, PROVEEDORES } from "./coach.js";
import { prepararImagen, construirResultado, resumirResultado } from "./escritorio.js";
import { guardarEscritorio } from "./datos.js";
import { estadosPorElemento } from "./comparacion.js";
const SEGUNDOS_MINIMOS_ANALISIS = 30;

const el = id => document.getElementById(id);

/**
 * Interfaz de chat con el coach.
 * @param {{ resumen: () => object, segundosActivos: () => number, irA: (pestania: string) => void }} app
 */
export function iniciarChat(app) {
  const mensajes = el("mensajes");
  const form = el("formChat");
  const entrada = el("entradaChat");
  const enviar = el("btnEnviar");
  const foto = el("fotoEscritorio");
  const chips = [...document.querySelectorAll("#sugerencias .chip")];

  /** Solo turnos reales (usuario ↔ coach) que se le mandan a la IA. */
  const historial = [];
  let ocupado = false;

  function clave() {
    return datosProveedor(proveedorActual()).clave;
  }

  function bajar() {
    mensajes.scrollTop = mensajes.scrollHeight;
  }

  function agregar(rol, contenido, { error = false } = {}) {
    const fila = document.createElement("div");
    fila.className = `msj ${rol}${error ? " error" : ""}`;
    if (rol === "coach") {
      const avatar = document.createElement("span");
      avatar.className = "avatar chica";
      avatar.setAttribute("aria-hidden", "true");
      avatar.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.6"/><path d="M12 9v11M8 12.5l4-2.5 4 2.5"/></svg>';
      fila.appendChild(avatar);
    }
    const burbuja = document.createElement("div");
    burbuja.className = "burbuja";
    if (typeof contenido === "string") {
      burbuja.textContent = contenido;
    } else {
      burbuja.appendChild(contenido);
    }
    fila.appendChild(burbuja);
    mensajes.appendChild(fila);
    bajar();
    return burbuja;
  }

  function escribiendo(texto = "Pensando") {
    const burbuja = agregar("coach", "");
    const indicador = document.createElement("span");
    indicador.className = "escribiendo";
    indicador.innerHTML = "<i></i><i></i><i></i><span></span>";
    indicador.lastElementChild.textContent = texto;
    burbuja.appendChild(indicador);
    return {
      avisar: aviso => { indicador.lastElementChild.textContent = aviso; bajar(); },
      quitar: () => burbuja.parentElement.remove()
    };
  }

  function errorConAccion(texto, etiquetaBoton, pestania) {
    const caja = document.createElement("div");
    caja.textContent = texto;
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "btn chico accion";
    boton.textContent = etiquetaBoton;
    boton.addEventListener("click", () => app.irA(pestania));
    caja.appendChild(document.createElement("br"));
    caja.appendChild(boton);
    agregar("coach", caja, { error: true });
  }

  function pedirClave() {
    const proveedor = PROVEEDORES[proveedorActual()];
    errorConAccion(`Para charlar necesito tu API key de ${proveedor.nombre}. Cargala y guardala en Ajustes.`, "Ir a Ajustes", "ajustes");
  }

  function bloquear(valor) {
    ocupado = valor;
    enviar.disabled = valor;
    chips.forEach(chip => chip.disabled = valor);
  }

  async function ejecutar(textoUsuario, tarea) {
    if (ocupado) {
      return;
    }
    const k = clave();
    if (!k) {
      pedirClave();
      return;
    }
    bloquear(true);
    const indicador = escribiendo();
    try {
      await tarea(indicador);
    } catch (error) {
      indicador.quitar();
      // El turno del usuario que falló se descarta para no romper la alternancia usuario/coach.
      if (historial.at(-1)?.rol === "usuario" && historial.at(-1).texto === textoUsuario) {
        historial.pop();
      }
      agregar("coach", error.message, { error: true });
    } finally {
      bloquear(false);
      entrada.focus();
    }
  }

  function enviarTexto(texto) {
    texto = texto.trim();
    if (!texto || ocupado) {
      return;
    }
    agregar("usuario", texto);
    if (!clave()) {
      pedirClave();
      return;
    }
    historial.push({ rol: "usuario", texto });
    ejecutar(texto, async indicador => {
      const respuesta = await conversar(historial, app.resumen(), indicador.avisar);
      indicador.quitar();
      historial.push({ rol: "coach", texto: respuesta });
      agregar("coach", respuesta);
    });
  }

  function analizarSesion() {
    if (ocupado) {
      return;
    }
    const pedido = "Analizá mi sesión";
    agregar("usuario", pedido);
    if (!clave()) {
      pedirClave();
      return;
    }
    if (app.segundosActivos() < SEGUNDOS_MINIMOS_ANALISIS) {
      errorConAccion("Necesito al menos 30 segundos de sesión calibrada para analizar algo. Activá la cámara, calibrá y volvé en un ratito.", "Ir a la cámara", "camara");
      return;
    }
    historial.push({ rol: "usuario", texto: pedido });
    ejecutar(pedido, async indicador => {
      indicador.avisar("Analizando tu sesión");
      const respuesta = await pedirAnalisis(app.resumen(), indicador.avisar);
      indicador.quitar();
      historial.push({ rol: "coach", texto: respuesta });
      agregar("coach", respuesta);
    });
  }

  async function analizarFoto(archivo) {
    if (ocupado || !archivo) {
      return;
    }
    let imagen;
    try {
      imagen = await prepararImagen(archivo);
    } catch (error) {
      console.error(error);
      agregar("coach", "No se pudo leer la imagen. Probá con una foto en JPG o PNG.", { error: true });
      return;
    }

    const vista = document.createElement("div");
    const img = document.createElement("img");
    img.src = imagen.url;
    img.alt = "Foto de mi escritorio";
    vista.appendChild(img);
    vista.appendChild(document.createTextNode("Analizá mi escritorio"));
    agregar("usuario", vista);

    if (!clave()) {
      pedirClave();
      return;
    }
    const pedido = "Te mandé una foto de mi escritorio para que la analices.";
    historial.push({ rol: "usuario", texto: pedido });
    ejecutar(pedido, async indicador => {
      indicador.avisar("Analizando tu escritorio");
      const datos = await analizarEscritorio(imagen, indicador.avisar);
      indicador.quitar();
      if (datos.esValida) {
        guardarEscritorio(datos.puntaje, datos.resumen, estadosPorElemento(datos.elementos));
      }
      historial.push({ rol: "coach", texto: resumirResultado(datos) });
      agregar("coach", construirResultado(datos));
    });
  }

  // Autoajuste de altura del textarea
  function ajustarAltura() {
    entrada.style.height = "auto";
    entrada.style.height = `${entrada.scrollHeight}px`;
  }

  form.addEventListener("submit", evento => {
    evento.preventDefault();
    const texto = entrada.value;
    entrada.value = "";
    ajustarAltura();
    enviarTexto(texto);
  });

  entrada.addEventListener("input", ajustarAltura);
  entrada.addEventListener("keydown", evento => {
    if (evento.key === "Enter" && !evento.shiftKey && !evento.isComposing) {
      evento.preventDefault();
      form.requestSubmit();
    }
  });

  foto.addEventListener("change", () => {
    analizarFoto(foto.files[0]);
    foto.value = "";
  });

  chips.forEach(chip => chip.addEventListener("click", () => {
    if (chip.dataset.accion === "sesion") {
      analizarSesion();
    } else if (chip.dataset.accion === "escritorio") {
      foto.click();
    } else if (chip.dataset.texto) {
      enviarTexto(chip.dataset.texto);
    }
  }));

  agregar("coach", "¡Hola! Soy tu coach de postura. Puedo analizar tu sesión, revisar una foto de tu escritorio o responderte cualquier duda sobre cómo sentarte, estirarte o acomodar tu puesto. ¿En qué te ayudo?");
}
