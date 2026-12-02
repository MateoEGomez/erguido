import { PROVEEDORES, proveedorActual, elegirProveedor, datosProveedor, describir, configurarClave } from "./coach.js";

const el = id => document.getElementById(id);
const selector = el("proveedorIA");
const entrada = el("claveIA");
const boton = el("btnGuardarClave");
const ayuda = el("ayudaIA");
const estadoIA = el("estadoIA");

function mostrarEstado(texto, tipo = "") {
  estadoIA.className = `estado-ia ${tipo}`.trim();
  estadoIA.textContent = texto;
}

function actualizarPanel() {
  const proveedor = selector.value;
  const datos = datosProveedor(proveedor);
  entrada.value = "";
  entrada.placeholder = datos.clave ? "API key guardada ✓" : PROVEEDORES[proveedor].placeholder;
  ayuda.textContent = PROVEEDORES[proveedor].ayuda;
  mostrarEstado(describir(proveedor), datos.plan ? "ok" : "");
}

async function guardar() {
  const proveedor = selector.value;
  const clave = entrada.value.trim();
  if (!clave) {
    mostrarEstado("Pegá tu API key antes de guardar.", "error");
    return;
  }
  boton.disabled = true;
  mostrarEstado("Verificando la key y detectando si es gratuita o paga...");
  try {
    const descripcion = await configurarClave(proveedor, clave);
    entrada.value = "";
    entrada.placeholder = "API key guardada ✓";
    mostrarEstado(descripcion, "ok");
  } catch (error) {
    mostrarEstado(error.message, "error");
  } finally {
    boton.disabled = false;
  }
}

selector.value = proveedorActual();
actualizarPanel();

selector.addEventListener("change", () => {
  elegirProveedor(selector.value);
  actualizarPanel();
});
boton.addEventListener("click", guardar);
entrada.addEventListener("keydown", evento => {
  if (evento.key === "Enter") {
    guardar();
  }
});
