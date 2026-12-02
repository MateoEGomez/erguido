export function soportaFlotante() {
  return "documentPictureInPicture" in window;
}

export async function abrirFlotante(elementos, alCerrar) {
  const ventana = await window.documentPictureInPicture.requestWindow({ width: 320, height: 340 });
  const doc = ventana.document;

  const estilos = doc.createElement("link");
  estilos.rel = "stylesheet";
  estilos.href = new URL("flotante.css", window.location.href).href;
  doc.head.appendChild(estilos);
  doc.title = "Erguido";

  doc.body.innerHTML = `
    <div class="flot gris">
      <div class="flot-video"></div>
      <div class="flot-info">
        <strong class="flot-titulo"></strong>
        <span class="flot-detalle"></span>
        <div class="flot-datos">
          <span class="flot-puntaje"></span>
          <span class="flot-distancia"></span>
        </div>
      </div>
    </div>`;

  const contenedor = doc.querySelector(".flot-video");
  const origen = elementos[0].parentElement;
  const referencia = elementos[elementos.length - 1].nextSibling;
  elementos.forEach(elemento => contenedor.appendChild(elemento));
  const video = elementos.find(elemento => elemento.tagName === "VIDEO");
  video?.play();

  ventana.addEventListener("pagehide", () => {
    elementos.forEach(elemento => origen.insertBefore(elemento, referencia));
    video?.play().catch(() => {});
    alCerrar();
  });

  const raiz = doc.querySelector(".flot");
  const titulo = doc.querySelector(".flot-titulo");
  const detalle = doc.querySelector(".flot-detalle");
  const puntaje = doc.querySelector(".flot-puntaje");
  const distancia = doc.querySelector(".flot-distancia");

  return {
    ventana,
    actualizar(info) {
      raiz.className = `flot ${info.color}${info.alerta ? " alerta" : ""}`;
      titulo.textContent = info.titulo;
      detalle.textContent = info.detalle;
      puntaje.textContent = info.puntaje;
      distancia.textContent = info.distancia;
    },
    cerrar() {
      ventana.close();
    }
  };
}
