const NARIZ = 0;
const OJO_IZQ = 2;
const OJO_DER = 5;
const OREJA_IZQ = 7;
const OREJA_DER = 8;
const HOMBRO_IZQ = 11;
const HOMBRO_DER = 12;
const MUNECA_IZQ = 15;
const MUNECA_DER = 16;
const ALTURA_MANO = 0.35;
const MARGEN_CUADRO = 0.03;
const HOMBROS_CONFIABLES = 0.9;
const GRADOS_HOMBROS = 7;
const MAXIMO_RUIDO_HOMBROS = 2.5;

const DISTANCIA_OJOS_CM = 6.3;
const CAMPO_VISION_GRADOS = 62;

export function estimarDistancia(puntos, ancho, alto) {
  const ojoIzq = puntos[OJO_IZQ];
  const ojoDer = puntos[OJO_DER];
  if ((ojoIzq.visibility ?? 1) < 0.5 || (ojoDer.visibility ?? 1) < 0.5) {
    return null;
  }
  const separacionPx = Math.hypot((ojoIzq.x - ojoDer.x) * ancho, (ojoIzq.y - ojoDer.y) * alto);
  if (separacionPx < 1) {
    return null;
  }
  const focalPx = (ancho / 2) / Math.tan((CAMPO_VISION_GRADOS / 2) * Math.PI / 180);
  return (DISTANCIA_OJOS_CM * focalPx) / separacionPx;
}

const IRIS_IZQ = 468;
const IRIS_DER = 473;

export function estimarDistanciaCara(puntosCara, ancho, alto) {
  const izq = puntosCara[IRIS_IZQ];
  const der = puntosCara[IRIS_DER];
  if (!izq || !der) {
    return null;
  }
  const separacionPx = Math.hypot(
    (izq.x - der.x) * ancho,
    (izq.y - der.y) * alto,
    (izq.z - der.z) * ancho
  );
  if (separacionPx < 1) {
    return null;
  }
  const focalPx = (ancho / 2) / Math.tan((CAMPO_VISION_GRADOS / 2) * Math.PI / 180);
  return (DISTANCIA_OJOS_CM * focalPx) / separacionPx;
}

export const PROBLEMAS = {
  encorvado: {
    titulo: "Encorvado / cabeza adelantada",
    consejo: "Llevá los hombros hacia atrás y estirá la nuca"
  },
  cerca: {
    titulo: "Muy cerca de la pantalla",
    consejo: "Alejate de la pantalla: lo recomendado es un brazo de distancia"
  },
  hombros: {
    titulo: "Hombros desnivelados",
    consejo: "Apoyá bien la espalda y nivelá los hombros"
  },
  cabeza: {
    titulo: "Cabeza inclinada",
    consejo: "Enderezá la cabeza, mirá al frente"
  }
};

function punto(puntos, indice, ancho, alto) {
  const p = puntos[indice];
  return { x: p.x * ancho, y: p.y * alto, visible: p.visibility ?? 1 };
}

