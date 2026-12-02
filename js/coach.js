const API = "https://generativelanguage.googleapis.com/v1beta";
const MODELOS_RESPALDO = ["models/gemini-flash-latest", "models/gemini-flash-lite-latest"];
const EXCLUIR = /(image|tts|live|audio|embedding|exp|thinking|robotics|computer)/;
const MAX_MODELOS = 3;
const ESTADOS_SATURADO = [429, 500, 503, 504];

let modelos = null;
let modeloQueAnduvo = null;

function version(nombre) {
  const coincidencia = nombre.match(/gemini-(d+(?:.d+)?)/);
  return coincidencia ? parseFloat(coincidencia[1]) : 0;
}

function puntaje(nombre) {
  const lite = nombre.includes("lite") ? 1 : 0;
  const preview = nombre.includes("preview") ? 1 : 0;
  return lite + preview * 2;
}

async function listarModelos(clave) {
  if (modelos) {
    return modelos;
  }
  try {
    const respuesta = await fetch(`${API}/models?pageSize=200`, {
      headers: { "x-goog-api-key": clave }
    });
    if (!respuesta.ok) {
      return MODELOS_RESPALDO;
    }
    const datos = await respuesta.json();
    const candidatos = (datos.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => m.name)
      .filter(nombre => nombre.includes("flash") && !EXCLUIR.test(nombre));

    candidatos.sort((a, b) => puntaje(a) - puntaje(b) || version(b) - version(a));
    modelos = candidatos.length ? candidatos : MODELOS_RESPALDO;
  } catch {
    return MODELOS_RESPALDO;
  }
  return modelos;
}

async function modelosAProbar(clave) {
  const lista = await listarModelos(clave);
  const ordenada = modeloQueAnduvo && lista.includes(modeloQueAnduvo)
    ? [modeloQueAnduvo, ...lista.filter(m => m !== modeloQueAnduvo)]
    : lista;
  return ordenada.slice(0, MAX_MODELOS);
}

function esperar(milisegundos) {
  return new Promise(resolver => setTimeout(resolver, milisegundos));
}

const INSTRUCCIONES = `Sos el coach de "Erguido", una app de bienestar que detecta la postura frente a la computadora con la cámara web.
Hablás en español rioplatense, con tono cálido, motivador y concreto.
Respondé en texto plano, sin markdown: nada de asteriscos, numerales ni negritas. Podés usar guiones para listas.
No des diagnósticos médicos. Si la persona pasó mucho tiempo con mala postura, recordale que ante dolor persistente consulte a un profesional de la salud.
Sé breve: como máximo 180 palabras.`;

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

