import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const SDK = "https://esm.sh/@supabase/supabase-js@2";
const DIAS_GRAFICO = 14;

const el = id => document.getElementById(id);

let supabase = null;
let usuario = null;
let guardando = false;
let ultimosDias = null;

export function configurado() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function mostrarVista(vista) {
  for (const id of ["progresoSinConfigurar", "progresoLogin", "progresoDatos"]) {
    el(id).classList.toggle("oculto", id !== vista);
  }
}

function mensajeLogin(texto, tipo = "") {
  const destino = el("progresoMensaje");
  destino.className = `estado-ia ${tipo}`.trim();
  destino.textContent = texto;
  destino.classList.toggle("oculto", !texto);
}

async function enviarLink() {
  const email = el("progresoEmail").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    mensajeLogin("Escribí un email válido.", "error");
    return;
  }
  el("btnEnviarLink").disabled = true;
  mensajeLogin("Enviando el link...");
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin + window.location.pathname }
  });
  el("btnEnviarLink").disabled = false;
  if (error) {
    mensajeLogin(`No se pudo enviar el link: ${error.message}`, "error");
    return;
  }
  mensajeLogin(`Listo. Revisá ${email} y tocá el link para entrar.`, "ok");
}

async function cerrarSesion() {
  await supabase.auth.signOut();
}

export async function guardarSesion(datos) {
  if (!supabase || !usuario || guardando || datos.segundos_activos < 30) {
    return;
  }
  guardando = true;
  const { error } = await supabase.from("sesiones").upsert({
    ...datos,
    user_id: usuario.id,
    actualizada_en: new Date().toISOString()
  });
  guardando = false;
  if (error) {
    console.warn("No se pudo guardar la sesión", error);
    return;
  }
  el("progresoGuardado").textContent = `Sesión guardada a las ${new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}`;
}

export async function guardarEscritorio(puntaje, resumen) {
  if (!supabase || !usuario) {
    return;
  }
  const { error } = await supabase.from("analisis_escritorio").insert({ user_id: usuario.id, puntaje, resumen });
  if (error) {
    console.warn("No se pudo guardar el análisis", error);
    return;
  }
  cargarProgreso();
}

function claveDia(fecha) {
  const d = new Date(fecha);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function porcentaje(bien, activos) {
  return activos ? Math.round((bien / activos) * 100) : null;
}

function agruparPorDia(sesiones) {
  const dias = [];
  const hoy = new Date();
  for (let i = DIAS_GRAFICO - 1; i >= 0; i--) {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i);
    dias.push({ clave: claveDia(fecha), fecha, activos: 0, bien: 0 });
  }
  const indice = Object.fromEntries(dias.map(d => [d.clave, d]));
  for (const sesion of sesiones) {
    const dia = indice[claveDia(sesion.iniciada_en)];
    if (dia) {
      dia.activos += sesion.segundos_activos;
      dia.bien += sesion.segundos_bien;
    }
  }
  return dias;
}

