import { preferenciasListas } from "./preferencias.js";

const ESTADOS = {
  granted: "Activadas. Aparecen cuando estás en otra ventana o pestaña.",
  default: "Falta tu permiso en este navegador. Tocá \"Probar\" y elegí Permitir.",
  denied: "Están bloqueadas para esta página. Tocá el ícono a la izquierda de la dirección web, permití las notificaciones y recargá.",
  noDisponible: "Este navegador no permite notificaciones del sistema."
};

const el = id => document.getElementById(id);

function permiso() {
  return "Notification" in window ? Notification.permission : "noDisponible";
}

function escribirEstado(texto, error) {
  el("estadoNotificaciones").textContent = texto;
  el("estadoNotificaciones").classList.toggle("error", error);
}

function actualizarEstado() {
  el("notificacionesDetalle").classList.toggle("oculto", !el("notificaciones").checked);
  el("btnProbarNotificacion").disabled = ["denied", "noDisponible"].includes(permiso());
  escribirEstado(ESTADOS[permiso()], permiso() !== "granted");
}

function mostrar(texto) {
  try {
    const notificacion = new Notification("Erguido", { body: texto });
    notificacion.onclick = () => {
      window.focus();
      notificacion.close();
    };
    return notificacion;
  } catch (error) {
    console.warn("No se pudo mostrar la notificación", error);
    return null;
  }
}

export async function pedirPermisoNotificaciones() {
  if (el("notificaciones").checked && permiso() === "default") {
    await Notification.requestPermission();
  }
  actualizarEstado();
}

export function notificar(texto) {
  if (!el("notificaciones").checked || permiso() !== "granted" || document.hasFocus()) {
    return false;
  }
  mostrar(texto);
  return true;
}

async function probar() {
  await pedirPermisoNotificaciones();
  if (permiso() !== "granted") {
    return;
  }
  const notificacion = mostrar("Así te vamos a avisar cuando tengas que corregir la postura.");
  if (!notificacion) {
    escribirEstado(ESTADOS.noDisponible, true);
    return;
  }
  notificacion.onerror = () => escribirEstado("El sistema no pudo mostrar la notificación.", true);
  escribirEstado("Enviada. Si no la viste, revisá en Windows que \"No molestar\" esté apagado y que tu navegador esté permitido en Configuración > Sistema > Notificaciones.", false);
}

el("notificaciones").addEventListener("change", pedirPermisoNotificaciones);
el("btnProbarNotificacion").addEventListener("click", probar);
actualizarEstado();
preferenciasListas.then(actualizarEstado);
