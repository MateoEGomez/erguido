import { alCambiarUsuario, enviarLink, cerrarSesion, leerSesiones, leerAnalisis } from "./datos.js";
import { PROBLEMAS } from "./postura.js";
import { DIAS_RACHA, claveDia, metaDiaria, calcularObjetivo, describirHoy, textoRacha } from "./objetivo.js";
import { DIAS_PATRON, analizarHorarios } from "./horarios.js";
import { compararEscritorio } from "./comparacion.js";

const DIAS_GRAFICO = 14;
const DIA_MS = 86400000;

const el = id => document.getElementById(id);
let ultimosDias = null;
let ultimasSesiones = null;

function mostrarVista(vista) {
  for (const id of ["vistaCargando", "vistaSinConfigurar", "vistaLogin", "vistaDatos"]) {
    el(id).classList.toggle("oculto", id !== vista);
  }
}

function mensajeLogin(texto, tipo = "") {
  const destino = el("progresoMensaje");
  destino.className = `estado-ia ${tipo}`.trim();
  destino.textContent = texto;
}

async function pedirLink() {
  const email = el("progresoEmail").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    mensajeLogin("Escribí un email válido.", "error");
    return;
  }
  el("btnEnviarLink").disabled = true;
  mensajeLogin("Enviando el link...");
  try {
    await enviarLink(email);
    mensajeLogin(`Listo. Revisá ${email} y tocá el link para entrar.`, "ok");
  } catch (error) {
    mensajeLogin(error.message, "error");
  } finally {
    el("btnEnviarLink").disabled = false;
  }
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

function porcentaje(bien, activos) {
  return activos ? Math.round((bien / activos) * 100) : null;
}

function promedio(sesiones) {
  return porcentaje(
    sesiones.reduce((s, x) => s + x.segundos_bien, 0),
    sesiones.reduce((s, x) => s + x.segundos_activos, 0)
  );
}

function nivel(valor) {
  if (valor >= 75) {
    return "bien";
  }
  return valor >= 50 ? "mejorable" : "mal";
}

function formatearMinutos(segundos) {
  const minutos = Math.round(segundos / 60);
  return minutos >= 60 ? `${Math.floor(minutos / 60)} h ${minutos % 60} min` : `${minutos} min`;
}

function formatearFecha(fecha) {
  return new Date(fecha).toLocaleString("es-AR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function agruparPorDia(sesiones) {
  const hoy = new Date();
  const dias = [];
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
  if (!ancho) {
    return;
  }
  lienzo.width = ancho * devicePixelRatio;
  lienzo.height = alto * devicePixelRatio;
  const ctx = lienzo.getContext("2d");
  ctx.scale(devicePixelRatio, devicePixelRatio);

  const izquierda = 34;
  const abajo = 20;
  const arriba = 8;
  const altoUtil = alto - abajo - arriba;
  const paso = (ancho - izquierda) / dias.length;
  const anchoBarra = Math.min(36, Math.max(6, paso * 0.6));

  ctx.font = "11px Segoe UI, system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const marca of [0, 50, 100]) {
    const y = arriba + altoUtil * (1 - marca / 100);
    ctx.strokeStyle = "#2a2540";
    ctx.setLineDash(marca === 0 ? [] : [3, 4]);
    ctx.beginPath();
    ctx.moveTo(izquierda, y);
    ctx.lineTo(ancho, y);
    ctx.stroke();
    ctx.fillStyle = "#9a93b0";
    ctx.fillText(`${marca}%`, izquierda - 6, y);
  }
  ctx.setLineDash([]);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const colores = { bien: "#34d399", mejorable: "#fbbf24", mal: "#f87171" };
  dias.forEach((dia, i) => {
    const x = izquierda + i * paso + paso / 2;
    const valor = porcentaje(dia.bien, dia.activos);
    if (valor !== null) {
      const altoBarra = Math.max(2, altoUtil * valor / 100);
      ctx.fillStyle = colores[nivel(valor)];
      ctx.fillRect(x - anchoBarra / 2, arriba + altoUtil - altoBarra, anchoBarra, altoBarra);
    }
    if (paso >= 26 || i % 2 === (dias.length - 1) % 2) {
      ctx.fillStyle = "#9a93b0";
      ctx.fillText(String(dia.fecha.getDate()), x, alto - 4);
    }
  });

  const yMeta = arriba + altoUtil * (1 - metaDiaria() / 100);
  ctx.strokeStyle = "#c4b5fd";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(izquierda, yMeta);
  ctx.lineTo(ancho, yMeta);
  ctx.stroke();
}

