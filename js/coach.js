import * as gemini from "./ia/gemini.js";
import * as claude from "./ia/claude.js";

const STORAGE = "erguido_ia";
const STORAGE_VIEJO = "erguido_clave_ia";

export const PROVEEDORES = {
  gemini: {
    nombre: "Gemini (Google)",
    placeholder: "API key de Gemini",
    ayuda: "Conseguila gratis en aistudio.google.com/apikey"
  },
  claude: {
    nombre: "Claude (Anthropic)",
    placeholder: "API key de Claude",
    ayuda: "Beta: todavía no probado con una key real. La key se crea en platform.claude.com y se paga por uso, salvo que tu plan Max, Ultra o Team incluya créditos."
  }
};

function leerConfig() {
  let config = {};
  try {
    config = JSON.parse(localStorage.getItem(STORAGE)) || {};
  } catch {
    config = {};
  }
  const vieja = localStorage.getItem(STORAGE_VIEJO);
  if (vieja && !config.gemini) {
    config.gemini = { clave: vieja };
    config.proveedor = config.proveedor || "gemini";
    localStorage.setItem(STORAGE, JSON.stringify(config));
    localStorage.removeItem(STORAGE_VIEJO);
  }
  return config;
}

function guardarConfig(config) {
  localStorage.setItem(STORAGE, JSON.stringify(config));
}

export function proveedorActual() {
  return leerConfig().proveedor || "gemini";
}

export function elegirProveedor(proveedor) {
  const config = leerConfig();
  config.proveedor = proveedor;
  guardarConfig(config);
}

export function datosProveedor(proveedor) {
  return leerConfig()[proveedor] || {};
}

export function describir(proveedor) {
  const datos = datosProveedor(proveedor);
  if (!datos.clave) {
    return "Sin key cargada.";
  }
  if (!datos.plan) {
    return "Key guardada. El plan se detecta en el primer uso.";
  }
  if (proveedor === "claude") {
    return `Key válida · pago por uso · modelo: ${claude.modeloPara()} (el más económico)`;
  }
  const plan = datos.plan === "pago" ? "plan pago" : "plan gratuito";
  const aclaracion = datos.confirmado ? "" : " (no se pudo confirmar)";
  const coach = gemini.modelosPara(datos.plan, "coach")[0];
  const fotos = gemini.modelosPara(datos.plan, "escritorio")[0];
  return `Key válida · ${plan}${aclaracion} · coach: ${coach} · fotos: ${fotos}`;
}

export async function configurarClave(proveedor, clave) {
  const modulo = proveedor === "claude" ? claude : gemini;
  const resultado = await modulo.detectarPlan(clave);
  const config = leerConfig();
  config.proveedor = proveedor;
  config[proveedor] = { clave, plan: resultado.plan, confirmado: resultado.confirmado };
  guardarConfig(config);
  return describir(proveedor);
}

async function listo() {
  const proveedor = proveedorActual();
  const datos = datosProveedor(proveedor);
  if (!datos.clave) {
    throw new Error(`Primero cargá tu API key de ${PROVEEDORES[proveedor].nombre} en la tarjeta Coach IA.`);
  }
  if (!datos.plan) {
    await configurarClave(proveedor, datos.clave);
    return { proveedor, ...datosProveedor(proveedor) };
  }
  return { proveedor, ...datos };
}

async function generar(tarea, pedido, alAvisar) {
  const { proveedor, clave, plan } = await listo();
  if (proveedor === "claude") {
    return claude.generar(clave, tarea, pedido);
  }
  return gemini.generar(clave, plan, tarea, pedido, alAvisar);
}

const INSTRUCCIONES = `Sos el coach de "Erguido", una app de bienestar que detecta la postura frente a la computadora con la cámara web.
Hablás en español rioplatense, con tono cálido, motivador y concreto.
Respondé en texto plano, sin markdown: nada de asteriscos, numerales ni negritas. Podés usar guiones para listas.
No des diagnósticos médicos. Si la persona pasó mucho tiempo con mala postura, recordale que ante dolor persistente consulte a un profesional de la salud.
Sé breve: como máximo 180 palabras.
Si las estadísticas incluyen un perfil, adaptá los consejos: si no puede caminar en las pausas proponé ejercicios sentado, si puede trabajar parado sugerilo, y tené en cuenta sus molestias, su equipo y su lugar de trabajo.`;

function armarPedido(resumen) {
  return `Estas son las estadísticas de mi sesión de trabajo:
${JSON.stringify(resumen, null, 2)}

Armame:
1. Un diagnóstico de mi sesión en dos oraciones.
2. Tres ejercicios o estiramientos específicos para los problemas que más tuve, con duración o repeticiones.
3. Un ajuste concreto para mi puesto de trabajo (silla, pantalla, teclado o luz).
4. Un objetivo medible para mi próxima sesión.`;
}

