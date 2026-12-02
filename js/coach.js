const API = "https://generativelanguage.googleapis.com/v1beta";
const MODELO_RESPALDO = "models/gemini-flash-latest";
const EXCLUIR = /(lite|image|tts|live|audio|embedding|exp|thinking|robotics|computer)/;

let modeloElegido = null;

function version(nombre) {
  const coincidencia = nombre.match(/gemini-(\d+(?:\.\d+)?)/);
  return coincidencia ? parseFloat(coincidencia[1]) : 0;
}

async function elegirModelo(clave) {
  if (modeloElegido) {
    return modeloElegido;
  }
  try {
    const respuesta = await fetch(`${API}/models?pageSize=200`, {
      headers: { "x-goog-api-key": clave }
    });
    if (!respuesta.ok) {
      return MODELO_RESPALDO;
    }
    const datos = await respuesta.json();
    const candidatos = (datos.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => m.name)
      .filter(nombre => nombre.includes("flash") && !EXCLUIR.test(nombre));

    candidatos.sort((a, b) => {
      const previewA = a.includes("preview") ? 1 : 0;
      const previewB = b.includes("preview") ? 1 : 0;
      if (previewA !== previewB) {
        return previewA - previewB;
      }
      return version(b) - version(a);
    });

    modeloElegido = candidatos[0] || MODELO_RESPALDO;
  } catch {
    modeloElegido = MODELO_RESPALDO;
  }
  return modeloElegido;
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

async function llamarGemini(clave, cuerpo) {
  const modelo = await elegirModelo(clave);
  const respuesta = await fetch(`${API}/${modelo}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": clave
    },
    body: JSON.stringify(cuerpo)
  });

  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    const mensaje = error.error?.message || "";
    if (respuesta.status === 401 || respuesta.status === 403 || /api key/i.test(mensaje)) {
      throw new Error("La API key no es válida o no tiene permisos.");
    }
    if (respuesta.status === 429) {
      throw new Error("Se alcanzó el límite de pedidos. Esperá un minuto y probá de nuevo.");
    }
    throw new Error(`El servicio de IA respondió con error ${respuesta.status}. ${mensaje}`.trim());
  }

  const datos = await respuesta.json();
  const partes = datos.candidates?.[0]?.content?.parts || [];
  const texto = partes.map(p => p.text || "").join("");
  if (!texto) {
    throw new Error("La IA no devolvió respuesta. Probá de nuevo.");
  }
  return texto;
}

export async function pedirAnalisis(clave, resumen) {
  const texto = await llamarGemini(clave, {
    systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
    contents: [{ role: "user", parts: [{ text: armarPedido(resumen) }] }],
    generationConfig: { temperature: 0.7 }
  });
  return limpiar(texto);
}

const INSTRUCCIONES_ESCRITORIO = `Sos un especialista en ergonomía de oficina de la app "Erguido".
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

export async function analizarEscritorio(clave, imagenBase64, tipo) {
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
  });
  try {
    return JSON.parse(texto);
  } catch {
    throw new Error("No se pudo interpretar la respuesta de la IA. Probá de nuevo.");
  }
}
