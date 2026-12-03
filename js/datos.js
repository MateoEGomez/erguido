import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const SDK = "https://esm.sh/@supabase/supabase-js@2";

let cliente = null;
let usuario = null;
let guardando = null;
const oyentes = new Set();

export function configurado() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

const listo = (async () => {
  if (!configurado()) {
    return null;
  }
  try {
    const { createClient } = await import(SDK);
    cliente = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (error) {
    console.error("No se pudo cargar Supabase", error);
    return null;
  }
  cliente.auth.onAuthStateChange((_evento, sesion) => {
    setTimeout(() => avisar(sesion?.user || null), 0);
  });
  const { data } = await cliente.auth.getSession();
  avisar(data.session?.user || null);
  return cliente;
})();

function avisar(nuevoUsuario) {
  usuario = nuevoUsuario;
  if (usuario && (window.location.hash.includes("access_token") || new URLSearchParams(window.location.search).has("code"))) {
    history.replaceState(null, "", window.location.pathname);
  }
  oyentes.forEach(oyente => oyente(usuario));
}

export async function alCambiarUsuario(oyente) {
  oyentes.add(oyente);
  const conectado = await listo;
  oyente(conectado ? usuario : null, { disponible: Boolean(conectado) });
}

export function usuarioActual() {
  return usuario;
}

export async function enviarLink(email) {
  const api = await listo;
  if (!api) {
    throw new Error("La base de datos no está disponible.");
  }
  const { error } = await api.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin + window.location.pathname }
  });
  if (error) {
    throw new Error(`No se pudo enviar el link: ${error.message}`);
  }
}

export async function cerrarSesion() {
  const api = await listo;
  await api?.auth.signOut();
}

export async function guardarSesion(datos, { esperar = false } = {}) {
  const api = await listo;
  if (esperar) {
    await guardando;
  }
  if (!api || !usuario || guardando || datos.segundos_activos < 30) {
    return false;
  }
  guardando = api.from("sesiones").upsert({
    ...datos,
    user_id: usuario.id,
    actualizada_en: new Date().toISOString()
  }).then(respuesta => respuesta, error => ({ error }));
  const { error } = await guardando;
  guardando = null;
  if (error) {
    console.warn("No se pudo guardar la sesión", error);
    return false;
  }
  return true;
}

export async function guardarEscritorio(puntaje, resumen, elementos) {
  const api = await listo;
  if (!api || !usuario) {
    return false;
  }
  const { error } = await api.from("analisis_escritorio").insert({ user_id: usuario.id, puntaje, resumen, elementos });
  if (error) {
    console.warn("No se pudo guardar el análisis", error);
    return false;
  }
  return true;
}

export async function leerSesiones(desde) {
  const api = await listo;
  const { data, error } = await api
    .from("sesiones")
    .select("id, iniciada_en, segundos_activos, segundos_bien, alertas, pausas, distancia_promedio_cm, segundos_por_problema, por_hora")
    .gte("iniciada_en", desde)
    .order("iniciada_en", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return data || [];
}

export async function leerAnalisis(cantidad) {
  const api = await listo;
  const { data, error } = await api
    .from("analisis_escritorio")
    .select("creado_en, puntaje, resumen, elementos")
    .order("creado_en", { ascending: false })
    .limit(cantidad);
  if (error) {
    throw new Error(error.message);
  }
  return data || [];
}

export async function leerPreferencias() {
  const api = await listo;
  if (!api || !usuario) {
    return null;
  }
  const { data, error } = await api.from("preferencias").select("datos").eq("user_id", usuario.id).maybeSingle();
  if (error) {
    console.warn("No se pudieron leer las preferencias", error);
    return null;
  }
  return data?.datos || null;
}

export async function guardarPreferencias(datos) {
  const api = await listo;
  if (!api || !usuario) {
    return false;
  }
  const { error } = await api.from("preferencias").upsert({
    user_id: usuario.id,
    datos,
    actualizada_en: new Date().toISOString()
  });
  if (error) {
    console.warn("No se pudieron guardar las preferencias", error);
    return false;
  }
  return true;
}
