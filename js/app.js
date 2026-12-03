import {
  PoseLandmarker,
  FaceLandmarker,
  FilesetResolver,
  DrawingUtils
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
import { PROBLEMAS, calcularMetricas, estimarDistancia, estimarDistanciaCara, suavizar, calcularBase, mediana, hombrosConfiables, evaluar, manoLevantada } from "./postura.js";
import { crearSilueta, dibujarSilueta, ubicarHombros } from "./silueta.js";
import "./panelIA.js";
import { leerPerfil } from "./preferencias.js";
import "./cuestionario.js";
import { iniciarSentado, sumarSegundos, segundosSentadoHoy } from "./sentado.js";
import { guardarSesion } from "./datos.js";
import "./cuenta.js";
import "./progreso.js";
import { notificar, pedirPermisoNotificaciones } from "./notificaciones.js";
import { mostrarResumen } from "./resumen.js";
import { soportaFlotante, abrirFlotante } from "./flotante.js";
import { armarRutina, crearContador } from "./ejercicios.js";
import { iniciarChat } from "./chat.js";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODELO_POSE = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
const MODELO_CARA = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const CADA_CUADROS_CARA = 2;
const MAX_HISTORIAL = 600;
const PESTANIA_STORAGE = "erguido_pestania";

const COLORES = {
  bien: "#34d399",
  aviso: "#fbbf24",
  mal: "#f87171",
  ausente: "#2a2540",
  iris: "#c4b5fd",
  guia: "#c4b5fd"
};
const LECTURAS_DISTANCIA = 15;
const VENTANA_HOMBROS = 2000;
const GIRO_MINIMO = 0.45;
const GIRO_MAXIMO = 1.1;
const MUESTRAS_CALIBRACION = 10;
const ESPERA_CALIBRACION = 6000;

const TITULOS_PAUSA = {
  caminata: "Hora de moverte",
  movimiento: "Movete sin levantarte",
  estiramiento: "Hora de estirarte"
};

function formatearReloj(segundos) {
  const restante = Math.max(segundos, 0);
  return restante >= 60 ? `${Math.floor(restante / 60)}:${String(restante % 60).padStart(2, "0")}` : String(restante);
}

const el = id => document.getElementById(id);
const video = el("video");
const lienzo = el("lienzo");
const ctx = lienzo.getContext("2d");
const historialCanvas = el("historial");
const historialCtx = historialCanvas.getContext("2d");

const AUSENCIA_PARA_PAUSAR = 30000;
const MANO_PARA_REANUDAR = 1000;
const MINIMO_PARA_TERMINAR = 30;
const ESPERA_SILUETA = 1000;
const ESPERA_COMPLETADO = 1800;
const ESPERA_TRAS_PAUSA = 10000;
const TONOS_PAUSA = [523, 392];
const TONOS_COMPLETADO = [880, 1175, 1568];
const DURACION_SILUETA_VERDE = 1500;
const MENSAJES_PAUSA = {
  ausencia: {
    titulo: "Sesión en pausa",
    sinPersona: "No te vi frente a la pantalla. Cuando vuelvas, saludá levantando una mano para seguir.",
    tituloConPersona: "¡Hola de nuevo!",
    conPersona: "Saludá levantando una mano a la altura de la cabeza para seguir con la sesión."
  },
  manual: {
    titulo: "En pausa",
    sinPersona: "Pausaste la sesión. Cuando quieras seguir, saludá levantando una mano o tocá Reanudar.",
    tituloConPersona: "En pausa",
    conPersona: "Saludá levantando una mano a la altura de la cabeza o tocá Reanudar para seguir."
  }
};

const estado = {
  detector: null,
  detectorCara: null,
  cuadro: 0,
  distanciaCara: null,
  iris: null,
  dibujante: null,
  camaraActiva: false,
  metricas: null,
  base: null,
  calibrando: false,
  muestras: [],
  cuadrosCalibracion: [],
  silueta: null,
  anclaSilueta: null,
  siluetaVisible: false,
  siluetaVerdeHasta: 0,
  problemas: [],
  presente: false,
  inicioProblema: null,
  enAlerta: false,
  segundosActivos: 0,
  segundosBien: 0,
  alertas: 0,
  segundosPorProblema: {},
  porHora: {},
  alertasPorProblema: {},
  historial: [],
  ultimaSesion: null,
  segundosDesdePausa: 0,
  pausasHechas: 0,
  medirDesde: 0,
  sumaDistancia: 0,
  lecturasHombros: [],
  lecturasDistancia: [],
  distanciaFiltrada: null,
  ultimaDistanciaMostrada: 0,
  ultimoTiempoVideo: -1,
  ultimoTic: 0,
  ausenteDesde: null,
  pausaAutomatica: false,
  motivoPausa: "ausencia",
  manoDesde: null,
  generacion: 0,
  flotante: null,
  audio: null
};

function ajustes() {
  return {
    sensibilidad: parseFloat(el("sensibilidad").value),
    demora: parseInt(el("demora").value, 10) * 1000,
    intervaloPausa: parseInt(el("intervaloPausa").value, 10) * 60,
    sonido: el("sonido").checked,
    distanciaMinima: parseInt(el("distanciaMinima").value, 10),
    tipoPausa: el("tipoPausa").value
  };
}

async function crearDetector(Clase, archivos, modelo, opciones) {
  try {
    return await Clase.createFromOptions(archivos, {
      baseOptions: { modelAssetPath: modelo, delegate: "GPU" },
      ...opciones
    });
  } catch (error) {
    console.warn("Falló la GPU, se usa la CPU", error);
    return await Clase.createFromOptions(archivos, {
      baseOptions: { modelAssetPath: modelo, delegate: "CPU" },
      ...opciones
    });
  }
}

async function cargarModelos() {
  const archivos = await FilesetResolver.forVisionTasks(WASM);
  estado.detector = await crearDetector(PoseLandmarker, archivos, MODELO_POSE, { runningMode: "VIDEO", numPoses: 1 });
  estado.dibujante = new DrawingUtils(ctx);
  try {
    estado.detectorCara = await crearDetector(FaceLandmarker, archivos, MODELO_CARA, { runningMode: "VIDEO", numFaces: 1 });
  } catch (error) {
    console.warn("No se pudo cargar el modelo de cara, se usa la estimación por pose", error);
  }
}

async function pedirCamara() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    const error = new Error("Contexto inseguro");
    error.name = "InsecureContext";
    throw error;
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false
    });
  } catch (error) {
    if (error.name === "OverconstrainedError") {
      return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
    throw error;
  }
}