function mostrarObjetivo(sesiones) {
  const objetivo = calcularObjetivo(sesiones, metaDiaria());
  const { hoy, meta, racha, semana } = objetivo;
  el("objetivoHoy").textContent = hoy.valor === null ? "–" : `${hoy.valor}%`;
  el("objetivoMeta").textContent = `Meta: ${meta}%`;
  el("objetivoBarra").style.width = `${hoy.valor || 0}%`;
  el("objetivoBarra").className = hoy.cumplido ? "cumplido" : "";
  el("objetivoMarca").style.left = `${meta}%`;
  el("objetivoTexto").textContent = describirHoy(objetivo);
  el("objetivoRacha").textContent = textoRacha(racha);

  const lista = el("objetivoSemana");
  lista.innerHTML = "";
  semana.forEach((dia, i) => {
    const esHoy = i === semana.length - 1;
    const estado = dia.cumplido ? "cumplido" : dia.cuenta && !esHoy ? "no-cumplido" : "";
    const detalle = dia.cumplido ? "objetivo cumplido" : dia.cuenta ? "por debajo del objetivo" : "sin uso suficiente";
    const item = crear("li", `${estado} ${esHoy ? "hoy" : ""}`.trim());
    const nombre = dia.fecha.toLocaleDateString("es-AR", { weekday: "long" });
    item.title = `${nombre}: ${dia.valor === null ? "sin sesiones" : `${dia.valor}%, ${detalle}`}`;
    const circulo = crear("i", "", dia.cumplido ? "✓" : estado ? "✕" : "");
    circulo.setAttribute("role", "img");
    circulo.setAttribute("aria-label", item.title);
    item.appendChild(circulo);
    item.appendChild(crear("small", "", esHoy ? "Hoy" : dia.fecha.toLocaleDateString("es-AR", { weekday: "short" })));
    lista.appendChild(item);
  });
}

function mostrarHorarios(sesiones) {
  const { horas, tipo, texto } = analizarHorarios(sesiones);
  el("horariosTexto").className = `horarios-texto ${tipo}`.trim();
  el("horariosTexto").textContent = texto;

  const grafico = el("horariosGrafico");
  grafico.innerHTML = "";
  grafico.classList.toggle("oculto", !horas.length);
  el("horariosAyuda").classList.toggle("oculto", !horas.length);
  for (const { hora, activos, valor, suficiente } of horas) {
    const columna = crear("li", suficiente ? nivel(valor) : "poco");
    columna.title = valor === null
      ? `${hora} h: sin uso`
      : `${hora} h: ${valor}% de postura correcta en ${formatearMinutos(activos)}${suficiente ? "" : " (pocos datos)"}`;
    columna.setAttribute("aria-label", columna.title);
    const espacio = crear("div", "horario-espacio");
    const barra = crear("i");
    barra.style.height = `${valor || 0}%`;
    espacio.appendChild(barra);
    columna.appendChild(espacio);
    columna.appendChild(crear("small", "", hora));
    grafico.appendChild(columna);
  }
}

function mostrarProblemas(sesiones) {
  const lista = el("listaProblemas");
  lista.innerHTML = "";
  const totales = {};
  let activos = 0;
  for (const sesion of sesiones) {
    activos += sesion.segundos_activos;
    for (const [clave, segundos] of Object.entries(sesion.segundos_por_problema || {})) {
      totales[clave] = (totales[clave] || 0) + segundos;
    }
  }
  const ordenados = Object.entries(totales).filter(([clave]) => PROBLEMAS[clave]).sort((a, b) => b[1] - a[1]);
  if (!ordenados.length) {
    lista.appendChild(crear("li", "vacio", "Sin problemas registrados en estos días. ¡Muy bien!"));
    return;
  }
  for (const [clave, segundos] of ordenados) {
    const parte = activos ? Math.round((segundos / activos) * 100) : 0;
    const item = crear("li");
    const titulo = crear("div", "problema-titulo");
    titulo.appendChild(crear("span", "", PROBLEMAS[clave].titulo));
    titulo.appendChild(crear("span", "problema-valor", `${formatearMinutos(segundos)} · ${parte}% del tiempo`));
    const barra = crear("div", "barra-problema");
    const relleno = crear("div", "barra-relleno");
    relleno.style.width = `${Math.min(100, parte)}%`;
    barra.appendChild(relleno);
    item.appendChild(titulo);
    item.appendChild(barra);
    lista.appendChild(item);
  }
}

