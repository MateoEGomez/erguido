const NARIZ = 0;
const HOMBROS = [11, 12];
const CODOS = [13, 14];
const MUNECAS = [15, 16];
const VISIBLE = 0.3;
const SUAVIZADO = 0.5;

const GIRO_CUELLO = 0.13;
const GRADOS_INCLINACION = 13;
const HOMBROS_ARRIBA = 0.87;
const HOMBROS_ABAJO = 0.94;
const CODO_ARRIBA = 0.2;

const CAMINATA = [
  { nombre: "Levantate y caminá", descripcion: "Caminá por tu casa u oficina, buscá un vaso de agua o subí una escalera. Te aviso con un sonido cuando sea hora de volver.", segundos: 180, tipo: "caminata" }
];

const MOVIMIENTO_SENTADO = [
  { nombre: "Marcha sentado", descripcion: "Sentado derecho, levantá una rodilla y después la otra, como si caminaras. Si podés, sumá el balanceo de los brazos.", segundos: 60, tipo: "movimiento" },
  { nombre: "Bombeo de tobillos", descripcion: "Con los pies apoyados, subí las puntas y después los talones, alternando a buen ritmo.", segundos: 60, tipo: "movimiento" },
  { nombre: "Brazos arriba", descripcion: "Subí los brazos estirados por encima de la cabeza y bajalos despacio. Respirá hondo en cada subida.", segundos: 60, tipo: "movimiento", control: "brazos", meta: 8 }
];

const ESTIRAMIENTOS = [
  { nombre: "Rotación de cuello", descripcion: "Girá la cabeza lento hacia un lado y al otro, sin forzar.", segundos: 30, control: "rotacion", meta: 4 },
  { nombre: "Inclinación de cuello", descripcion: "Llevá una oreja hacia el hombro, sin levantarlo, y después hacia el otro lado.", segundos: 30, control: "inclinacion", meta: 4 },
  { nombre: "Círculos de hombros", descripcion: "Hacé círculos grandes con los hombros: arriba, atrás y abajo.", segundos: 30, control: "hombros", meta: 5 },
  { nombre: "Apertura de pecho", descripcion: "Entrelazá las manos detrás de la espalda y abrí el pecho.", segundos: 30 }
];

export function armarRutina(tipoPausa) {
  return [...(tipoPausa === "sentado" ? MOVIMIENTO_SENTADO : CAMINATA), ...ESTIRAMIENTOS];
}

function porLados(medir, umbral, verbo) {
  let filtrado = null;
  let ultimo = null;
  let cambios = 0;
  return datos => {
    const valor = medir(datos);
    filtrado = filtrado === null ? valor : filtrado + (valor - filtrado) * SUAVIZADO;
    const lado = filtrado > umbral ? "izquierda" : filtrado < -umbral ? "derecha" : null;
    if (lado && lado !== ultimo) {
      ultimo = lado;
      cambios++;
    }
    const siguiente = ultimo === "izquierda" ? "derecha" : "izquierda";
    return { repeticiones: Math.floor(cambios / 2), pista: `${verbo} hacia tu ${siguiente}` };
  };
}

function porHombros() {
  let filtrado = null;
  let referencia = 0;
  let arriba = false;
  let repeticiones = 0;
  return ({ metricas }) => {
    filtrado = filtrado === null ? metricas.cuello : filtrado + (metricas.cuello - filtrado) * SUAVIZADO;
    referencia = Math.max(referencia, filtrado);
    if (!arriba && filtrado < referencia * HOMBROS_ARRIBA) {
      arriba = true;
    } else if (arriba && filtrado > referencia * HOMBROS_ABAJO) {
      arriba = false;
      repeticiones++;
    }
    return { repeticiones, pista: arriba ? "Ahora llevalos atrás y abajo" : "Subí los hombros hacia las orejas" };
  };
}

function porBrazos() {
  let arriba = false;
  let repeticiones = 0;
  return ({ puntos, metricas, ancho, alto }) => {
    const altura = indice => puntos[indice].y * alto;
    const seVe = indice => (puntos[indice].visibility ?? 1) >= VISIBLE;
    const margen = metricas.anchoHombros * CODO_ARRIBA;
    const subidos = [0, 1].every(lado =>
      (seVe(CODOS[lado]) && altura(CODOS[lado]) < altura(HOMBROS[lado]) - margen)
      || (seVe(MUNECAS[lado]) && altura(MUNECAS[lado]) < altura(NARIZ)));
    const bajados = [0, 1].every(lado => altura(CODOS[lado]) > altura(HOMBROS[lado]) && altura(MUNECAS[lado]) > altura(NARIZ));
    if (!arriba && subidos) {
      arriba = true;
    } else if (arriba && bajados) {
      arriba = false;
      repeticiones++;
    }
    return { repeticiones, pista: arriba ? "Ahora bajalos despacio" : "Subí los dos brazos" };
  };
}

const CONTROLES = {
  rotacion: base => porLados(({ metricas }) => metricas.giro - base.giro, GIRO_CUELLO, "Girá la cabeza"),
  inclinacion: base => porLados(
    ({ metricas }) => (metricas.incCabeza - metricas.incHombros) - (base.incCabeza - base.incHombros),
    GRADOS_INCLINACION,
    "Incliná la cabeza"
  ),
  hombros: porHombros,
  brazos: porBrazos
};

export function crearContador(ejercicio, base) {
  return ejercicio.control && base ? CONTROLES[ejercicio.control](base) : null;
}