const MENSAJES_ERROR = {
  NotAllowedError: "No diste permiso para usar la cámara. Tocá el ícono de la cámara en la barra de direcciones, elegí \"Permitir\" y probá de nuevo.",
  SecurityError: "El navegador bloqueó la cámara. Revisá los permisos del sitio y probá de nuevo.",
  NotReadableError: "La cámara está siendo usada por otra app (Zoom, Teams, Meet, OBS u otra pestaña). Cerrala y probá de nuevo.",
  AbortError: "La cámara está siendo usada por otra app (Zoom, Teams, Meet, OBS u otra pestaña). Cerrala y probá de nuevo.",
  NotFoundError: "No se encontró ninguna cámara. Conectá una y probá de nuevo.",
  InsecureContext: "La cámara solo funciona en https o en localhost. Abrí la app desde erguido.vercel.app.",
  Modelos: "No se pudieron descargar los modelos de detección. Revisá la conexión a internet y probá de nuevo."
};

async function activarCamara() {
  const boton = el("btnCamara");
  boton.disabled = true;
  el("cartel").textContent = "Pidiendo permiso para la cámara...";

  try {
    const stream = await pedirCamara();
    video.srcObject = stream;
    await video.play();
    if (!video.videoWidth) {
      await new Promise(resolver => video.addEventListener("loadeddata", resolver, { once: true }));
    }

    if (!estado.detector) {
      el("cartel").textContent = "Cargando modelos de detección (puede tardar unos segundos)...";
      try {
        await cargarModelos();
      } catch (error) {
        stream.getTracks().forEach(pista => pista.stop());
        video.srcObject = null;
        error.name = "Modelos";
        throw error;
      }
    }

    document.documentElement.style.setProperty("--proporcion", (video.videoWidth / video.videoHeight).toFixed(4));
    lienzo.width = video.videoWidth;
    lienzo.height = video.videoHeight;
    estado.camaraActiva = true;
    el("cartel").classList.add("oculto");
    boton.textContent = "Cámara activa";
    el("btnCalibrar").disabled = false;
    el("btnPausar").disabled = false;
    el("btnFlotante").disabled = false;
    estado.ultimoTic = performance.now();
    mostrarEstado("gris", "Sin calibrar", "Sentate derecho, mirá la pantalla y tocá \"Calibrar postura\".");
    bucle();
  } catch (error) {
    console.error(error);
    boton.disabled = false;
    el("cartel").classList.remove("oculto");
    el("cartel").textContent = MENSAJES_ERROR[error.name]
      || `No se pudo iniciar la cámara (${error.name || "error desconocido"}). Recargá la página y probá de nuevo.`;
  }
}

function bucle(generacion = estado.generacion) {
  if (!estado.camaraActiva || generacion !== estado.generacion) {
    return;
  }
  const seguir = () => bucle(generacion);
  if (video.currentTime !== estado.ultimoTiempoVideo) {
    estado.ultimoTiempoVideo = video.currentTime;
    estado.cuadro++;
    if (estado.detectorCara && estado.cuadro % CADA_CUADROS_CARA === 0) {
      try {
        medirCara();
      } catch (error) {
        console.warn("Falló el modelo de cara, se desactiva", error);
        estado.detectorCara = null;
        estado.distanciaCara = null;
        estado.iris = null;
      }
    }
    try {
      procesar(estado.detector.detectForVideo(video, performance.now()));
    } catch (error) {
      console.error("Error en la detección de un cuadro", error);
    }
  }

  const ahora = performance.now();
  if (ahora - estado.ultimoTic > 5000) {
    estado.ultimoTic = ahora - 1000;
  }
  while (ahora - estado.ultimoTic >= 1000) {
    estado.ultimoTic += 1000;
    tic();
  }

  if (estado.flotante) {
    estado.flotante.ventana.requestAnimationFrame(seguir);
  } else if (document.hidden) {
    setTimeout(seguir, 500);
  } else {
    requestAnimationFrame(seguir);
  }
}

function medirCara() {
  const resultado = estado.detectorCara.detectForVideo(video, performance.now());
  const puntosCara = resultado.faceLandmarks?.[0];
  if (!puntosCara) {
    estado.distanciaCara = null;
    estado.iris = null;
    return;
  }
  estado.distanciaCara = estimarDistanciaCara(puntosCara, lienzo.width, lienzo.height);
  estado.iris = [puntosCara[468], puntosCara[473]];
}

