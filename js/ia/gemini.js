const API = "https://generativelanguage.googleapis.com/v1beta";

const MODELOS = {
  gratis: {
    coach: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"],
    escritorio: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"]
  },
  pago: {
    coach: ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.8-flash"],
    escritorio: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"]
  }
};

const SOLO_PAGOS = ["gemini-4-neon", "gemini-4-argon", "gemini-4-carbon"];
const MAX_MODELOS = 4;
const ESTADOS_SATURADO = [429, 500, 503, 504];

let disponibles = null;
const modeloQueAnduvo = {};

function esperar(milisegundos) {
  return new Promise(resolver => setTimeout(resolver, milisegundos));
}

function errorDeClave(estado, mensaje) {
  return estado === 401 || /api key/i.test(mensaje);
}

async function listarDisponibles(clave) {
  const respuesta = await fetch(`${API}/models?pageSize=200`, {
    headers: { "x-goog-api-key": clave }
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    if (respuesta.status === 400 || respuesta.status === 403 || errorDeClave(respuesta.status, error.error?.message || "")) {
      throw new Error("La API key de Gemini no es válida.");
    }
    return null;
  }
  const datos = await respuesta.json();
  return new Set((datos.models || []).map(m => m.name.replace("models/", "")));
}

export async function detectarPlan(clave) {
  disponibles = await listarDisponibles(clave);
  const sonda = SOLO_PAGOS.find(modelo => !disponibles || disponibles.has(modelo));
  if (!sonda) {
    return { plan: "gratis", confirmado: false };
  }

  const respuesta = await fetch(`${API}/models/${sonda}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": clave },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: "ok" }] }],
      generationConfig: { maxOutputTokens: 16 }
    })
  }).catch(() => null);

  if (respuesta?.ok) {
    return { plan: "pago", confirmado: true };
  }
  if (!respuesta || respuesta.status >= 500) {
    return { plan: "gratis", confirmado: false };
  }
  return { plan: "gratis", confirmado: true };
}

export function modelosPara(plan, tarea) {
  const lista = MODELOS[plan === "pago" ? "pago" : "gratis"][tarea];
  const filtrada = disponibles ? lista.filter(modelo => disponibles.has(modelo)) : lista;
  const base = filtrada.length ? filtrada : lista;
  const clave = `${plan}-${tarea}`;
  const anterior = modeloQueAnduvo[clave];
  const ordenada = anterior && base.includes(anterior) ? [anterior, ...base.filter(m => m !== anterior)] : base;
  return ordenada.slice(0, MAX_MODELOS);
}

function aEsquemaGemini(esquema) {
  const resultado = {};
  for (const [campo, valor] of Object.entries(esquema)) {
    if (campo === "additionalProperties") {
      continue;
    }
    if (campo === "type") {
      resultado.type = valor.toUpperCase();
    } else if (campo === "properties") {
      resultado.properties = Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, aEsquemaGemini(v)]));
    } else if (campo === "items") {
      resultado.items = aEsquemaGemini(valor);
    } else {
      resultado[campo] = valor;
    }
  }
  return resultado;
}

function armarCuerpo({ sistema, texto, mensajes, imagen, esquema, temperatura }) {
  const partes = [];
  if (imagen) {
    partes.push({ inlineData: { mimeType: imagen.tipo, data: imagen.base64 } });
  }
  if (texto) {
    partes.push({ text: texto });
  }
  const contenidos = mensajes
    ? mensajes.map(m => ({ role: m.rol === "usuario" ? "user" : "model", parts: [{ text: m.texto }] }))
    : [{ role: "user", parts: partes }];

  const configuracion = { temperature: temperatura };
  if (esquema) {
    configuracion.responseMimeType = "application/json";
    configuracion.responseSchema = aEsquemaGemini(esquema);
  }
  return {
    systemInstruction: { parts: [{ text: sistema }] },
    contents: contenidos,
    generationConfig: configuracion
  };
}

async function pedirAModelo(clave, modelo, cuerpo) {
  let respuesta;
  try {
    respuesta = await fetch(`${API}/models/${modelo}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": clave },
      body: JSON.stringify(cuerpo)
    });
  } catch {
    return { reintentar: true, error: new Error("No se pudo conectar con Gemini. Revisá tu conexión.") };
  }

  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    const mensaje = error.error?.message || "";
    if (errorDeClave(respuesta.status, mensaje) || respuesta.status === 403) {
      throw new Error("La API key de Gemini no es válida o no tiene permisos.");
    }
    if (ESTADOS_SATURADO.includes(respuesta.status)) {
      return { reintentar: true, error: new Error("Gemini está saturado en este momento. Esperá un minuto y probá de nuevo.") };
    }
    throw new Error(`Gemini respondió con error ${respuesta.status}. ${mensaje}`.trim());
  }

  const datos = await respuesta.json();
  const texto = (datos.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
  if (!texto) {
    return { reintentar: true, error: new Error("Gemini no devolvió respuesta. Probá de nuevo.") };
  }
  return { texto };
}

export async function generar(clave, plan, tarea, pedido, alAvisar = () => {}) {
  const lista = modelosPara(plan, tarea);
  const cuerpo = armarCuerpo(pedido);
  let ultimoError = null;

  for (let i = 0; i < lista.length; i++) {
    const modelo = lista[i];
    for (let intento = 0; intento < 2; intento++) {
      if (i > 0 || intento > 0) {
        alAvisar(intento > 0
          ? `El modelo está saturado, reintentando con ${modelo}...`
          : `Probando con otro modelo (${modelo})...`);
        await esperar(intento > 0 ? 2500 : 800);
      }
      const resultado = await pedirAModelo(clave, modelo, cuerpo);
      if (resultado.texto) {
        modeloQueAnduvo[`${plan}-${tarea}`] = modelo;
        return resultado.texto;
      }
      ultimoError = resultado.error;
    }
  }
  throw ultimoError;
}
