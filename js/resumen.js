import { guardarSesion, leerSesiones, usuarioActual } from "./datos.js";
import { PROBLEMAS } from "./postura.js";
import { DIAS_RACHA, metaDiaria, calcularObjetivo, describirHoy, textoRacha } from "./objetivo.js";

const DIAS_PROMEDIO = 30;
const DIA_MS = 86400000;
const CONSEJOS = {
  encorvado: "Subí la pantalla hasta que el borde de arriba quede a la altura de tus ojos y apoyá la espalda en el respaldo.",
  cerca: "Alejá la pantalla a un brazo de distancia y, si no llegás a leer, agrandá la letra en vez de acercarte.",
  hombros: "Apoyá los dos antebrazos a la misma altura y evitá cargar el peso siempre del mismo lado.",
  cabeza: "Poné la pantalla centrada frente a vos y evitá sostener el teléfono con el hombro."
};
const CONSEJO_SIN_PROBLEMAS = "Mantené tu puesto así como está y no te saltees las pausas activas.";

const el = id => document.getElementById(id);

function porcentaje(parte, total) {
  return total ? Math.round((parte / total) * 100) : 0;
}

function nivel(valor) {
  if (valor >= 75) {
    return "bien";
  }
  return valor >= 50 ? "mejorable" : "mal";
}

function formatearDuracion(segundos) {
  if (segundos < 60) {
    return `${segundos} s`;
  }
  const minutos = Math.round(segundos / 60);
  return minutos >= 60 ? `${Math.floor(minutos / 60)} h ${minutos % 60} min` : `${minutos} min`;
}

function mostrarComparacion(texto, clase = "") {
  el("resumenComparacion").className = `resumen-comparacion ${clase}`.trim();
  el("resumenComparacion").textContent = texto;
}

function mostrarObjetivo(sesiones) {
  const objetivo = calcularObjetivo(sesiones, metaDiaria());
  const racha = objetivo.racha ? ` Racha: ${textoRacha(objetivo.racha)}.` : "";
  el("resumenObjetivo").textContent = describirHoy(objetivo) + racha;
  el("resumenObjetivoBloque").classList.remove("oculto");
}

async function comparar(datos, puntaje) {
  if (!usuarioActual()) {
    mostrarComparacion("Esta sesión no se guardó. Iniciá sesión en Progreso para guardar las próximas y compararlas con tu promedio.");
    return;
  }
  mostrarComparacion("Guardando y comparando con tu promedio...");
  if (!await guardarSesion(datos, { esperar: true })) {
    mostrarComparacion("No se pudo guardar esta sesión en tu cuenta. Revisá tu conexión.", "baja");
    return;
  }
  try {
    const sesiones = await leerSesiones(new Date(Date.now() - DIAS_RACHA * DIA_MS).toISOString());
    mostrarObjetivo(sesiones);
    const inicio = Date.now() - DIAS_PROMEDIO * DIA_MS;
    const anteriores = sesiones.filter(sesion => sesion.id !== datos.id && new Date(sesion.iniciada_en).getTime() >= inicio);
    const activos = anteriores.reduce((suma, sesion) => suma + sesion.segundos_activos, 0);
    if (!activos) {
      mostrarComparacion("Es tu primera sesión guardada: la próxima ya vas a poder compararla.");
      return;
    }
    const promedio = porcentaje(anteriores.reduce((suma, sesion) => suma + sesion.segundos_bien, 0), activos);
    const diferencia = puntaje - promedio;
    const puntos = `${Math.abs(diferencia)} ${Math.abs(diferencia) === 1 ? "punto" : "puntos"}`;
    if (diferencia === 0) {
      mostrarComparacion(`Igual que tu promedio del último mes (${promedio}%).`);
    } else if (diferencia > 0) {
      mostrarComparacion(`${puntos} mejor que tu promedio del último mes (${promedio}%).`, "sube");
    } else {
      mostrarComparacion(`${puntos} por debajo de tu promedio del último mes (${promedio}%).`, "baja");
    }
  } catch (error) {
    console.warn("No se pudo comparar la sesión", error);
    mostrarComparacion("La sesión se guardó, pero no se pudo cargar tu promedio.");
  }
}

export function mostrarResumen(datos) {
  const puntaje = porcentaje(datos.segundos_bien, datos.segundos_activos);
  const anillo = el("resumenPuntaje");
  anillo.className = `resumen-anillo ${nivel(puntaje)}`;
  anillo.style.setProperty("--avance", `${puntaje}%`);
  anillo.textContent = `${puntaje}%`;

  el("resumenTiempo").textContent = formatearDuracion(datos.segundos_activos);
  el("resumenAlertas").textContent = datos.alertas;
  el("resumenPausas").textContent = datos.pausas;

  const principal = Object.entries(datos.segundos_por_problema)
    .filter(([clave, segundos]) => PROBLEMAS[clave] && segundos > 0)
    .sort((a, b) => b[1] - a[1])[0];
  el("resumenProblema").textContent = principal
    ? `${PROBLEMAS[principal[0]].titulo}: ${formatearDuracion(principal[1])} (${porcentaje(principal[1], datos.segundos_activos)}% de la sesión)`
    : "No hubo nada para corregir. ¡Excelente!";
  el("resumenConsejo").textContent = principal ? CONSEJOS[principal[0]] : CONSEJO_SIN_PROBLEMAS;

  el("resumenObjetivoBloque").classList.add("oculto");
  el("modalResumen").classList.remove("oculto");
  el("btnResumenCerrar").focus();
  return comparar(datos, puntaje);
}

function cerrar() {
  el("modalResumen").classList.add("oculto");
}

el("btnResumenCerrar").addEventListener("click", cerrar);
el("btnResumenCoach").addEventListener("click", () => {
  cerrar();
  document.querySelector('.pestania[data-pestania="coach"]').click();
  document.querySelector('#sugerencias [data-accion="sesion"]').click();
});
