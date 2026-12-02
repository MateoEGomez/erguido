const STORAGE = "erguido_sentado_hoy";
const HORA = 3600;
const LIMITE_BARRA = 8 * HORA;
const GUARDAR_CADA = 5;

const AVISOS = [
  {
    horas: 4,
    nivel: "suave",
    titulo: "Llevás 4 horas sentado hoy",
    texto: perfil => perfil?.puedeCaminar === false
      ? "Vas bien, pero aprovechá la próxima pausa para moverte un poco más de lo habitual."
      : "Vas bien, pero aprovechá la próxima pausa para caminar un poco más de lo habitual."
  },
  {
    horas: 6,
    nivel: "medio",
    titulo: "Ya son 6 horas sentado hoy",
    texto: perfil => perfil?.puedeParado
      ? perfil.puedeCaminar === false
        ? "Si podés, trabajá un rato de pie."
        : "Si podés, trabajá un rato de pie o hacé una caminata de 10 minutos."
      : perfil?.puedeCaminar === false
        ? "Hacé unos minutos de movimiento sin levantarte: marcha sentado, tobillos y brazos."
        : "Si podés, hacé una caminata de 10 minutos."
  },
  {
    horas: 8,
    nivel: "fuerte",
    titulo: "Pasaste las 8 horas sentado hoy",
    texto: perfil => `Los estudios asocian estar más de 8 horas diarias sentado con más riesgos para la salud, sobre todo si hacés poca actividad. ${perfil?.puedeParado
      ? "Pasá a trabajar de pie un rato y tomate un descanso largo para moverte."
      : perfil?.puedeCaminar === false
        ? "Tomate un descanso largo con ejercicios sin levantarte."
        : "Tomate un descanso largo y salí a caminar."} Sumar actividad moderada a lo largo del día ayuda a compensarlo.`
  }
];

const el = id => document.getElementById(id);

let registro = leer();
let opciones = { sonar: () => {}, activados: () => true, perfil: () => null };
let sinGuardar = 0;

function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function leer() {
  try {
    const guardado = JSON.parse(localStorage.getItem(STORAGE));
    if (guardado && guardado.fecha === hoy()) {
      return guardado;
    }
  } catch {
    localStorage.removeItem(STORAGE);
  }
  return { fecha: hoy(), segundos: 0, avisados: [] };
}

function guardar() {
  localStorage.setItem(STORAGE, JSON.stringify(registro));
  sinGuardar = 0;
}

function formatear(segundos) {
  const horas = Math.floor(segundos / HORA);
  const minutos = Math.floor((segundos % HORA) / 60);
  return horas ? `${horas} h ${minutos} min` : `${minutos} min`;
}

function actualizarTarjeta() {
  el("sentadoHoy").textContent = formatear(registro.segundos);
  const porcentaje = Math.min(100, (registro.segundos / LIMITE_BARRA) * 100);
  const barra = el("barraSentado");
  barra.style.width = `${porcentaje}%`;
  barra.className = registro.segundos >= 8 * HORA ? "fuerte" : registro.segundos >= 6 * HORA ? "medio" : registro.segundos >= 4 * HORA ? "suave" : "";
}

function mostrarAviso(aviso) {
  const caja = el("avisoSentado");
  caja.className = `aviso-sentado ${aviso.nivel}`;
  el("avisoSentadoTitulo").textContent = aviso.titulo;
  const texto = typeof aviso.texto === "function" ? aviso.texto(opciones.perfil()) : aviso.texto;
  el("avisoSentadoTexto").textContent = texto;
  opciones.sonar();
  if (document.hidden && "Notification" in window && Notification.permission === "granted") {
    new Notification("Erguido", { body: `${aviso.titulo}. ${texto}` });
  }
}

function revisarAvisos() {
  if (!opciones.activados()) {
    return;
  }
  const pendiente = AVISOS.filter(aviso => registro.segundos >= aviso.horas * HORA && !registro.avisados.includes(aviso.horas)).pop();
  if (!pendiente) {
    return;
  }
  AVISOS.filter(aviso => aviso.horas <= pendiente.horas).forEach(aviso => {
    if (!registro.avisados.includes(aviso.horas)) {
      registro.avisados.push(aviso.horas);
    }
  });
  guardar();
  mostrarAviso(pendiente);
}

export function iniciarSentado(nuevasOpciones) {
  opciones = { ...opciones, ...nuevasOpciones };
  actualizarTarjeta();
}

export function sumarSegundos(cantidad = 1) {
  if (registro.fecha !== hoy()) {
    registro = { fecha: hoy(), segundos: 0, avisados: [] };
  }
  registro.segundos += cantidad;
  sinGuardar += cantidad;
  if (sinGuardar >= GUARDAR_CADA) {
    guardar();
  }
  actualizarTarjeta();
  revisarAvisos();
}

export function segundosSentadoHoy() {
  return registro.segundos;
}

el("btnAvisoSentado").addEventListener("click", () => {
  el("avisoSentado").classList.add("oculto");
});

window.addEventListener("pagehide", guardar);