function procesar(resultado) {
  ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  const puntos = resultado.landmarks?.[0];
  const nuevas = puntos ? calcularMetricas(puntos, lienzo.width, lienzo.height) : null;
  if (nuevas && estado.distanciaCara !== null) {
    nuevas.distanciaCm = estado.distanciaCara;
  }

  if (estado.pausaAutomatica) {
    procesarPausaAutomatica(puntos, nuevas);
    return;
  }

  if (pausaActivaAbierta()) {
    estado.ausenteDesde = null;
    if (nuevas) {
      dibujar(puntos);
    }
    controlarEjercicio(puntos, nuevas);
    return;
  }

  if (!nuevas) {
    estado.presente = false;
    estado.metricas = null;
    estado.inicioProblema = null;
    ocultarSilueta();
    salirDeAlerta();
    const distanciaCara = filtrarDistancia(estado.distanciaCara ?? (puntos ? estimarDistancia(puntos, lienzo.width, lienzo.height) : null));
    mostrarDistancia(distanciaCara);
    if (estado.calibrando) {
      return;
    }
    estado.ausenteDesde = estado.ausenteDesde || performance.now();
    if (estado.base && performance.now() - estado.ausenteDesde >= AUSENCIA_PARA_PAUSAR) {
      entrarPausa("ausencia");
      return;
    }
    if (distanciaCara !== null && muyCerca(distanciaCara)) {
      mostrarEstado("rojo", "Demasiado cerca", `Estás a unos ${Math.round(distanciaCara)} cm. Alejate a más de ${ajustes().distanciaMinima} cm.`);
      el("alerta").textContent = "Alejate de la pantalla: lo ideal es un brazo de distancia";
      el("alerta").classList.remove("oculto");
    } else {
      mostrarEstado("gris", "No te veo", "Ubicate de frente a la cámara, con los hombros a la vista.");
    }
    return;
  }

  estado.presente = true;
  estado.ausenteDesde = null;
  estado.metricas = suavizar(estado.metricas, nuevas);
  estado.metricas.distanciaCm = filtrarDistancia(nuevas.distanciaCm);
  estado.metricas.incHombros = filtrarHombros(nuevas);
  mostrarDistancia(estado.metricas.distanciaCm);
  dibujar(puntos);

  if (estado.calibrando) {
    estado.muestras.push(nuevas);
    estado.cuadrosCalibracion.push(puntos);
    return;
  }
  if (!estado.base) {
    return;
  }

  if (acomodandose()) {
    mostrarEstado("gris", "Volvé a acomodarte", "En unos segundos seguimos midiendo tu postura.");
    return;
  }

  estado.problemas = evaluar(estado.metricas, estado.base, ajustes().sensibilidad, ajustes().distanciaMinima, estado.problemas);
  actualizarAlertas();
  mostrarSilueta(puntos);
}

function acomodandose() {
  return performance.now() < estado.medirDesde;
}

function ocultarSilueta() {
  estado.anclaSilueta = null;
  estado.siluetaVisible = false;
  estado.siluetaVerdeHasta = 0;
}

function escalasSilueta() {
  if (estado.problemas.includes("cerca")) {
    const minima = ajustes().distanciaMinima;
    const objetivo = minima > 0 ? Math.min(1, estado.base.distanciaCm / minima) : 1;
    return { escala: objetivo, escalaHombros: objetivo };
  }
  const hombros = estado.metricas.anchoHombros / estado.base.anchoHombros;
  const escala = mediana([1, estado.base.distanciaCm / estado.metricas.distanciaCm, hombros]);
  return { escala, escalaHombros: Math.min(escala * GIRO_MAXIMO, Math.max(escala * GIRO_MINIMO, hombros)) };
}

function mostrarSilueta(puntos) {
  const ahora = performance.now();
  const hombros = ubicarHombros(puntos, lienzo.width, lienzo.height);
  estado.anclaSilueta = suavizar(estado.anclaSilueta, hombros);

  if (estado.problemas.length) {
    estado.siluetaVisible = estado.siluetaVisible || ahora - estado.inicioProblema >= ESPERA_SILUETA;
    estado.siluetaVerdeHasta = 0;
  } else if (estado.siluetaVisible) {
    estado.siluetaVisible = false;
    estado.siluetaVerdeHasta = ahora + DURACION_SILUETA_VERDE;
  }

  const corregida = ahora < estado.siluetaVerdeHasta;
  if (!estado.siluetaVisible && !corregida) {
    return;
  }
  dibujarSilueta(ctx, estado.silueta, estado.anclaSilueta, escalasSilueta(), corregida
    ? { color: COLORES.bien, relleno: "rgba(52, 211, 153, 0.22)", punteada: false }
    : { color: COLORES.guia, relleno: "rgba(196, 181, 253, 0.12)", punteada: true });
}

function dibujar(puntos) {
  const color = estado.enAlerta ? COLORES.mal : estado.problemas.length && estado.base ? COLORES.aviso : COLORES.bien;
  const conexiones = PoseLandmarker.POSE_CONNECTIONS.filter(c => c.start <= 14 && c.end <= 14);
  estado.dibujante.drawConnectors(puntos, conexiones, { color, lineWidth: 4 });
  const clave = [0, 7, 8, 11, 12].map(i => puntos[i]);
  const centroHombros = { x: (puntos[11].x + puntos[12].x) / 2, y: (puntos[11].y + puntos[12].y) / 2 };
  const centroOrejas = { x: (puntos[7].x + puntos[8].x) / 2, y: (puntos[7].y + puntos[8].y) / 2 };
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(centroHombros.x * lienzo.width, centroHombros.y * lienzo.height);
  ctx.lineTo(centroOrejas.x * lienzo.width, centroOrejas.y * lienzo.height);
  ctx.stroke();
  ctx.setLineDash([]);
  estado.dibujante.drawLandmarks(clave, { color: "#ffffff", fillColor: color, radius: 6 });
  if (estado.iris) {
    estado.dibujante.drawLandmarks(estado.iris, { color: "#ffffff", fillColor: COLORES.iris, radius: 3 });
  }
}

function enPausaActiva() {
  return !el("modalPausa").classList.contains("oculto");
}

