import { alCambiarUsuario } from "./datos.js";

const aviso = document.getElementById("avisoCuenta");

function crearEnlace(texto) {
  const enlace = document.createElement("a");
  enlace.href = "#progreso";
  enlace.dataset.ir = "progreso";
  enlace.textContent = texto;
  return enlace;
}

alCambiarUsuario((usuario, info) => {
  if (info && !info.disponible) {
    aviso.classList.add("oculto");
    return;
  }
  aviso.innerHTML = "";
  aviso.classList.remove("oculto");
  if (usuario) {
    aviso.className = "aviso-cuenta conectado";
    aviso.append(`Tu progreso se guarda automáticamente como ${usuario.email}. `, crearEnlace("Ver mi progreso →"));
  } else {
    aviso.className = "aviso-cuenta";
    aviso.append("Tu progreso no se está guardando. ", crearEnlace("Iniciá sesión para seguir tu mejora →"));
  }
});