function dibujarGrafico(dias) {
  const lienzo = el("graficoProgreso");
  const ancho = lienzo.clientWidth;
  const alto = lienzo.clientHeight;
  lienzo.width = ancho * devicePixelRatio;
  lienzo.height = alto * devicePixelRatio;
  const ctx = lienzo.getContext("2d");
  ctx.scale(devicePixelRatio, devicePixelRatio);
  ctx.clearRect(0, 0, ancho, alto);

  const margenAbajo = 18;
  const altoUtil = alto - margenAbajo - 4;
  const paso = ancho / dias.length;
  const anchoBarra = Math.max(4, paso * 0.6);

  ctx.strokeStyle = "#dde5e0";
  ctx.setLineDash([3, 4]);
  for (const nivel of [50, 100]) {
    const y = 4 + altoUtil * (1 - nivel / 100);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(ancho, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.font = "11px Segoe UI, system-ui, sans-serif";
  ctx.textAlign = "center";
  dias.forEach((dia, i) => {
    const x = i * paso + paso / 2;
    const valor = porcentaje(dia.bien, dia.activos);
    if (valor !== null) {
      const altoBarra = Math.max(2, altoUtil * valor / 100);
      ctx.fillStyle = valor >= 75 ? "#2f9e6a" : valor >= 50 ? "#d99a1e" : "#d6453d";
      ctx.fillRect(x - anchoBarra / 2, 4 + altoUtil - altoBarra, anchoBarra, altoBarra);
    }
    if (i % 2 === (dias.length - 1) % 2) {
      ctx.fillStyle = "#5f6f67";
      ctx.fillText(String(dia.fecha.getDate()), x, alto - 4);
    }
  });
}

function formatearMinutos(segundos) {
  const minutos = Math.round(segundos / 60);
  return minutos >= 60 ? `${Math.floor(minutos / 60)} h ${minutos % 60} min` : `${minutos} min`;
}

function promedio(sesiones) {
  const activos = sesiones.reduce((s, x) => s + x.segundos_activos, 0);
  const bien = sesiones.reduce((s, x) => s + x.segundos_bien, 0);
  return porcentaje(bien, activos);
}

export async function cargarProgreso() {
  if (!supabase || !usuario) {
    return;
  }
  const desde = new Date(Date.now() - DIAS_GRAFICO * 86400000).toISOString();
  const [sesiones, analisis] = await Promise.all([
    supabase.from("sesiones").select("iniciada_en, segundos_activos, segundos_bien, alertas").gte("iniciada_en", desde).order("iniciada_en"),
    supabase.from("analisis_escritorio").select("creado_en, puntaje").order("creado_en", { ascending: false }).limit(1)
  ]);
  if (sesiones.error) {
    el("progresoResumen").textContent = `No se pudo cargar tu progreso: ${sesiones.error.message}`;
    return;
  }

  const lista = sesiones.data || [];
  const haceUnaSemana = Date.now() - 7 * 86400000;
  const estaSemana = lista.filter(s => new Date(s.iniciada_en).getTime() >= haceUnaSemana);
  const anterior = lista.filter(s => new Date(s.iniciada_en).getTime() < haceUnaSemana);
  const actual = promedio(estaSemana);
  const previo = promedio(anterior);

  el("progresoSesiones").textContent = estaSemana.length;
  el("progresoTiempo").textContent = formatearMinutos(estaSemana.reduce((s, x) => s + x.segundos_activos, 0));
  el("progresoPromedio").textContent = actual === null ? "–" : `${actual}%`;

  let resumen = "Todavía no hay sesiones esta semana. Calibrá y usá la app unos minutos para empezar tu historial.";
  if (actual !== null && previo !== null) {
    const diferencia = actual - previo;
    resumen = diferencia > 0
      ? `Tu postura mejoró ${diferencia} puntos respecto de la semana anterior (${previo}% → ${actual}%).`
      : diferencia < 0
        ? `Tu postura bajó ${-diferencia} puntos respecto de la semana anterior (${previo}% → ${actual}%). ¡Vos podés recuperarla!`
        : `Mantuviste tu postura igual que la semana anterior (${actual}%).`;
  } else if (actual !== null) {
    resumen = `Esta semana mantuviste buena postura el ${actual}% del tiempo. La semana que viene vas a poder comparar.`;
  }
  const ultimo = analisis.data?.[0];
  if (ultimo) {
    resumen += ` Último análisis de escritorio: ${ultimo.puntaje}/100.`;
  }
  el("progresoResumen").textContent = resumen;
  ultimosDias = agruparPorDia(lista);
  dibujarGrafico(ultimosDias);
}

async function alCambiarSesion(sesion) {
  usuario = sesion?.user || null;
  if (!usuario) {
    mostrarVista("progresoLogin");
    return;
  }
  el("progresoUsuario").textContent = usuario.email;
  mostrarVista("progresoDatos");
  if (window.location.hash.includes("access_token") || new URLSearchParams(window.location.search).has("code")) {
    history.replaceState(null, "", window.location.pathname);
  }
  await cargarProgreso();
}

async function iniciar() {
  if (!configurado()) {
    mostrarVista("progresoSinConfigurar");
    return;
  }
  try {
    const { createClient } = await import(SDK);
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (error) {
    console.error(error);
    mostrarVista("progresoSinConfigurar");
    el("progresoSinConfigurar").textContent = "No se pudo conectar con la base de datos. Revisá tu conexión.";
    return;
  }
  supabase.auth.onAuthStateChange((_evento, sesion) => {
    setTimeout(() => alCambiarSesion(sesion), 0);
  });
  const { data } = await supabase.auth.getSession();
  await alCambiarSesion(data.session);
}

el("btnEnviarLink").addEventListener("click", enviarLink);
el("progresoEmail").addEventListener("keydown", evento => {
  if (evento.key === "Enter") {
    enviarLink();
  }
});
el("btnCerrarSesion").addEventListener("click", cerrarSesion);
window.addEventListener("resize", () => {
  if (ultimosDias) {
    dibujarGrafico(ultimosDias);
  }
});

iniciar();