function distancia(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function medio(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function inclinacion(a, b) {
  const izquierdo = a.x < b.x ? a : b;
  const derecho = a.x < b.x ? b : a;
  return Math.atan2(derecho.y - izquierdo.y, derecho.x - izquierdo.x) * 180 / Math.PI;
}

function dentroDelCuadro(p) {
  return p.x > MARGEN_CUADRO && p.x < 1 - MARGEN_CUADRO && p.y < 1 - MARGEN_CUADRO;
}

export function hombrosConfiables(metricas) {
  return metricas.hombrosEnCuadro >= HOMBROS_CONFIABLES;
}

export function mediana(valores) {
  const ordenados = [...valores].sort((a, b) => a - b);
  const mitad = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 ? ordenados[mitad] : (ordenados[mitad - 1] + ordenados[mitad]) / 2;
}

export function calcularBase(muestras) {
  const base = promediar(muestras);
  const inclinaciones = muestras.map(m => m.incHombros);
  base.incHombros = mediana(inclinaciones);
  base.ruidoHombros = Math.min(MAXIMO_RUIDO_HOMBROS, mediana(inclinaciones.map(valor => Math.abs(valor - base.incHombros))) * 1.5);
  return base;
}

export function calcularMetricas(puntos, ancho, alto) {
  const hombroIzq = punto(puntos, HOMBRO_IZQ, ancho, alto);
  const hombroDer = punto(puntos, HOMBRO_DER, ancho, alto);
  const orejaIzq = punto(puntos, OREJA_IZQ, ancho, alto);
  const orejaDer = punto(puntos, OREJA_DER, ancho, alto);
  const nariz = punto(puntos, NARIZ, ancho, alto);

  if (hombroIzq.visible < 0.5 || hombroDer.visible < 0.5 || nariz.visible < 0.5) {
    return null;
  }

  const anchoHombros = distancia(hombroIzq, hombroDer);
  if (anchoHombros < 20) {
    return null;
  }

  const distanciaCm = estimarDistancia(puntos, ancho, alto);
  if (distanciaCm === null) {
    return null;
  }

  const centroHombros = medio(hombroIzq, hombroDer);
  const centroOrejas = medio(orejaIzq, orejaDer);

  return {
    distanciaCm,
    anchoHombros,
    cuello: (centroHombros.y - centroOrejas.y) / anchoHombros,
    nariz: (centroHombros.y - nariz.y) / anchoHombros,
    giro: (nariz.x - centroOrejas.x) / anchoHombros,
    incHombros: inclinacion(hombroIzq, hombroDer),
    hombrosEnCuadro: dentroDelCuadro(puntos[HOMBRO_IZQ]) && dentroDelCuadro(puntos[HOMBRO_DER]) ? 1 : 0,
    incCabeza: inclinacion(orejaIzq, orejaDer)
  };
}

export function suavizar(anterior, nuevo, factor = 0.3) {
  if (!anterior) {
    return { ...nuevo };
  }
  const resultado = {};
  for (const clave in nuevo) {
    resultado[clave] = anterior[clave] + (nuevo[clave] - anterior[clave]) * factor;
  }
  return resultado;
}

export function promediar(muestras) {
  const resultado = {};
  for (const clave in muestras[0]) {
    resultado[clave] = muestras.reduce((suma, m) => suma + m[clave], 0) / muestras.length;
  }
  return resultado;
}

export function evaluar(actual, base, sensibilidad, distanciaMinima, anteriores = []) {
  const problemas = [];

  const caidaCuello = actual.cuello < base.cuello * (1 - 0.15 / sensibilidad);
  const caidaNariz = actual.nariz < base.nariz * (1 - 0.18 / sensibilidad);
  if (caidaCuello || caidaNariz) {
    problemas.push("encorvado");
  }

  const masGrandeQueBase = actual.anchoHombros > base.anchoHombros * (1 + 0.18 / sensibilidad);
  const limiteDistancia = anteriores.includes("cerca") ? distanciaMinima + 3 : distanciaMinima;
  const debajoDelMinimo = distanciaMinima > 0 && actual.distanciaCm < limiteDistancia;
  if (masGrandeQueBase || debajoDelMinimo) {
    problemas.push("cerca");
  }

  const limiteHombros = (GRADOS_HOMBROS / sensibilidad + base.ruidoHombros) * (anteriores.includes("hombros") ? 0.75 : 1);
  if (hombrosConfiables(actual) && hombrosConfiables(base) && Math.abs(actual.incHombros - base.incHombros) > limiteHombros) {
    problemas.push("hombros");
  }

  if (Math.abs(actual.incCabeza - base.incCabeza) > 11 / sensibilidad) {
    problemas.push("cabeza");
  }

  return problemas;
}

export function manoLevantada(puntos, ancho, alto) {
  const hombroIzq = punto(puntos, HOMBRO_IZQ, ancho, alto);
  const hombroDer = punto(puntos, HOMBRO_DER, ancho, alto);
  if (hombroIzq.visible < 0.5 || hombroDer.visible < 0.5) {
    return false;
  }
  const nariz = punto(puntos, NARIZ, ancho, alto);
  const anchoHombros = distancia(hombroIzq, hombroDer);
  const limiteHombros = Math.min(hombroIzq.y, hombroDer.y) - anchoHombros * ALTURA_MANO;
  const limite = nariz.visible >= 0.5 ? Math.min(limiteHombros, nariz.y) : limiteHombros;
  return [MUNECA_IZQ, MUNECA_DER].some(indice => {
    const muneca = punto(puntos, indice, ancho, alto);
    return muneca.visible >= 0.5 && muneca.y < limite;
  });
}