function detalleBuenaPostura() {
  if (!hombrosConfiables(estado.metricas)) {
    return "Tus hombros no entran en la imagen, así que no se controla si están desnivelados. Alejate un poco o bajá la cámara.";
  }
  if (!hombrosConfiables(estado.base)) {
    return "Ahora sí se ven tus hombros. Tocá \"Recalibrar\" para controlarlos también.";
  }
  return "¡Seguí así!";
}

function actualizarAlertas() {
  // Durante la pausa activa te estás estirando: no hay mala postura ni alertas.
  if (enPausaActiva()) {
    estado.inicioProblema = null;
    salirDeAlerta();
    mostrarEstado("gris", "Pausa activa", "Estirate tranquilo, no se mide la postura.");
    return;
  }

  if (estado.problemas.length === 0) {
    estado.inicioProblema = null;
    salirDeAlerta();
    mostrarEstado("verde", "Buena postura", detalleBuenaPostura());
    return;
  }

  const ahora = performance.now();
  if (!estado.inicioProblema) {
    estado.inicioProblema = ahora;
  }
  const consejo = PROBLEMAS[estado.problemas[0]].consejo;
  const titulos = estado.problemas.map(p => PROBLEMAS[p].titulo).join(" · ");

  if (ahora - estado.inicioProblema >= ajustes().demora) {
    if (!estado.enAlerta) {
      entrarEnAlerta();
    }
    el("alerta").textContent = consejo;
    mostrarEstado("rojo", "Corregí tu postura", titulos);
  } else {
    mostrarEstado("amarillo", "Ojo con la postura", titulos);
  }
}

function entrarEnAlerta() {
  estado.enAlerta = true;
  estado.alertas++;
  for (const problema of estado.problemas) {
    estado.alertasPorProblema[problema] = (estado.alertasPorProblema[problema] || 0) + 1;
  }
  el("alerta").classList.remove("oculto");
  const opciones = ajustes();
  if (opciones.sonido) {
    sonar();
  }
  notificar(PROBLEMAS[estado.problemas[0]].consejo);
}

function salirDeAlerta() {
  estado.enAlerta = false;
  el("alerta").classList.add("oculto");
}

function sonar(tonos = [660, 660]) {
  if (!estado.audio) {
    estado.audio = new AudioContext();
  }
  const audio = estado.audio;
  tonos.forEach((frecuencia, indice) => {
    const retraso = indice * 0.22;
    const oscilador = audio.createOscillator();
    const volumen = audio.createGain();
    oscilador.frequency.value = frecuencia;
    volumen.gain.setValueAtTime(0.15, audio.currentTime + retraso);
    volumen.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + retraso + 0.18);
    oscilador.connect(volumen).connect(audio.destination);
    oscilador.start(audio.currentTime + retraso);
    oscilador.stop(audio.currentTime + retraso + 0.2);
  });
}

function filtrarHombros(nuevas) {
  const ahora = performance.now();
  estado.lecturasHombros = estado.lecturasHombros.filter(lectura => ahora - lectura.momento <= VENTANA_HOMBROS);
  if (nuevas.hombrosEnCuadro) {
    estado.lecturasHombros.push({ momento: ahora, valor: nuevas.incHombros });
  }
  return estado.lecturasHombros.length ? mediana(estado.lecturasHombros.map(lectura => lectura.valor)) : nuevas.incHombros;
}

function filtrarDistancia(centimetros) {
  if (centimetros === null) {
    estado.lecturasDistancia = [];
    estado.distanciaFiltrada = null;
    return null;
  }
  estado.lecturasDistancia.push(centimetros);
  if (estado.lecturasDistancia.length > LECTURAS_DISTANCIA) {
    estado.lecturasDistancia.shift();
  }
  const ordenadas = [...estado.lecturasDistancia].sort((a, b) => a - b);
  const mediana = ordenadas[Math.floor(ordenadas.length / 2)];
  estado.distanciaFiltrada = estado.distanciaFiltrada === null
    ? mediana
    : estado.distanciaFiltrada + (mediana - estado.distanciaFiltrada) * 0.08;
  return estado.distanciaFiltrada;
}

function muyCerca(centimetros) {
  const minima = ajustes().distanciaMinima;
  return minima > 0 && centimetros < minima;
}

function mostrarDistancia(centimetros) {
  const etiqueta = el("distancia");
  if (centimetros === null) {
    etiqueta.className = "distancia";
    etiqueta.textContent = "Distancia a la pantalla: –";
    return;
  }
  const ahora = performance.now();
  if (ahora - estado.ultimaDistanciaMostrada < 500) {
    return;
  }
  estado.ultimaDistanciaMostrada = ahora;
  const minima = ajustes().distanciaMinima;
  if (minima === 0) {
    etiqueta.className = "distancia";
    etiqueta.textContent = `Distancia a la pantalla: ~${Math.round(centimetros)} cm`;
    return;
  }
  etiqueta.className = muyCerca(centimetros) ? "distancia mal" : "distancia bien";
  etiqueta.textContent = `Distancia a la pantalla: ~${Math.round(centimetros)} cm (mín. ${minima})`;
}

function mostrarEstado(color, titulo, detalle) {
  const tarjeta = el("estado");
  tarjeta.className = `tarjeta estado ${color}`;
  el("estadoTexto").textContent = titulo;
  el("estadoDetalle").textContent = detalle;
  actualizarFlotante();
}

