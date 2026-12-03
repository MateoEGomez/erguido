const CAMINATA = [
  { nombre: "Levantate y caminá", descripcion: "Caminá por tu casa u oficina, buscá un vaso de agua o subí una escalera. Te aviso con un sonido cuando sea hora de volver.", segundos: 180, tipo: "caminata" }
];

const MOVIMIENTO_SENTADO = [
  { nombre: "Marcha sentado", descripcion: "Sentado derecho, levantá una rodilla y después la otra, como si caminaras. Si podés, sumá el balanceo de los brazos.", segundos: 60, tipo: "movimiento" },
  { nombre: "Bombeo de tobillos", descripcion: "Con los pies apoyados, subí las puntas y después los talones, alternando a buen ritmo.", segundos: 60, tipo: "movimiento" },
  { nombre: "Brazos arriba", descripcion: "Subí los brazos estirados por encima de la cabeza y bajalos despacio. Respirá hondo en cada subida.", segundos: 60, tipo: "movimiento" }
];

const ESTIRAMIENTOS = [
  { nombre: "Rotación de cuello", descripcion: "Girá la cabeza lento hacia un lado y al otro, sin forzar.", segundos: 30 },
  { nombre: "Inclinación de cuello", descripcion: "Llevá una oreja hacia el hombro, sin levantarlo, y después hacia el otro lado.", segundos: 30 },
  { nombre: "Círculos de hombros", descripcion: "Hacé círculos grandes con los hombros: arriba, atrás y abajo.", segundos: 30 },
  { nombre: "Apertura de pecho", descripcion: "Entrelazá las manos detrás de la espalda y abrí el pecho.", segundos: 30 }
];

export function armarRutina(tipoPausa) {
  return [...(tipoPausa === "sentado" ? MOVIMIENTO_SENTADO : CAMINATA), ...ESTIRAMIENTOS];
}