function encabezarAnalisis(destino, titulo, analisis) {
  const fecha = new Date(analisis.creado_en).toLocaleDateString("es-AR", { day: "numeric", month: "short" });
  destino.textContent = titulo;
  destino.appendChild(crear("small", "", `${fecha} · ${analisis.puntaje}/100`));
}

function mostrarComparacion(analisis) {
  el("comparacionEscritorio").classList.toggle("oculto", !analisis.length);
  const { antes, ahora, filas, texto } = compararEscritorio(analisis);
  el("comparacionTexto").textContent = texto;
  el("comparacionTabla").classList.toggle("oculto", !filas.length);
  const cuerpo = el("comparacionFilas");
  cuerpo.innerHTML = "";
  if (!filas.length) {
    return;
  }
  encabezarAnalisis(el("comparacionAntes"), "Antes", antes);
  encabezarAnalisis(el("comparacionAhora"), "Ahora", ahora);
  for (const fila of filas) {
    const renglon = crear("tr");
    renglon.appendChild(crear("td", "", fila.elemento));
    for (const estado of [fila.antes, fila.ahora]) {
      const celda = crear("td");
      celda.appendChild(crear("span", `insignia ${estado.replace(/\s/g, "-")}`, estado));
      renglon.appendChild(celda);
    }
    if (fila.cambio) {
      const flecha = crear("span", `cambio ${fila.cambio > 0 ? "sube" : "baja"}`, fila.cambio > 0 ? "▲" : "▼");
      flecha.title = fila.cambio > 0 ? "Mejoró" : "Empeoró";
      flecha.setAttribute("role", "img");
      flecha.setAttribute("aria-label", flecha.title);
      renglon.lastElementChild.appendChild(flecha);
    }
    cuerpo.appendChild(renglon);
  }
}

function mostrarAnalisis(analisis) {
  const lista = el("listaAnalisis");
  lista.innerHTML = "";
  if (!analisis.length) {
    lista.appendChild(crear("li", "vacio", "Todavía no analizaste tu escritorio. Tocá \"Analizar una foto nueva\" para empezar."));
    return;
  }
  for (const item of analisis) {
    const fila = crear("li");
    fila.appendChild(crear("span", `insignia-puntaje ${nivel(item.puntaje)}`, item.puntaje));
    const texto = crear("div");
    texto.appendChild(crear("strong", "", formatearFecha(item.creado_en)));
    texto.appendChild(crear("p", "", item.resumen));
    fila.appendChild(texto);
    lista.appendChild(fila);
  }
}

function mostrarTabla(sesiones) {
  const cuerpo = el("tablaSesiones");
  cuerpo.innerHTML = "";
  if (!sesiones.length) {
    const fila = crear("tr");
    const celda = crear("td", "vacio", "Todavía no hay sesiones guardadas.");
    celda.colSpan = 5;
    fila.appendChild(celda);
    cuerpo.appendChild(fila);
    return;
  }
  for (const sesion of sesiones.slice(0, 15)) {
    const valor = porcentaje(sesion.segundos_bien, sesion.segundos_activos);
    const fila = crear("tr");
    fila.appendChild(crear("td", "", formatearFecha(sesion.iniciada_en)));
    fila.appendChild(crear("td", "", formatearMinutos(sesion.segundos_activos)));
    const celda = crear("td");
    celda.appendChild(crear("span", `insignia ${nivel(valor)}`, `${valor}%`));
    fila.appendChild(celda);
    fila.appendChild(crear("td", "", sesion.alertas));
    fila.appendChild(crear("td", "", sesion.distancia_promedio_cm ? `~${sesion.distancia_promedio_cm} cm` : "–"));
    cuerpo.appendChild(fila);
  }
}

