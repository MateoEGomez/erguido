import { preferenciasListas, leerPerfil, guardarPerfil } from "./preferencias.js";

const PREGUNTAS = [
  {
    clave: "puedeCaminar",
    titulo: "¿Podés levantarte y caminar en las pausas?",
    ayuda: "Cada 30 minutos te vamos a proponer una pausa activa de 5 minutos.",
    opciones: [
      { valor: true, texto: "Sí, puedo caminar" },
      { valor: false, texto: "No, prefiero ejercicios sentado" }
    ]
  },
  {
    clave: "puedeParado",
    titulo: "¿Tenés forma de trabajar parado un rato?",
    ayuda: "Sirve un escritorio regulable, una mesada alta o un estante a la altura del pecho.",
    opciones: [
      { valor: true, texto: "Sí" },
      { valor: false, texto: "No" }
    ]
  },
  {
    clave: "molestias",
    multiple: true,
    titulo: "¿Tenés alguna molestia?",
    ayuda: "Podés elegir varias.",
    opciones: [
      { valor: "cuello", texto: "Cuello" },
      { valor: "hombros", texto: "Espalda alta u hombros" },
      { valor: "lumbar", texto: "Zona lumbar" },
      { valor: "munecas", texto: "Muñecas" },
      { valor: "ninguna", texto: "Ninguna" }
    ]
  },
  {
    clave: "equipo",
    titulo: "¿Con qué trabajás?",
    ayuda: "Nos ayuda a darte mejores consejos sobre tu puesto.",
    opciones: [
      { valor: "notebook", texto: "Notebook sola" },
      { valor: "notebookMonitor", texto: "Notebook con monitor externo" },
      { valor: "pc", texto: "PC de escritorio" }
    ]
  },
  {
    clave: "lugar",
    titulo: "¿Dónde trabajás?",
    ayuda: "En espacios compartidos desactivamos el sonido de las alertas.",
    opciones: [
      { valor: "casa", texto: "En casa o en un lugar propio" },
      { valor: "compartido", texto: "En una oficina o espacio compartido" }
    ]
  }
];

const NOMBRES_MOLESTIAS = { cuello: "cuello", hombros: "espalda alta u hombros", lumbar: "zona lumbar", munecas: "muñecas" };

const el = id => document.getElementById(id);

let indice = 0;
let respuestas = {};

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

function cambiarCampo(id, valor) {
  const campo = el(id);
  if (campo.type === "checkbox") {
    campo.checked = valor;
  } else {
    campo.value = valor;
  }
  campo.dispatchEvent(new Event("change"));
}

function molestiasReales(lista) {
  return (lista || []).filter(molestia => molestia !== "ninguna");
}

function mostrarPregunta() {
  const pregunta = PREGUNTAS[indice];
  el("cuestionarioPaso").textContent = `Pregunta ${indice + 1} de ${PREGUNTAS.length}`;
  el("cuestionarioTitulo").textContent = pregunta.titulo;
  el("cuestionarioAyuda").textContent = pregunta.ayuda;
  el("cuestionarioBarra").style.width = `${(indice / PREGUNTAS.length) * 100}%`;
  el("btnCuestionarioAtras").classList.toggle("oculto", indice === 0);

  const contenedor = el("cuestionarioOpciones");
  contenedor.innerHTML = "";
  const elegidas = new Set(pregunta.multiple ? respuestas[pregunta.clave] || [] : []);

  for (const opcion of pregunta.opciones) {
    const boton = crear("button", "opcion-cuestionario", opcion.texto);
    boton.type = "button";
    if (!pregunta.multiple && respuestas[pregunta.clave] === opcion.valor) {
      boton.classList.add("elegida");
    }
    if (pregunta.multiple && elegidas.has(opcion.valor)) {
      boton.classList.add("elegida");
    }
    boton.addEventListener("click", () => {
      if (!pregunta.multiple) {
        respuestas[pregunta.clave] = opcion.valor;
        avanzar();
        return;
      }
      if (opcion.valor === "ninguna") {
        elegidas.clear();
        elegidas.add("ninguna");
      } else {
        elegidas.delete("ninguna");
        elegidas.has(opcion.valor) ? elegidas.delete(opcion.valor) : elegidas.add(opcion.valor);
      }
      respuestas[pregunta.clave] = [...elegidas];
      mostrarPregunta();
    });
    contenedor.appendChild(boton);
  }

  const continuar = el("btnCuestionarioContinuar");
  continuar.classList.toggle("oculto", !pregunta.multiple);
  continuar.disabled = pregunta.multiple && elegidas.size === 0;
}