function actualizarFlotante() {
  if (!estado.flotante) {
    return;
  }
  const alerta = !el("alerta").classList.contains("oculto");
  const enPausaActiva = pausaActivaAbierta();
  const color = ["verde", "amarillo", "rojo"].find(c => el("estado").classList.contains(c)) || "gris";
  const distancia = el("distancia").textContent.match(/~\d+ cm/);

  estado.flotante.actualizar({
    color: enPausaActiva ? "verde" : color,
    alerta: alerta && !enPausaActiva,
    titulo: enPausaActiva ? "Pausa activa" : el("estadoTexto").textContent,
    detalle: enPausaActiva
      ? "Volvé a Erguido para hacer los ejercicios"
      : alerta ? el("alerta").textContent : el("estadoDetalle").textContent,
    puntaje: estado.segundosActivos ? `Postura ${el("puntaje").textContent} · ${el("tiempo").textContent}` : "Sesión sin iniciar",
    distancia: distancia ? distancia[0] : ""
  });
}

async function alternarFlotante() {
  if (estado.flotante) {
    estado.flotante.cerrar();
    return;
  }
  try {
    estado.flotante = await abrirFlotante([video, lienzo], cerrarFlotante);
    el("btnFlotante").textContent = "Cerrar flotante";
    el("cartel").textContent = "La cámara está en la ventana flotante";
    el("cartel").classList.remove("oculto");
    actualizarFlotante();
  } catch (error) {
    console.error(error);
    estado.flotante = null;
  }
}

function cerrarFlotante() {
  estado.flotante = null;
  el("btnFlotante").textContent = "Ventana flotante";
  el("cartel").classList.toggle("oculto", estado.camaraActiva);
  estado.generacion++;
  bucle();
}

function calibrar() {
  if (estado.calibrando) {
    return;
  }
  if (estado.pausaAutomatica) {
    estado.pausaAutomatica = false;
    estado.manoDesde = null;
    el("btnPausar").textContent = "Pausar";
  }
  estado.ausenteDesde = null;
  estado.calibrando = true;
  el("btnTerminar").disabled = true;
  estado.base = null;
  ocultarSilueta();
  salirDeAlerta();
  const cuenta = el("cuentaCalibracion");
  cuenta.classList.remove("oculto");
  let restante = 3;
  cuenta.textContent = `Sentate derecho y mirá la pantalla\n${restante}`;
  mostrarEstado("gris", "Calibrando...", "Quedate quieto con tu mejor postura.");

  const intervalo = setInterval(() => {
    restante--;
    if (restante > 0) {
      cuenta.textContent = `Sentate derecho y mirá la pantalla\n${restante}`;
      return;
    }
    clearInterval(intervalo);
    cuenta.textContent = "Midiendo...";
    estado.muestras = [];
    estado.cuadrosCalibracion = [];
    const limite = performance.now() + ESPERA_CALIBRACION;
    setTimeout(() => terminarCalibracion(limite), 2000);
  }, 1000);
}

function terminarCalibracion(limite) {
  if (estado.muestras.length < MUESTRAS_CALIBRACION && performance.now() < limite) {
    setTimeout(() => terminarCalibracion(limite), 250);
    return;
  }
  estado.calibrando = false;
  el("btnTerminar").disabled = estado.segundosActivos < MINIMO_PARA_TERMINAR;
  el("cuentaCalibracion").classList.add("oculto");
  if (estado.muestras.length < MUESTRAS_CALIBRACION) {
    mostrarEstado("gris", "No pude calibrar", "Asegurate de que se vean tu cara y tus hombros, y probá de nuevo.");
    return;
  }
  estado.base = calcularBase(estado.muestras);
  estado.silueta = crearSilueta(estado.cuadrosCalibracion, lienzo.width, lienzo.height);
  estado.cuadrosCalibracion = [];
  if (!estado.idSesion) {
    estado.idSesion = crypto.randomUUID();
    estado.inicioSesion = new Date().toISOString();
  }
  estado.metricas = { ...estado.base };
  el("btnCalibrar").textContent = "Recalibrar";
  if (muyCerca(estado.base.distanciaCm)) {
    mostrarEstado("amarillo", "Calibraste muy cerca", `Estabas a unos ${Math.round(estado.base.distanciaCm)} cm. Alejate a más de ${ajustes().distanciaMinima} cm o bajá la distancia mínima en Ajustes, y tocá "Recalibrar".`);
    return;
  }
  mostrarEstado("verde", "Buena postura", "Calibración lista. Te aviso si te desarmás.");
}

function entrarPausa(motivo) {
  estado.pausaAutomatica = true;
  estado.motivoPausa = motivo;
  estado.manoDesde = null;
  estado.inicioProblema = null;
  ocultarSilueta();
  salirDeAlerta();
  if (estado.idSesion) {
    guardarSesion(datosSesion());
  }
  el("btnPausar").textContent = "Reanudar";
  const mensajes = MENSAJES_PAUSA[motivo];
  mostrarEstado("gris", mensajes.titulo, mensajes.sinPersona);
}

function salirPausaAutomatica() {
  estado.pausaAutomatica = false;
  estado.ausenteDesde = null;
  estado.manoDesde = null;
  estado.ultimoTic = performance.now();
  el("btnPausar").textContent = "Pausar";
  mostrarEstado("verde", "Sesión reanudada", "¡Bienvenido de vuelta! Seguimos midiendo tu postura.");
  if (ajustes().sonido) {
    sonar();
  }
}

function procesarPausaAutomatica(puntos, nuevas) {
  const mensajes = MENSAJES_PAUSA[estado.motivoPausa];
  if (!puntos || !nuevas) {
    estado.manoDesde = null;
    mostrarEstado("gris", mensajes.titulo, mensajes.sinPersona);
    return;
  }
  dibujar(puntos);
  if (!manoLevantada(puntos, lienzo.width, lienzo.height)) {
    estado.manoDesde = null;
    mostrarEstado("gris", mensajes.tituloConPersona, mensajes.conPersona);
    return;
  }
  estado.manoDesde = estado.manoDesde || performance.now();
  if (performance.now() - estado.manoDesde >= MANO_PARA_REANUDAR) {
    salirPausaAutomatica();
    return;
  }
  mostrarEstado("amarillo", "Mantené la mano arriba…", "Un segundo más y seguimos.");
}

