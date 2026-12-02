export const DIAS_RACHA = 365;
export const MINUTOS_MINIMOS = 10;

const DIAS_SEMANA = 7;

export function claveDia(fecha) {
  const d = new Date(fecha);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function metaDiaria() {
  return Number(document.getElementById("objetivo").value);
}

function sumarPorDia(sesiones) {
  const dias = {};
  for (const sesion of sesiones) {
    const clave = claveDia(sesion.iniciada_en);
    dias[clave] = dias[clave] || { activos: 0, bien: 0 };
    dias[clave].activos += sesion.segundos_activos;
    dias[clave].bien += sesion.segundos_bien;
  }
  return dias;
}

function evaluarDia(fecha, datos, meta) {
  const activos = datos?.activos || 0;
  const valor = activos ? Math.round((datos.bien / activos) * 100) : null;
  const cuenta = activos >= MINUTOS_MINIMOS * 60;
  return { fecha, activos, valor, cuenta, cumplido: cuenta && valor >= meta };
}

export function calcularObjetivo(sesiones, meta, ahora = new Date()) {
  const porDia = sumarPorDia(sesiones);
  const dias = [];
  for (let i = 0; i < DIAS_RACHA; i++) {
    const fecha = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - i);
    dias.push(evaluarDia(fecha, porDia[claveDia(fecha)], meta));
  }

  const hoy = dias[0];
  let racha = hoy.cumplido ? 1 : 0;
  for (const dia of dias.slice(1)) {
    const finDeSemana = dia.fecha.getDay() === 0 || dia.fecha.getDay() === 6;
    if (dia.cumplido) {
      racha++;
    } else if (dia.cuenta || !finDeSemana) {
      break;
    }
  }
  return { meta, hoy, racha, semana: dias.slice(0, DIAS_SEMANA).reverse() };
}

export function textoRacha(racha) {
  return `${racha} ${racha === 1 ? "día" : "días"}`;
}

export function describirHoy({ meta, hoy }) {
  if (hoy.valor === null) {
    return "Todavía no hay sesiones guardadas hoy.";
  }
  if (!hoy.cuenta) {
    const faltan = Math.ceil((MINUTOS_MINIMOS * 60 - hoy.activos) / 60);
    return `Hoy vas ${hoy.valor}%. ${faltan === 1 ? "Falta 1 minuto" : `Faltan ${faltan} minutos`} de uso para que el día cuente.`;
  }
  if (hoy.cumplido) {
    return `¡Objetivo cumplido! Hoy vas ${hoy.valor}% y la meta es ${meta}%.`;
  }
  const puntos = meta - hoy.valor;
  return `Hoy vas ${hoy.valor}%. ${puntos === 1 ? "Te falta 1 punto" : `Te faltan ${puntos} puntos`} para llegar a ${meta}%.`;
}