function avanzar() {
  if (indice < PREGUNTAS.length - 1) {
    indice++;
    mostrarPregunta();
  } else {
    terminar();
  }
}

function aplicarRespuestas() {
  const molestias = molestiasReales(respuestas.molestias);
  cambiarCampo("tipoPausa", respuestas.puedeCaminar === false ? "sentado" : "caminar");
  cambiarCampo("intervaloPausa", "30");
  cambiarCampo("sensibilidad", molestias.length ? "1.4" : "1");
  cambiarCampo("sonido", respuestas.lugar !== "compartido");
  guardarPerfil({ ...respuestas, completado: new Date().toISOString() });
}

function armarResumen() {
  const molestias = molestiasReales(respuestas.molestias);
  const lineas = [
    respuestas.puedeCaminar === false
      ? "Pausa activa cada 30 minutos con 3 minutos de ejercicios sin levantarte y estiramientos."
      : "Pausa activa cada 30 minutos con 3 minutos de caminata y estiramientos.",
    molestias.length
      ? `Sensibilidad alta, porque ya tenés molestias en: ${molestias.map(m => NOMBRES_MOLESTIAS[m]).join(", ")}.`
      : "Sensibilidad media.",
    respuestas.lugar === "compartido"
      ? "Alertas sin sonido, para no molestar en tu espacio compartido."
      : "Alertas con sonido.",
    respuestas.puedeParado
      ? "Cuando lleves muchas horas sentado, te vamos a sugerir trabajar un rato de pie."
      : respuestas.puedeCaminar === false
        ? "Cuando lleves muchas horas sentado, te vamos a sugerir moverte sin levantarte."
        : "Cuando lleves muchas horas sentado, te vamos a sugerir caminar."
  ];
  if (respuestas.equipo === "notebook") {
    lineas.push("Con la notebook sola la pantalla suele quedar baja: probá analizar una foto de tu escritorio en el Coach IA.");
  }
  return lineas;
}

function terminar() {
  aplicarRespuestas();
  el("cuestionarioBarra").style.width = "100%";
  el("cuestionarioPreguntas").classList.add("oculto");
  el("cuestionarioResumen").classList.remove("oculto");
  const lista = el("cuestionarioLista");
  lista.innerHTML = "";
  armarResumen().forEach(linea => lista.appendChild(crear("li", "", linea)));
}

function cerrar() {
  el("modalCuestionario").classList.add("oculto");
}

function saltar() {
  if (!leerPerfil()) {
    guardarPerfil({ omitido: true });
  }
  cerrar();
}

export function abrirCuestionario() {
  indice = 0;
  respuestas = { ...(leerPerfil() || {}) };
  delete respuestas.omitido;
  delete respuestas.completado;
  el("cuestionarioPreguntas").classList.remove("oculto");
  el("cuestionarioResumen").classList.add("oculto");
  el("modalCuestionario").classList.remove("oculto");
  mostrarPregunta();
}

el("btnCuestionarioContinuar").addEventListener("click", avanzar);
el("btnCuestionarioAtras").addEventListener("click", () => {
  indice = Math.max(0, indice - 1);
  mostrarPregunta();
});
el("btnCuestionarioSaltar").addEventListener("click", saltar);
el("btnCuestionarioListo").addEventListener("click", cerrar);
el("btnCuestionario").addEventListener("click", abrirCuestionario);

const esperarComoMaximo = milisegundos => new Promise(resolver => setTimeout(resolver, milisegundos));

Promise.race([preferenciasListas, esperarComoMaximo(5000)]).then(() => {
  if (!leerPerfil()) {
    abrirCuestionario();
  }
});
