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

export async function pedirAnalisis(clave, resumen) {
  const modelo = await elegirModelo(clave);

  const respuesta = await fetch(`${API}/${modelo}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": clave
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
      contents: [{ role: "user", parts: [{ text: armarPedido(resumen) }] }],
      generationConfig: { temperature: 0.7 }
    })
  });

  if (respuesta.status === 400 || respuesta.status === 401 || respuesta.status === 403) {
    throw new Error("La API key no es válida o no tiene permisos.");
  }
  if (respuesta.status === 429) {
    throw new Error("Se alcanzó el límite de pedidos. Esperá un minuto y probá de nuevo.");
  }
  if (!respuesta.ok) {
    throw new Error(`El servicio de IA respondió con error ${respuesta.status}.`);
  }

  const datos = await respuesta.json();
  const partes = datos.candidates?.[0]?.content?.parts || [];
  const texto = partes.map(p => p.text || "").join("");
  if (!texto) {
    throw new Error("El coach no devolvió respuesta. Probá de nuevo.");
  }
  return limpiar(texto);
}
