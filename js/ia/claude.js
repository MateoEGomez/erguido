const SDK = "https://esm.sh/@anthropic-ai/sdk@1.16.0";
const MODELO = "claude-haiku-5-5";
const CONFIG_TAREA = {
  coach: { maxTokens: 4000, esfuerzo: "low" },
  escritorio: { maxTokens: 8000, esfuerzo: "medium" }
};

let Anthropic = null;
let cliente = null;
let claveCliente = null;

async function obtenerCliente(clave) {
  if (!Anthropic) {
    Anthropic = (await import(SDK)).default;
  }
  if (!cliente || claveCliente !== clave) {
    cliente = new Anthropic({ apiKey: clave, dangerouslyAllowBrowser: true, maxRetries: 3 });
    claveCliente = clave;
  }
  return cliente;
}

function traducirError(error) {
  if (error instanceof Anthropic.AuthenticationError) {
    return new Error("La API key de Claude no es válida.");
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new Error("La API key de Claude no tiene permisos para este modelo.");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new Error("Claude alcanzó el límite de pedidos. Esperá un minuto y probá de nuevo.");
  }
  if (error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.message)) {
    return new Error("Tu cuenta de Claude no tiene crédito. Cargalo en platform.claude.com o activá los créditos de tu plan.");
  }
  if (error instanceof Anthropic.InternalServerError) {
    return new Error("Claude está saturado en este momento. Esperá un minuto y probá de nuevo.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new Error("No se pudo conectar con Claude. Revisá tu conexión.");
  }
  if (error instanceof Anthropic.APIError) {
    return new Error(`Claude respondió con error ${error.status ?? ""}. ${error.message}`.trim());
  }
  return error;
}

export function modeloPara() {
  return MODELO;
}

export async function detectarPlan(clave) {
  const api = await obtenerCliente(clave);
  try {
    await api.models.list({ limit: 1 });
  } catch (error) {
    throw traducirError(error);
  }
  return { plan: "pago", confirmado: true };
}

function normalizarMensajes(mensajes) {
  const resultado = [];
  for (const mensaje of mensajes) {
    const rol = mensaje.rol === "usuario" ? "user" : "assistant";
    if (!resultado.length && rol === "assistant") {
      continue;
    }
    const anterior = resultado[resultado.length - 1];
    if (anterior && anterior.role === rol) {
      anterior.content += `

${mensaje.texto}`;
    } else {
      resultado.push({ role: rol, content: mensaje.texto });
    }
  }
  return resultado;
}

export async function generar(clave, tarea, { sistema, texto, mensajes, imagen, esquema }) {
  const api = await obtenerCliente(clave);
  const configuracion = CONFIG_TAREA[tarea];

  const contenido = imagen
    ? [
        { type: "image", source: { type: "base64", media_type: imagen.tipo, data: imagen.base64 } },
        { type: "text", text: texto }
      ]
    : texto;

  const salida = { effort: configuracion.esfuerzo };
  if (esquema) {
    salida.format = { type: "json_schema", schema: esquema };
  }

  let respuesta;
  try {
    respuesta = await api.messages.create({
      model: MODELO,
      max_tokens: configuracion.maxTokens,
      system: sistema,
      messages: mensajes ? normalizarMensajes(mensajes) : [{ role: "user", content: contenido }],
      output_config: salida
    });
  } catch (error) {
    throw traducirError(error);
  }

  if (respuesta.stop_reason === "refusal") {
    throw new Error("Claude no pudo responder este pedido. Probá con otra foto o reformulá el pedido.");
  }
  const resultado = respuesta.content.filter(bloque => bloque.type === "text").map(bloque => bloque.text).join("");
  if (!resultado) {
    throw new Error("Claude no devolvió respuesta. Probá de nuevo.");
  }
  return resultado;
}
