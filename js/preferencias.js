import { alCambiarUsuario, leerPreferencias, guardarPreferencias } from "./datos.js";

const STORAGE = "erguido_preferencias";
const STORAGE_VIEJOS = { distanciaMinima: "erguido_distancia_minima", tipoPausa: "erguido_tipo_pausa" };
const CAMPOS = ["sensibilidad", "demora", "intervaloPausa", "tipoPausa", "distanciaMinima", "objetivo", "sonido", "notificaciones", "avisosSentado", "proveedorIA"];
const AVISAR_CAMBIO = ["distanciaMinima", "objetivo", "proveedorIA"];
const DEMORA_GUARDADO = 800;

const el = id => document.getElementById(id);

let aplicando = false;
let perfil = null;
let avisarListas;
export const preferenciasListas = new Promise(resolver => {
  avisarListas = resolver;
});
let usuarioActual = null;
let temporizador = null;
let cargaRemota = null;

function leerFormulario() {
  const datos = {};
  for (const id of CAMPOS) {
    const campo = el(id);
    datos[id] = campo.type === "checkbox" ? campo.checked : campo.value;
  }
  if (perfil) {
    datos.perfil = perfil;
  }
  return datos;
}

function aplicar(datos) {
  if (datos.perfil) {
    perfil = datos.perfil;
  }
  aplicando = true;
  for (const id of CAMPOS) {
    if (!(id in datos)) {
      continue;
    }
    const campo = el(id);
    if (campo.type === "checkbox") {
      campo.checked = Boolean(datos[id]);
    } else if ([...campo.options].some(opcion => opcion.value === String(datos[id]))) {
      campo.value = String(datos[id]);
    } else {
      continue;
    }
    if (AVISAR_CAMBIO.includes(id)) {
      campo.dispatchEvent(new Event("change"));
    }
  }
  aplicando = false;
}

function leerLocal() {
  try {
    const guardado = JSON.parse(localStorage.getItem(STORAGE));
    if (guardado) {
      return guardado;
    }
  } catch {
    localStorage.removeItem(STORAGE);
  }
  const migrado = {};
  for (const [campo, clave] of Object.entries(STORAGE_VIEJOS)) {
    const valor = localStorage.getItem(clave);
    if (valor !== null) {
      migrado[campo] = valor;
      localStorage.removeItem(clave);
    }
  }
  return Object.keys(migrado).length ? migrado : null;
}

function guardarLocal(datos) {
  localStorage.setItem(STORAGE, JSON.stringify(datos));
}

function programarGuardadoRemoto(datos) {
  if (!usuarioActual) {
    return;
  }
  clearTimeout(temporizador);
  temporizador = setTimeout(() => guardarPreferencias(datos), DEMORA_GUARDADO);
}

function guardarTodo() {
  const datos = leerFormulario();
  guardarLocal(datos);
  programarGuardadoRemoto(datos);
}

function alCambiarCampo() {
  if (!aplicando) {
    guardarTodo();
  }
}

export function leerPerfil() {
  return perfil;
}

export function guardarPerfil(nuevoPerfil) {
  perfil = nuevoPerfil;
  guardarTodo();
}

const local = leerLocal();
if (local) {
  aplicar(local);
  guardarLocal(leerFormulario());
}

for (const id of CAMPOS) {
  el(id).addEventListener("change", alCambiarCampo);
}

async function cargarRemotas() {
  const remotas = await leerPreferencias();
  if (remotas) {
    aplicar(remotas);
    guardarLocal(leerFormulario());
  } else {
    await guardarPreferencias(leerFormulario());
  }
}

alCambiarUsuario(async usuario => {
  const id = usuario?.id || null;
  if (id !== usuarioActual) {
    usuarioActual = id;
    cargaRemota = usuario ? cargarRemotas() : null;
  }
  await cargaRemota;
  avisarListas();
});