async function cargar() {
  let todas;
  let analisis;
  try {
    [todas, analisis] = await Promise.all([
      leerSesiones(new Date(Date.now() - DIAS_RACHA * DIA_MS).toISOString()),
      leerAnalisis(5)
    ]);
  } catch (error) {
    el("progresoResumen").textContent = `No se pudo cargar tu progreso: ${error.message}`;
    return;
  }

  ultimasSesiones = todas;
  mostrarObjetivo(todas);
  const inicioPatron = Date.now() - DIAS_PATRON * DIA_MS;
  mostrarHorarios(todas.filter(s => new Date(s.iniciada_en).getTime() >= inicioPatron));

  const inicio = Date.now() - DIAS_GRAFICO * DIA_MS;
  const sesiones = todas.filter(s => new Date(s.iniciada_en).getTime() >= inicio);
  const limite = Date.now() - 7 * DIA_MS;
  const semana = sesiones.filter(s => new Date(s.iniciada_en).getTime() >= limite);
  const anterior = sesiones.filter(s => new Date(s.iniciada_en).getTime() < limite);
  const actual = promedio(semana);
  const previo = promedio(anterior);

  el("progresoPromedio").textContent = actual === null ? "–" : `${actual}%`;
  el("progresoSesiones").textContent = semana.length;
  el("progresoTiempo").textContent = formatearMinutos(semana.reduce((s, x) => s + x.segundos_activos, 0));

  const cambio = el("progresoCambio");
  cambio.className = "";
  if (actual !== null && previo !== null) {
    const diferencia = actual - previo;
    cambio.textContent = `${diferencia > 0 ? "+" : ""}${diferencia} pts`;
    cambio.className = diferencia > 0 ? "sube" : diferencia < 0 ? "baja" : "";
  } else {
    cambio.textContent = "–";
  }

  let resumen = "Todavía no hay sesiones esta semana. Andá a la pestaña Cámara, calibrá y usá la app unos minutos para empezar tu historial.";
  if (actual !== null && previo !== null) {
    const diferencia = actual - previo;
    resumen = diferencia > 0
      ? `Tu postura mejoró ${diferencia} puntos respecto de la semana anterior (${previo}% → ${actual}%). ¡Seguí así!`
      : diferencia < 0
        ? `Tu postura bajó ${-diferencia} puntos respecto de la semana anterior (${previo}% → ${actual}%). Probá subir la sensibilidad o hacer más pausas activas.`
        : `Mantuviste tu postura igual que la semana anterior (${actual}%).`;
  } else if (actual !== null) {
    resumen = `Esta semana mantuviste buena postura el ${actual}% del tiempo. La semana que viene vas a poder comparar.`;
  }
  el("progresoResumen").textContent = resumen;

  ultimosDias = agruparPorDia(sesiones);
  dibujarGrafico(ultimosDias);
  mostrarProblemas(sesiones);
  mostrarComparacion(analisis);
  mostrarAnalisis(analisis);
  mostrarTabla(sesiones);
}

let idMostrado;

alCambiarUsuario((usuario, info) => {
  if (info && !info.disponible) {
    mostrarVista("vistaSinConfigurar");
    return;
  }
  const id = usuario?.id || null;
  if (id === idMostrado) {
    return;
  }
  idMostrado = id;
  ultimasSesiones = null;
  ultimosDias = null;
  if (!usuario) {
    mostrarVista("vistaLogin");
    return;
  }
  el("progresoUsuario").textContent = usuario.email;
  mostrarVista("vistaDatos");
  cargar();
});

el("btnEnviarLink").addEventListener("click", pedirLink);
el("progresoEmail").addEventListener("keydown", evento => {
  if (evento.key === "Enter") {
    pedirLink();
  }
});
el("btnCerrarSesion").addEventListener("click", cerrarSesion);
el("btnNuevaFoto").addEventListener("click", () => {
  document.querySelector('.pestania[data-pestania="coach"]').click();
  el("fotoEscritorio").click();
});
new MutationObserver(() => {
  if (document.body.dataset.pestania === "progreso" && idMostrado) {
    cargar();
  }
}).observe(document.body, { attributes: true, attributeFilter: ["data-pestania"] });

el("objetivo").addEventListener("change", () => {
  if (ultimasSesiones) {
    mostrarObjetivo(ultimasSesiones);
    dibujarGrafico(ultimosDias);
  }
});

window.addEventListener("resize", () => {
  if (ultimosDias) {
    dibujarGrafico(ultimosDias);
  }
});