function alternarPausa() {
  if (estado.pausaAutomatica) {
    salirPausaAutomatica();
  } else {
    entrarPausa("manual");
  }
}

function terminarSesion() {
  if (estado.calibrando || estado.segundosActivos < MINIMO_PARA_TERMINAR) {
    return;
  }
  const datos = datosSesion();
  estado.ultimaSesion = { resumen: resumenSesion(), segundos: estado.segundosActivos };
  estado.flotante?.cerrar();
  apagarCamara();
  reiniciarSesion();
  mostrarResumen(datos);
}

function apagarCamara() {
  estado.camaraActiva = false;
  estado.generacion++;
  video.srcObject?.getTracks().forEach(pista => pista.stop());
  video.srcObject = null;
  ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  salirDeAlerta();
  mostrarDistancia(filtrarDistancia(null));
  el("cartel").textContent = "Sesión terminada. Activá la cámara para empezar otra.";
  el("cartel").classList.remove("oculto");
  el("btnCamara").textContent = "Activar cámara";
  el("btnCamara").disabled = false;
  el("btnCalibrar").textContent = "Calibrar postura";
  el("btnPausar").textContent = "Pausar";
  for (const id of ["btnCalibrar", "btnPausar", "btnFlotante"]) {
    el(id).disabled = true;
  }
  mostrarEstado("gris", "Sin calibrar", "Activá la cámara y calibrá para empezar una sesión nueva.");
}

function reiniciarSesion() {
  ocultarSilueta();
  Object.assign(estado, {
    idSesion: null,
    inicioSesion: null,
    base: null,
    silueta: null,
    metricas: null,
    problemas: [],
    presente: false,
    inicioProblema: null,
    ausenteDesde: null,
    pausaAutomatica: false,
    manoDesde: null,
    distanciaCara: null,
    iris: null,
    ultimoTiempoVideo: -1,
    segundosActivos: 0,
    segundosBien: 0,
    alertas: 0,
    segundosPorProblema: {},
    porHora: {},
    alertasPorProblema: {},
    historial: [],
    segundosDesdePausa: 0,
    pausasHechas: 0,
    sumaDistancia: 0
  });
  actualizarPanel();
  dibujarHistorial();
}

function sumarEnHora() {
  const hora = new Date().getHours();
  estado.porHora[hora] = estado.porHora[hora] || { activos: 0, bien: 0, problemas: {} };
  const registro = estado.porHora[hora];
  registro.activos++;
  if (estado.problemas.length === 0) {
    registro.bien++;
  }
  for (const problema of estado.problemas) {
    registro.problemas[problema] = (registro.problemas[problema] || 0) + 1;
  }
}

function tic() {
  const midiendo = estado.camaraActiva && !estado.pausado && !estado.pausaAutomatica && estado.base && !estado.calibrando && !enPausaActiva() && !pausaActivaAbierta() && !acomodandose();
  if (!midiendo) {
    return;
  }

  let valor = "ausente";
  if (estado.presente) {
    estado.segundosActivos++;
    estado.segundosDesdePausa++;
    sumarSegundos(1);
    sumarEnHora();
    estado.sumaDistancia += estado.metricas.distanciaCm;
    if (estado.problemas.length === 0) {
      estado.segundosBien++;
      valor = "bien";
    } else {
      valor = "mal";
      for (const problema of estado.problemas) {
        estado.segundosPorProblema[problema] = (estado.segundosPorProblema[problema] || 0) + 1;
      }
    }
  }
  estado.historial.push(valor);
  if (estado.historial.length > MAX_HISTORIAL) {
    estado.historial.shift();
  }

  actualizarPanel();
  dibujarHistorial();

  if (estado.presente && estado.segundosActivos % 30 === 0) {
    guardarSesion(datosSesion());
  }

  if (estado.segundosDesdePausa >= ajustes().intervaloPausa) {
    abrirPausa();
  }
}