async function pedirAModelo(clave, modelo, cuerpo) {
  let respuesta;
  try {
    respuesta = await fetch(`${API}/${modelo}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": clave
      },
      body: JSON.stringify(cuerpo)
    });
  } catch {
    return { saturado: true, error: new Error("No se pudo conectar con el servicio de IA. Revisá tu conexión.") };
  }

  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    const mensaje = error.error?.message || "";
    if (respuesta.status === 401 || respuesta.status === 403 || /api key/i.test(mensaje)) {
      throw new Error("La API key no es válida o no tiene permisos.");
    }
    if (ESTADOS_SATURADO.includes(respuesta.status)) {
      return { saturado: true, error: new Error("Los modelos gratuitos de Gemini están saturados en este momento. Esperá un minuto y probá de nuevo.") };
    }
    throw new Error(`El servicio de IA respondió con error ${respuesta.status}. ${mensaje}`.trim());
  }

  const datos = await respuesta.json();
  const partes = datos.candidates?.[0]?.content?.parts || [];
  const texto = partes.map(p => p.text || "").join("");
  if (!texto) {
    return { saturado: true, error: new Error("La IA no devolvió respuesta. Probá de nuevo.") };
  }
  return { texto };
}

async function llamarGemini(clave, cuerpo, alAvisar = () => {}) {
  const lista = await modelosAProbar(clave);
  let ultimoError = null;

  for (let i = 0; i < lista.length; i++) {
    const modelo = lista[i];
    for (let intento = 0; intento < 2; intento++) {
      if (i > 0 || intento > 0) {
        const nombre = modelo.replace("models/", "");
        alAvisar(intento > 0
          ? `El modelo está saturado, reintentando con ${nombre}...`
          : `Probando con otro modelo (${nombre})...`);
        await esperar(intento > 0 ? 2500 : 800);
      }
      const resultado = await pedirAModelo(clave, modelo, cuerpo);
      if (resultado.texto) {
        modeloQueAnduvo = modelo;
        return resultado.texto;
      }
      ultimoError = resultado.error;
    }
  }
  throw ultimoError;
}

export async function pedirAnalisis(clave, resumen, alAvisar) {
  const texto = await llamarGemini(clave, {
    systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
    contents: [{ role: "user", parts: [{ text: armarPedido(resumen) }] }],
    generationConfig: { temperature: 0.7 }
  }, alAvisar);
  return limpiar(texto);
}

const MAX_TURNOS_CHAT = 20;

/**
 * Charla libre con el coach.
 * @param {Array<{rol: "usuario"|"coach", texto: string}>} historial conversación completa, el último es el mensaje nuevo
 * @param {object} resumen estadísticas actuales de la sesión (solo números)
 */
export async function conversar(clave, historial, resumen, alAvisar) {
  const contexto = `${INSTRUCCIONES}
Respondé lo que te pregunten sobre postura, ergonomía, pausas y bienestar frente a la computadora. Si te preguntan algo fuera de ese tema, redirigí la charla con amabilidad.
Estas son las estadísticas actuales de la sesión de la persona (pueden estar en cero si todavía no calibró):
${JSON.stringify(resumen)}`;

  const contents = historial.slice(-MAX_TURNOS_CHAT).map(m => ({
    role: m.rol === "usuario" ? "user" : "model",
    parts: [{ text: m.texto }]
  }));

  const texto = await llamarGemini(clave, {
    systemInstruction: { parts: [{ text: contexto }] },
    contents,
    generationConfig: { temperature: 0.7 }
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
Si la imagen no muestra un puesto de trabajo con computadora, marcá esValida en false y explicá por qué en motivoInvalida.`;

const ESQUEMA_ESCRITORIO = {
  type: "OBJECT",
  properties: {
    esValida: { type: "BOOLEAN" },
    motivoInvalida: { type: "STRING" },
    puntaje: { type: "INTEGER", description: "Qué tan saludable es el puesto, de 0 a 100" },
    resumen: { type: "STRING", description: "Diagnóstico general en dos oraciones" },
    elementos: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          elemento: { type: "STRING", enum: ["Monitor", "Silla", "Teclado y mouse", "Iluminación", "Escritorio", "Postura"] },
          estado: { type: "STRING", enum: ["bien", "mejorable", "mal", "no se ve"] },
          observacion: { type: "STRING", description: "Qué se ve en la foto" },
          recomendacion: { type: "STRING", description: "Qué cambiar, concreto" }
        },
        required: ["elemento", "estado", "observacion", "recomendacion"]
      }
    },
    pasos: {
      type: "ARRAY",
      description: "Los cambios ordenados de mayor a menor impacto, como máximo 5",
      items: { type: "STRING" }
    }
  },
  required: ["esValida", "puntaje", "resumen", "elementos", "pasos"]
};

export async function analizarEscritorio(clave, imagenBase64, tipo, alAvisar) {
  const texto = await llamarGemini(clave, {
    systemInstruction: { parts: [{ text: INSTRUCCIONES_ESCRITORIO }] },
    contents: [{
      role: "user",
      parts: [
        { inlineData: { mimeType: tipo, data: imagenBase64 } },
        { text: "Analizá mi puesto de trabajo y decime cómo acomodarlo de la forma más sana." }
      ]
    }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: "application/json",
      responseSchema: ESQUEMA_ESCRITORIO
    }
  }, alAvisar);
  try {
    return JSON.parse(texto);
  } catch {
    throw new Error("No se pudo interpretar la respuesta de la IA. Probá de nuevo.");
  }
}
