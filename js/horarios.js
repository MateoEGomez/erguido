import { claveDia } from "./objetivo.js";
import { PROBLEMAS } from "./postura.js";

export const DIAS_PATRON = 30;

const INICIO_DEL_DIA = 5;
const SEGUNDOS_POR_HORA_MINIMOS = 600;
const SEGUNDOS_POR_TRAMO_MINIMOS = 1800;
const DIAS_MINIMOS = 3;
const DIFERENCIA_MINIMA = 10;
const AUMENTO_MINIMO = 5;

function porcentaje(parte, total) {
  return total ? Math.round((parte / total) * 100) : 0;
}

function horaDelOrden(orden) {
  return (orden + INICIO_DEL_DIA) % 24;
}

function nombrarHora(hora) {
  return hora === 1 ? "la 1 h" : `las ${hora} h`;
}

function tramoVacio() {
  return { activos: 0, bien: 0, problemas: {}, dias: new Set() };
}

function sumar(destino, origen) {
  destino.activos += origen.activos;
  destino.bien += origen.bien;
  for (const [clave, segundos] of Object.entries(origen.problemas)) {
    destino.problemas[clave] = (destino.problemas[clave] || 0) + segundos;
  }
  origen.dias.forEach(dia => destino.dias.add(dia));
}

function agruparPorHora(sesiones) {
  const horas = Array.from({ length: 24 }, (_, orden) => ({ hora: horaDelOrden(orden), ...tramoVacio() }));
  for (const sesion of sesiones) {
    const dia = claveDia(sesion.iniciada_en);
    for (const [hora, datos] of Object.entries(sesion.por_hora || {})) {
      const destino = horas.find(h => h.hora === Number(hora));
      if (destino && datos.activos) {
        sumar(destino, { activos: datos.activos, bien: datos.bien || 0, problemas: datos.problemas || {}, dias: new Set([dia]) });
      }
    }
  }
  return horas;
}

function alcanza(tramo) {
  return tramo.activos >= SEGUNDOS_POR_TRAMO_MINIMOS && tramo.dias.size >= DIAS_MINIMOS;
}

function buscarCorte(horas) {
  let mejor = null;
  for (let i = 1; i < horas.length; i++) {
    if (!horas[i].activos) {
      continue;
    }
    const antes = tramoVacio();
    const despues = tramoVacio();
    horas.slice(0, i).forEach(hora => sumar(antes, hora));
    horas.slice(i).forEach(hora => sumar(despues, hora));
    if (!alcanza(antes) || !alcanza(despues)) {
      continue;
    }
    const diferencia = despues.bien / despues.activos - antes.bien / antes.activos;
    const peso = Math.abs(diferencia) * Math.sqrt(antes.activos * despues.activos);
    if (!mejor || peso > mejor.peso) {
      mejor = { hora: horas[i].hora, antes, despues, peso };
    }
  }
  return mejor;
}

function problemaQueCrece(mejorTramo, peorTramo) {
  const cambios = Object.keys(PROBLEMAS).map(clave => {
    const menor = porcentaje(mejorTramo.problemas[clave] || 0, mejorTramo.activos);
    const mayor = porcentaje(peorTramo.problemas[clave] || 0, peorTramo.activos);
    return { clave, menor, mayor, aumento: mayor - menor };
  }).sort((a, b) => b.aumento - a.aumento);
  return cambios[0].aumento >= AUMENTO_MINIMO ? cambios[0] : null;
}

function describir(horas) {
  if (!horas.some(hora => hora.activos)) {
    return { tipo: "", texto: "Todavía no hay datos por horario: se guardan a partir de tus próximas sesiones." };
  }
  const corte = buscarCorte(horas);
  if (!corte) {
    return { tipo: "", texto: "Todavía faltan datos para encontrar un patrón. Usá Erguido al menos 3 días, en distintos horarios." };
  }
  const antes = porcentaje(corte.antes.bien, corte.antes.activos);
  const despues = porcentaje(corte.despues.bien, corte.despues.activos);
  const diferencia = despues - antes;
  if (Math.abs(diferencia) < DIFERENCIA_MINIMA) {
    return { tipo: "bien", texto: "Tu postura es pareja durante el día: no hay un horario en el que empeore claramente." };
  }
  const empeora = diferencia < 0;
  const problema = empeora ? problemaQueCrece(corte.antes, corte.despues) : problemaQueCrece(corte.despues, corte.antes);
  const detalle = problema
    ? ` Lo que más aparece ${empeora ? "desde" : "antes de"} esa hora es "${PROBLEMAS[problema.clave].titulo}": ${problema.mayor}% del tiempo, contra ${problema.menor}% en el resto del día.`
    : "";
  return empeora
    ? { tipo: "aviso", texto: `Tu postura empeora a partir de ${nombrarHora(corte.hora)}: pasa de ${antes}% a ${despues}%.${detalle} Probá hacer una pausa activa cerca de esa hora y volver a acomodarte.` }
    : { tipo: "aviso", texto: `Te cuesta más al principio del día: antes de ${nombrarHora(corte.hora)} tenés ${antes}% y después ${despues}%.${detalle} Acomodá tu puesto antes de arrancar.` };
}

export function analizarHorarios(sesiones) {
  const horas = agruparPorHora(sesiones);
  const primera = horas.findIndex(hora => hora.activos);
  const ultima = horas.findLastIndex(hora => hora.activos);
  const visibles = primera < 0 ? [] : horas.slice(primera, ultima + 1).map(hora => ({
    hora: hora.hora,
    activos: hora.activos,
    valor: hora.activos ? porcentaje(hora.bien, hora.activos) : null,
    suficiente: hora.activos >= SEGUNDOS_POR_HORA_MINIMOS
  }));
  return { horas: visibles, ...describir(horas) };
}