function formatearTiempo(segundos) {
  const m = String(Math.floor(segundos / 60)).padStart(2, "0");
  const s = String(segundos % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function porcentajeBien() {
  return estado.segundosActivos ? Math.round((estado.segundosBien / estado.segundosActivos) * 100) : 0;
}

function actualizarPanel() {
  el("btnTerminar").disabled = estado.segundosActivos < MINIMO_PARA_TERMINAR;
  el("puntaje").textContent = estado.segundosActivos ? `${porcentajeBien()}%` : "–";
  el("tiempo").textContent = formatearTiempo(estado.segundosActivos);
  el("alertas").textContent = estado.alertas;
  el("pausasHechas").textContent = estado.pausasHechas;
  el("distanciaPromedio").textContent = estado.segundosActivos
    ? `${Math.round(estado.sumaDistancia / estado.segundosActivos)} cm`
    : "–";
  el("proximaPausa").textContent = formatearTiempo(Math.max(ajustes().intervaloPausa - estado.segundosDesdePausa, 0));
  el("tiempoBien").textContent = formatearTiempo(estado.segundosBien);
  el("tiempoMal").textContent = formatearTiempo(estado.segundosActivos - estado.segundosBien);
  el("barraBien").style.width = `${porcentajeBien()}%`;

  const lista = el("problemas");
  lista.innerHTML = "";
  Object.keys(PROBLEMAS)
    .map(clave => [clave, estado.segundosPorProblema[clave] || 0, estado.alertasPorProblema[clave] || 0])
    .filter(([, segundos, alertas]) => segundos > 0 || alertas > 0)
    .sort((a, b) => b[1] - a[1])
    .forEach(([clave, segundos, alertas]) => {
      const porcentaje = estado.segundosActivos ? Math.round((segundos / estado.segundosActivos) * 100) : 0;
      const item = document.createElement("li");
      item.innerHTML = `<div class="problema-fila"><span></span><span></span></div><div class="problema-barra"><i></i></div>`;
      const [titulo, datos] = item.firstElementChild.children;
      titulo.textContent = PROBLEMAS[clave].titulo;
      datos.textContent = `${formatearTiempo(segundos)} · ${porcentaje}% · ${alertas} ${alertas === 1 ? "aviso" : "avisos"}`;
      item.querySelector(".problema-barra i").style.width = `${porcentaje}%`;
      lista.appendChild(item);
    });
}

function dibujarHistorial() {
  const ancho = historialCanvas.clientWidth;
  const alto = historialCanvas.clientHeight;
  if (historialCanvas.width !== ancho) {
    historialCanvas.width = ancho;
    historialCanvas.height = alto;
  }
  historialCtx.clearRect(0, 0, ancho, alto);
  const anchoBarra = ancho / MAX_HISTORIAL;
  const colores = { bien: COLORES.bien, mal: COLORES.mal, ausente: COLORES.ausente };
  estado.historial.forEach((valor, i) => {
    historialCtx.fillStyle = colores[valor];
    historialCtx.fillRect(i * anchoBarra, 0, Math.ceil(anchoBarra), alto);
  });
}

const pausaLienzo = el("pausaLienzo");
const pausaCtx = pausaLienzo.getContext("2d");
let pausaActual = { indice: 0, restante: 0, intervalo: null, avance: null, contador: null, completado: false, rutina: armarRutina("caminar") };

function pausaActivaAbierta() {
  return !el("modalPausa").classList.contains("oculto");
}

function abrirPausa() {
  el("modalPausa").classList.remove("oculto");
  estado.problemas = [];
  estado.inicioProblema = null;
  ocultarSilueta();
  salirDeAlerta();
  mostrarEstado("gris", "Pausa activa", "Estirate tranquilo, no se mide la postura.");
  pausaActual.rutina = armarRutina(ajustes().tipoPausa);
  pausaActual.indice = 0;
  mostrarEjercicio();
  if (ajustes().sonido) {
    sonar(TONOS_PAUSA);
  }
  notificar(ajustes().tipoPausa === "sentado" ? "Pausa activa: 3 minutos de movimiento sin levantarte" : "Pausa activa: levantate y caminá 3 minutos");
}

function detenerEjercicio() {
  clearInterval(pausaActual.intervalo);
  clearTimeout(pausaActual.avance);
}

function mostrarEjercicio() {
  detenerEjercicio();
  const rutina = pausaActual.rutina;
  const ejercicio = rutina[pausaActual.indice];
  const esCaminata = ejercicio.tipo === "caminata";
  el("pausaTitulo").textContent = TITULOS_PAUSA[ejercicio.tipo || "estiramiento"];
  el("pausaEjercicio").textContent = `${pausaActual.indice + 1}/${rutina.length} · ${ejercicio.nombre}`;
  el("btnSinCaminar").classList.toggle("oculto", !esCaminata);
  el("pausaDescripcion").textContent = ejercicio.descripcion;
  pausaActual.contador = crearContador(ejercicio, estado.base);
  pausaActual.completado = false;
  el("modalPausa").classList.toggle("con-camara", Boolean(pausaActual.contador));
  el("pausaControl").classList.remove("completo");
  if (pausaActual.contador) {
    mostrarRepeticiones(0, "Ubicate frente a la cámara");
  }
  pausaActual.restante = ejercicio.segundos;
  el("pausaReloj").textContent = formatearReloj(pausaActual.restante);
  el("btnSiguiente").textContent = esCaminata ? "Ya volví" : pausaActual.indice === rutina.length - 1 ? "Terminar" : "Siguiente";
  pausaActual.intervalo = setInterval(() => {
    pausaActual.restante--;
    el("pausaReloj").textContent = formatearReloj(pausaActual.restante);
    if (pausaActual.restante <= 0) {
      if (esCaminata && ajustes().sonido) {
        sonar(TONOS_PAUSA);
      }
      siguienteEjercicio();
    }
  }, 1000);
}

function mostrarRepeticiones(repeticiones, pista) {
  const { meta } = pausaActual.rutina[pausaActual.indice];
  el("pausaCuenta").textContent = `${repeticiones} de ${meta}`;
  el("pausaAvance").style.width = `${(repeticiones / meta) * 100}%`;
  if (el("pausaPista").textContent !== pista) {
    el("pausaPista").textContent = pista;
  }
}

function controlarEjercicio(puntos, metricas) {
  if (!pausaActual.contador) {
    return;
  }
  pausaLienzo.width = lienzo.width;
  pausaLienzo.height = lienzo.height;
  pausaCtx.drawImage(video, 0, 0, pausaLienzo.width, pausaLienzo.height);
  pausaCtx.drawImage(lienzo, 0, 0);
  if (pausaActual.completado) {
    return;
  }
  if (!metricas) {
    el("pausaPista").textContent = "No te veo bien: ubicate de frente, con los hombros a la vista";
    return;
  }
  const { meta } = pausaActual.rutina[pausaActual.indice];
  const { repeticiones, pista } = pausaActual.contador({ puntos, metricas, ancho: lienzo.width, alto: lienzo.height });
  if (repeticiones < meta) {
    mostrarRepeticiones(repeticiones, pista);
    return;
  }
  detenerEjercicio();
  pausaActual.completado = true;
  mostrarRepeticiones(meta, "✓ ¡Muy bien, completado!");
  el("pausaControl").classList.add("completo");
  if (ajustes().sonido) {
    sonar(TONOS_COMPLETADO);
  }
  pausaActual.avance = setTimeout(siguienteEjercicio, ESPERA_COMPLETADO);
}

function cambiarASinCaminar() {
  pausaActual.rutina = armarRutina("sentado");
  pausaActual.indice = 0;
  mostrarEjercicio();
}

function siguienteEjercicio() {
  if (pausaActual.indice < pausaActual.rutina.length - 1) {
    pausaActual.indice++;
    mostrarEjercicio();
  } else {
    estado.pausasHechas++;
    cerrarPausa();
  }
}

function cerrarPausa() {
  detenerEjercicio();
  pausaActual.contador = null;
  el("modalPausa").classList.add("oculto");
  estado.segundosDesdePausa = 0;
  estado.medirDesde = performance.now() + ESPERA_TRAS_PAUSA;
  estado.metricas = null;
  estado.lecturasHombros = [];
  estado.presente = false;
  actualizarPanel();
}

function datosSesion() {
  const problemas = {};
  for (const clave in estado.segundosPorProblema) {
    problemas[clave] = estado.segundosPorProblema[clave];
  }
  return {
    id: estado.idSesion,
    iniciada_en: estado.inicioSesion,
    segundos_activos: estado.segundosActivos,
    segundos_bien: estado.segundosBien,
    alertas: estado.alertas,
    pausas: estado.pausasHechas,
    distancia_promedio_cm: estado.segundosActivos ? Math.round(estado.sumaDistancia / estado.segundosActivos) : null,
    segundos_por_problema: problemas,
    por_hora: structuredClone(estado.porHora)
  };
}

function perfilParaCoach() {
  const perfil = leerPerfil();
  if (!perfil || perfil.omitido) {
    return null;
  }
  return {
    puedeCaminarEnLasPausas: perfil.puedeCaminar,
    puedeTrabajarParado: perfil.puedeParado,
    molestias: (perfil.molestias || []).filter(m => m !== "ninguna"),
    equipo: perfil.equipo,
    lugarDeTrabajo: perfil.lugar
  };
}

function resumenSesion() {
  const minutos = segundos => Math.round((segundos / 60) * 10) / 10;
  const problemas = {};
  for (const clave in PROBLEMAS) {
    problemas[PROBLEMAS[clave].titulo] = {
      minutos: minutos(estado.segundosPorProblema[clave] || 0),
      alertas: estado.alertasPorProblema[clave] || 0
    };
  }
  return {
    minutosActivos: minutos(estado.segundosActivos),
    porcentajePosturaCorrecta: porcentajeBien(),
    distanciaPromedioPantallaCm: estado.segundosActivos ? Math.round(estado.sumaDistancia / estado.segundosActivos) : null,
    alertasTotales: estado.alertas,
    pausasActivasCompletadas: estado.pausasHechas,
    problemas,
    minutosSentadoHoy: minutos(segundosSentadoHoy()),
    perfil: perfilParaCoach(),
    horaLocal: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })
  };
}

