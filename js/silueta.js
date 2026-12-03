const OREJAS = [7, 8];
const HOMBROS = [11, 12];
const CLAVES = [...OREJAS, ...HOMBROS];

function medio(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function ordenar(a, b) {
  return a.x < b.x ? [a, b] : [b, a];
}

export function ubicarHombros(puntos, ancho, alto) {
  const [a, b] = HOMBROS.map(i => ({ x: puntos[i].x * ancho, y: puntos[i].y * alto }));
  return medio(a, b);
}

export function crearSilueta(cuadros, ancho, alto) {
  const promedio = {};
  for (const i of CLAVES) {
    promedio[i] = {
      x: cuadros.reduce((suma, puntos) => suma + puntos[i].x, 0) / cuadros.length * ancho,
      y: cuadros.reduce((suma, puntos) => suma + puntos[i].y, 0) / cuadros.length * alto
    };
  }
  const [hombroA, hombroB] = ordenar(promedio[11], promedio[12]);
  const [orejaA, orejaB] = ordenar(promedio[7], promedio[8]);
  const centro = medio(hombroA, hombroB);
  const anchoHombros = Math.hypot(hombroB.x - hombroA.x, hombroB.y - hombroA.y);
  const relativo = p => ({ x: (p.x - centro.x) / anchoHombros, y: (p.y - centro.y) / anchoHombros });

  return {
    anchoHombros,
    hombroA: relativo(hombroA),
    hombroB: relativo(hombroB),
    cabeza: relativo(medio(orejaA, orejaB)),
    radio: Math.hypot(orejaB.x - orejaA.x, orejaB.y - orejaA.y) / anchoHombros * 0.6,
    giro: Math.atan2(orejaB.y - orejaA.y, orejaB.x - orejaA.x)
  };
}

export function dibujarSilueta(ctx, silueta, ancla, { escala, escalaHombros }, { color, relleno, punteada }) {
  const ancho = silueta.anchoHombros * escala;
  const anchoTorso = silueta.anchoHombros * escalaHombros;
  const ubicar = p => [ancla.x + p.x * ancho, ancla.y + p.y * ancho];
  const ubicarHombro = (p, dx, dy) => [ancla.x + p.x * anchoTorso + dx * ancho, ancla.y + (p.y + dy) * ancho];
  const { hombroA, hombroB, cabeza, radio, giro } = silueta;
  const cuello = radio * 0.55;
  const baseCuello = cabeza.y + radio * 1.1;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = relleno;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.setLineDash(punteada ? [12, 8] : []);

  ctx.beginPath();
  ctx.ellipse(...ubicar(cabeza), radio * ancho, radio * 1.35 * ancho, giro, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(...ubicarHombro(hombroA, -0.2, 0.9));
  ctx.quadraticCurveTo(...ubicarHombro(hombroA, -0.2, -0.04), ...ubicarHombro(hombroA, 0.06, -0.1));
  ctx.quadraticCurveTo(...ubicar({ x: cabeza.x - cuello, y: hombroA.y - 0.16 }), ...ubicar({ x: cabeza.x - cuello, y: baseCuello }));
  ctx.moveTo(...ubicar({ x: cabeza.x + cuello, y: baseCuello }));
  ctx.quadraticCurveTo(...ubicar({ x: cabeza.x + cuello, y: hombroB.y - 0.16 }), ...ubicarHombro(hombroB, -0.06, -0.1));
  ctx.quadraticCurveTo(...ubicarHombro(hombroB, 0.2, -0.04), ...ubicarHombro(hombroB, 0.2, 0.9));
  ctx.stroke();
  ctx.restore();
}
