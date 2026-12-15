// GEORECON 2.0 - Boton "Ruta finalizada" del asociado.
// El estado vive en la propia fila de asignaciones_diarias (columna
// "finalizada") -- el panel de Supervision la lee para avisarle al
// administrador, sin necesidad de una tabla de notificaciones aparte.
//
// Depende de globals definidos en asociado.js (sb, $, asignacionActualId,
// numeroEmpleadoActual) y en visita.js (META_VISITAS_DIARIAS) -- mismo
// patron de scripts clasicos compartiendo scope que ya usa visita.js.

const modalFinalizar = $("#modal-finalizar");
const btnFinalizarRuta = $("#btn-finalizar-ruta");
const badgeFinalizada = $("#badge-finalizada");

// Textos segun el tipo de asignacion -- "Ruta finalizada" solo tiene
// sentido para cambaceo; modulo/operadora no caminan una ruta.
const ETIQUETAS_FINALIZAR = {
  cambaceo: {
    boton: "Ruta finalizada",
    badge: "Esta ruta ya quedo marcada como finalizada hoy.",
    modalTitulo: "Finalizar ruta",
  },
  modulo: {
    boton: "Modulo finalizado",
    badge: "Este modulo ya quedo marcado como finalizado hoy.",
    modalTitulo: "Finalizar modulo",
  },
  operadora: {
    boton: "Operadora finalizada",
    badge: "Esta operadora ya quedo marcada como finalizada hoy.",
    modalTitulo: "Finalizar operadora",
  },
};

function etiquetasFinalizarActuales() {
  return ETIQUETAS_FINALIZAR[tipoAsignacionActual] || ETIQUETAS_FINALIZAR.cambaceo;
}

// Numero de visitas que llevaba el asociado cuando se abrio el modal -- se
// usa solo para decidir si el comentario es obligatorio en el navegador; el
// numero que de verdad se guarda lo vuelve a calcular el servidor.
let visitasParaFinalizar = 0;

function marcarRutaComoFinalizadaEnUI() {
  btnFinalizarRuta.style.display = "none";
  $("#btn-registrar-visita").style.display = "none";
  badgeFinalizada.style.display = "block";
  badgeFinalizada.textContent = etiquetasFinalizarActuales().badge;
}

function restablecerBotonFinalizar() {
  btnFinalizarRuta.style.display = "block";
  btnFinalizarRuta.textContent = etiquetasFinalizarActuales().boton;
  $("#btn-registrar-visita").style.display = "block";
  badgeFinalizada.style.display = "none";
}

function cerrarModalFinalizar() {
  modalFinalizar.style.display = "none";
}

btnFinalizarRuta.addEventListener("click", abrirModalFinalizar);
$("#btn-cancelar-finalizar").addEventListener("click", cerrarModalFinalizar);
$("#btn-confirmar-finalizar").addEventListener("click", confirmarFinalizarRuta);

async function abrirModalFinalizar() {
  if (!asignacionActualId) {
    alert("No se reconoce tu asignacion actual, vuelve a buscarla.");
    return;
  }

  $("#titulo-modal-finalizar").textContent = etiquetasFinalizarActuales().modalTitulo;
  $("#comentario-finalizar").value = "";
  $("#error-finalizar").textContent = "";
  const mensaje = $("#mensaje-finalizar");
  mensaje.className = "";
  mensaje.textContent = "Calculando tus visitas de hoy...";
  modalFinalizar.style.display = "flex";

  const { data, error } = await sb.rpc("contar_visitas_hoy", { p_numero_empleado: numeroEmpleadoActual });
  visitasParaFinalizar = error || data == null ? 0 : data;

  const label = $("#label-comentario-finalizar");
  if (visitasParaFinalizar < META_VISITAS_DIARIAS) {
    mensaje.className = "aviso";
    mensaje.textContent = `¿Seguro que quieres finalizar tu actividad de hoy? Solo llevas ${visitasParaFinalizar} reportes de visita de los ${META_VISITAS_DIARIAS} o más disponibles.`;
    label.textContent = "Cuentale al administrador que paso (obligatorio)";
  } else {
    mensaje.className = "ok";
    mensaje.textContent = `Completaste ${visitasParaFinalizar} visitas de tu meta de ${META_VISITAS_DIARIAS}. ¿Confirmas que quieres finalizar tu actividad de hoy?`;
    label.textContent = "Comentarios (opcional)";
  }
}

async function confirmarFinalizarRuta() {
  const comentario = $("#comentario-finalizar").value.trim();
  const errorBox = $("#error-finalizar");
  errorBox.textContent = "";

  if (visitasParaFinalizar < META_VISITAS_DIARIAS && !comentario) {
    errorBox.textContent = "Como no completaste tu meta del dia, cuentale al administrador que paso.";
    return;
  }

  const btn = $("#btn-confirmar-finalizar");
  btn.disabled = true;

  const { error } = await sb.rpc("finalizar_ruta", {
    p_asignacion_id: asignacionActualId,
    p_comentario: comentario || null,
  });

  btn.disabled = false;

  if (error) {
    errorBox.textContent = "No se pudo finalizar: " + error.message;
    return;
  }

  cerrarModalFinalizar();
  marcarRutaComoFinalizadaEnUI();
}