function limpiar(texto) {
  return texto
    .replace(/\*\*/g, "")
    .replace(/^#+\s*/gm, "")
    .replace(/^\*\s/gm, "- ")
    .trim();
}

export async function pedirAnalisis(resumen, alAvisar) {
  const texto = await generar("coach", {
    sistema: INSTRUCCIONES,
    texto: armarPedido(resumen),
    temperatura: 0.7
  }, alAvisar);
  return limpiar(texto);
}

const MAX_TURNOS_CHAT = 20;

/**
 * Charla libre con el coach.
 * @param {Array<{rol: "usuario"|"coach", texto: string}>} historial conversación completa, el último es el mensaje nuevo
 * @param {object} resumen estadísticas actuales de la sesión (solo números)
 */
export async function conversar(historial, resumen, alAvisar) {
  const contexto = `${INSTRUCCIONES}
Respondé lo que te pregunten sobre postura, ergonomía, pausas y bienestar frente a la computadora. Si te preguntan algo fuera de ese tema, redirigí la charla con amabilidad.
Estas son las estadísticas actuales de la sesión de la persona (pueden estar en cero si todavía no calibró):
${JSON.stringify(resumen)}`;

  const texto = await generar("coach", {
    sistema: contexto,
    mensajes: historial.slice(-MAX_TURNOS_CHAT),
    temperatura: 0.7
  }, alAvisar);
  return limpiar(texto);
}

const INSTRUCCIONES_ESCRITORIO =`Sos un especialista en ergonomía de oficina de la app "Erguido".
Analizás fotos de puestos de trabajo con computadora y recomendás cómo reacomodarlos para que sean más sanos.
Basate en criterios ergonómicos reconocidos:
- Monitor: borde superior a la altura de los ojos o apenas por debajo, a un brazo de distancia (unos 50 cm o más), centrado frente a la persona y sin reflejos de ventanas.
- Notebook sola: la pantalla queda baja; recomendá soporte o elevarla y usar teclado y mouse externos.
- Silla: espalda apoyada en el respaldo, soporte lumbar, rodillas a unos 90 grados, pies apoyados en el piso o en un apoyapiés.
- Teclado y mouse: cerca del cuerpo, a la altura de los codos, codos a unos 90 grados, muñecas rectas.
- Iluminación: luz natural de costado, sin reflejos en la pantalla y sin contraluz detrás del monitor.
- Escritorio: espacio libre para las piernas y objetos de uso frecuente al alcance.
Hablás en español rioplatense, claro y concreto. Cada recomendación tiene que ser una acción que la persona pueda hacer hoy, con lo que se ve en la foto si es posible (por ejemplo, usar libros para elevar el monitor).
Si no ves algo en la foto, decilo en la observación en vez de inventarlo.
No des diagnósticos médicos.
Si la imagen no muestra un puesto de trabajo con computadora, marcá esValida en false y explicá por qué en motivoInvalida. Si es válida, dejá motivoInvalida vacío.`;

const ESQUEMA_ESCRITORIO = {
  type: "object",
  properties: {
    esValida: { type: "boolean" },
    motivoInvalida: { type: "string" },
    puntaje: { type: "integer", description: "Qué tan saludable es el puesto, de 0 a 100" },
    resumen: { type: "string", description: "Diagnóstico general en dos oraciones" },
    elementos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          elemento: { type: "string", enum: ["Monitor", "Silla", "Teclado y mouse", "Iluminación", "Escritorio", "Postura"] },
          estado: { type: "string", enum: ["bien", "mejorable", "mal", "no se ve"] },
          observacion: { type: "string", description: "Qué se ve en la foto" },
          recomendacion: { type: "string", description: "Qué cambiar, concreto" }
        },
        required: ["elemento", "estado", "observacion", "recomendacion"],
        additionalProperties: false
      }
    },
    pasos: {
      type: "array",
      description: "Los cambios ordenados de mayor a menor impacto, como máximo 5",
      items: { type: "string" }
    }
  },
  required: ["esValida", "motivoInvalida", "puntaje", "resumen", "elementos", "pasos"],
  additionalProperties: false
};

export async function analizarEscritorio(imagen, alAvisar) {
  const texto = await generar("escritorio", {
    sistema: INSTRUCCIONES_ESCRITORIO,
    texto: "Analizá mi puesto de trabajo y decime cómo acomodarlo de la forma más sana.",
    imagen,
    esquema: ESQUEMA_ESCRITORIO,
    temperatura: 0.4
  }, alAvisar);
  try {
    return JSON.parse(texto);
  } catch {
    throw new Error("No se pudo interpretar la respuesta de la IA. Probá de nuevo.");
  }
}
