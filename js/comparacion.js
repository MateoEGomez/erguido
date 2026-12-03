const NIVELES = { mal: 0, mejorable: 1, bien: 2 };
const NOMBRES = {
  "Monitor": "el monitor",
  "Silla": "la silla",
  "Teclado y mouse": "el teclado y el mouse",
  "Iluminación": "la iluminación",
  "Escritorio": "el escritorio",
  "Postura": "tu postura"
};

export function estadosPorElemento(elementos) {
  const estados = {};
  for (const { elemento, estado } of elementos || []) {
    const anterior = estados[elemento];
    if (!(anterior in NIVELES) || NIVELES[estado] < NIVELES[anterior]) {
      estados[elemento] = estado;
    }
  }
  return estados;
}

function estadoDe(analisis, elemento) {
  const estado = analisis.elementos[elemento];
  return estado in NIVELES ? estado : "no se ve";
}

function tieneDetalle(analisis) {
  return Object.keys(NOMBRES).some(elemento => estadoDe(analisis, elemento) !== "no se ve");
}

function unir(nombres) {
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : nombres[0];
}

function describir(filas) {
  const comparables = filas.filter(fila => fila.cambio !== null);
  if (!comparables.length) {
    return "Las dos fotos muestran cosas distintas, así que no se pueden comparar. Probá sacar la próxima desde el mismo lugar.";
  }
  const mejores = comparables.filter(fila => fila.cambio > 0);
  const peores = comparables.filter(fila => fila.cambio < 0);
  const partes = [];
  if (mejores.length) {
    partes.push(`Mejoraste ${mejores.length} de ${comparables.length} ${comparables.length === 1 ? "cosa" : "cosas"} desde el análisis anterior.`);
  } else if (!peores.length) {
    partes.push("Tu puesto sigue igual que en el análisis anterior.");
  }
  const pendiente = filas
    .filter(fila => fila.ahora === "mal" || fila.ahora === "mejorable")
    .sort((a, b) => NIVELES[a.ahora] - NIVELES[b.ahora])[0];
  if (peores.length === 1 && peores[0] === pendiente) {
    partes.push(`Empeoró: ${NOMBRES[pendiente.elemento]}, y es lo próximo para corregir.`);
    return partes.join(" ");
  }
  if (peores.length) {
    partes.push(`${peores.length === 1 ? "Empeoró" : "Empeoraron"}: ${unir(peores.map(fila => NOMBRES[fila.elemento]))}.`);
  }
  partes.push(pendiente ? `Lo próximo: ${NOMBRES[pendiente.elemento]}.` : "No quedó nada para corregir en lo que se ve.");
  return partes.join(" ");
}

export function compararEscritorio(analisis) {
  const [ahora, antes] = analisis.filter(item => item.elementos && tieneDetalle(item));
  if (!antes) {
    return {
      filas: [],
      texto: ahora
        ? "Con un análisis más vas a poder ver qué cambió en tu puesto."
        : "Con tus próximos dos análisis vas a poder ver qué cambió en tu puesto."
    };
  }
  const filas = Object.keys(NOMBRES)
    .map(elemento => {
      const previo = estadoDe(antes, elemento);
      const actual = estadoDe(ahora, elemento);
      const cambio = previo in NIVELES && actual in NIVELES ? NIVELES[actual] - NIVELES[previo] : null;
      return { elemento, antes: previo, ahora: actual, cambio };
    })
    .filter(fila => fila.antes !== "no se ve" || fila.ahora !== "no se ve");
  return { antes, ahora, filas, texto: describir(filas) };
}