el("btnSinCaminar").addEventListener("click", cambiarASinCaminar);
el("distanciaMinima").addEventListener("change", () => {
  estado.ultimaDistanciaMostrada = 0;
});

el("btnCamara").addEventListener("click", activarCamara);
el("btnCamara").addEventListener("click", pedirPermisoNotificaciones);
el("btnCalibrar").addEventListener("click", calibrar);
el("btnPausar").addEventListener("click", alternarPausa);
el("btnTerminar").addEventListener("click", terminarSesion);
el("btnSiguiente").addEventListener("click", siguienteEjercicio);
el("btnSaltar").addEventListener("click", cerrarPausa);
el("btnFlotante").addEventListener("click", alternarFlotante);
window.addEventListener("resize", dibujarHistorial);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && estado.idSesion) {
    guardarSesion(datosSesion());
  }
});

function mostrarPestania(nombre) {
  document.body.dataset.pestania = nombre;
  document.querySelectorAll(".pestania").forEach(boton => {
    const activa = boton.dataset.pestania === nombre;
    boton.classList.toggle("activa", activa);
    boton.setAttribute("aria-selected", String(activa));
  });
  document.querySelectorAll(".vista").forEach(vista => {
    vista.classList.toggle("activa", vista.dataset.vista === nombre);
  });
  localStorage.setItem(PESTANIA_STORAGE, nombre);
  // El canvas del historial mide 0 px mientras está oculto: se redibuja al volver.
  requestAnimationFrame(dibujarHistorial);
  if (estado.camaraActiva && video.paused && !estado.flotante) {
    video.play().catch(() => {});
  }
}

document.querySelectorAll(".pestania").forEach(boton => {
  boton.addEventListener("click", () => mostrarPestania(boton.dataset.pestania));
});
document.addEventListener("click", evento => {
  const enlace = evento.target.closest("[data-ir]");
  if (enlace) {
    evento.preventDefault();
    mostrarPestania(enlace.dataset.ir);
  }
});
el("videoCaja").addEventListener("click", () => {
  if (document.body.dataset.pestania !== "camara") {
    mostrarPestania("camara");
  }
});
mostrarPestania(localStorage.getItem(PESTANIA_STORAGE) || "camara");

iniciarSentado({
  sonar: () => {
    if (ajustes().sonido) {
      sonar();
    }
  },
  activados: () => el("avisosSentado").checked,
  perfil: leerPerfil
});

iniciarChat({
  resumen: () => estado.segundosActivos || !estado.ultimaSesion ? resumenSesion() : estado.ultimaSesion.resumen,
  segundosActivos: () => estado.segundosActivos || estado.ultimaSesion?.segundos || 0,
  irA: mostrarPestania
});

if (!soportaFlotante()) {
  el("btnFlotante").title = "La ventana flotante está disponible en Chrome y Edge de escritorio";
  el("btnFlotante").classList.add("oculto");
}
