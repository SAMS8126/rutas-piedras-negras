// GEORECON 2.0 - Captura de membresia (titular + complementario) dentro
// del formulario de "Registrar visita". Vive en archivo aparte de
// visita.js por cohesion: todo lo de aqui gira sobre un mismo flujo --
// identificar al titular (INE), decidir si hay complementario, armar el
// numero de membresia por plantilla, y resaltar en rojo suave lo que
// todavia falta.
//
// Depende de globals de visita.js ($, valorRadio) y de asociado.js ($).

// ---------------------------------------------------------------------
// Numero de membresia por plantilla: 6902 + codigo (40-49) + 000 + 8 digitos
// unicos. El codigo se recuerda en este celular para no retecleaarlo cada
// visita (normalmente no cambia en el dia).
// ---------------------------------------------------------------------
const LLAVE_PREFIJO_MEMBRESIA = "georecon_membresia_prefijo";

function prellenarPrefijosMembresia() {
  const guardado = localStorage.getItem(LLAVE_PREFIJO_MEMBRESIA) || "43";
  $("#membresia-prefijo").value = guardado;
  $("#membresia2-prefijo").value = guardado;
  actualizarPreviaMembresia();
  actualizarPreviaMembresia2();
}

function actualizarPreviaMembresia() {
  const prefijo = $("#membresia-prefijo").value.trim();
  const consecutivo = $("#membresia-consecutivo").value.trim();
  const previa = $("#previa-membresia");

  if (prefijo.length === 2 && consecutivo.length === 8) {
    previa.textContent = `Numero completo: 6902${prefijo}000${consecutivo}`;
  } else {
    previa.textContent = "Completa el codigo (2 digitos) y el consecutivo (8 digitos).";
  }
}

function actualizarPreviaMembresia2() {
  const prefijo = $("#membresia2-prefijo").value.trim();
  const consecutivo = $("#membresia2-consecutivo").value.trim();
  const previa = $("#previa-membresia2");

  if (prefijo.length === 2 && consecutivo.length === 8) {
    previa.textContent = `Numero completo: 6902${prefijo}000${consecutivo}`;
  } else if (!consecutivo) {
    previa.textContent = "Opcional: dejalo vacio si no se entrego membresia complementaria.";
  } else {
    previa.textContent = "Completa el codigo (2 digitos) y el consecutivo (8 digitos).";
  }
}

$("#membresia-prefijo").addEventListener("input", () => {
  localStorage.setItem(LLAVE_PREFIJO_MEMBRESIA, $("#membresia-prefijo").value.trim());
  actualizarPreviaMembresia();
  actualizarResaltadoTitular();
});
$("#membresia-consecutivo").addEventListener("input", () => {
  actualizarPreviaMembresia();
  actualizarResaltadoTitular();
});
$("#membresia2-prefijo").addEventListener("input", () => {
  localStorage.setItem(LLAVE_PREFIJO_MEMBRESIA, $("#membresia2-prefijo").value.trim());
  actualizarPreviaMembresia2();
});
$("#membresia2-consecutivo").addEventListener("input", actualizarPreviaMembresia2);

function numeroMembresiaCompleto() {
  const prefijo = $("#membresia-prefijo").value.trim();
  const consecutivo = $("#membresia-consecutivo").value.trim();
  if (prefijo.length !== 2 || consecutivo.length !== 8) return null;
  return `6902${prefijo}000${consecutivo}`;
}

function numeroMembresiaComplementariaCompleto() {
  const prefijo = $("#membresia2-prefijo").value.trim();
  const consecutivo = $("#membresia2-consecutivo").value.trim();
  if (prefijo.length !== 2 || consecutivo.length !== 8) return null;
  return `6902${prefijo}000${consecutivo}`;
}

// ---------------------------------------------------------------------
// visita.js ya reacciona al cambio de "#ine-sin-fisico" (toggle de
// bloque-foto-ine/bloque-ine-manual) y ahi mismo llama a
// actualizarPreguntaComplementaria()/actualizarResaltadoTitular() -- no se
// duplica el listener aqui, solo los de las fotos y el texto manual.
// ---------------------------------------------------------------------
["#visita-foto-ine-frente", "#visita-foto-ine-reverso"].forEach((sel) => {
  $(sel).addEventListener("change", () => {
    actualizarPreguntaComplementaria();
    actualizarResaltadoTitular();
  });
});
$("#ine-manual").addEventListener("input", () => {
  actualizarPreguntaComplementaria();
  actualizarResaltadoTitular();
});

document.querySelectorAll('input[name="tipo_membresia"]').forEach((radio) => {
  radio.addEventListener("change", actualizarResaltadoTitular);
});

// ---------------------------------------------------------------------
// Pregunta "deseas capturar tambien una membresia complementaria?" --
// solo aparece cuando ya se identifico al titular (fotos de INE listas, o
// datos manuales capturados). Si el titular deja de estar identificado
// (cambio de estatus, borro una foto), se oculta todo y se limpia la
// decision para no arrastrar datos huerfanos de la complementaria.
// ---------------------------------------------------------------------
function identidadTitularResuelta() {
  if ($("#visita-estatus").value !== "V") return false;
  if ($("#ine-sin-fisico").checked) {
    return $("#ine-manual").value.trim().length > 0;
  }
  return $("#visita-foto-ine-frente").files.length > 0 && $("#visita-foto-ine-reverso").files.length > 0;
}

function actualizarPreguntaComplementaria() {
  const mostrarPregunta = identidadTitularResuelta();
  $("#pregunta-complementaria").style.display = mostrarPregunta ? "block" : "none";
  if (!mostrarPregunta) {
    document.querySelectorAll('input[name="tiene_complementaria"]').forEach((r) => { r.checked = false; });
    ocultarComplementaria();
  }
  actualizarCampoNombreProspecto();
}

function ocultarComplementaria() {
  $("#acordeon-complementaria").style.display = "none";
  document.querySelectorAll('input[name="tipo_membresia_complementaria"]').forEach((r) => { r.checked = false; });
  $("#membresia2-prefijo").value = "";
  $("#membresia2-consecutivo").value = "";
  $("#visita-foto-membresia2").value = "";
  $("#ine2-sin-fisico").checked = false;
  $("#ine2-manual").value = "";
  $("#visita-foto-ine2-frente").value = "";
  $("#visita-foto-ine2-reverso").value = "";
  $("#bloque-foto-ine2").style.display = "block";
  $("#bloque-ine2-manual").style.display = "none";
  actualizarPreviaMembresia2();
}

document.querySelectorAll('input[name="tiene_complementaria"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    const quiere = valorRadio("tiene_complementaria") === "SI";
    if (quiere) {
      $("#acordeon-complementaria").style.display = "block";
    } else {
      ocultarComplementaria();
    }
  });
});

// ---------------------------------------------------------------------
// "Datos del nuevo socio": el nombre SIEMPRE se captura como texto,
// aunque ya se haya identificado al titular con foto de INE o a mano.
//
// Antes se ocultaba y SE BORRABA este campo para no repetir captura (si
// ya habia foto/datos de INE) -- pero eso dejaba visitas Vendidas sin
// ningun nombre en texto (el nombre quedaba "atrapado" solo dentro de la
// foto de INE, sin OCR). Alex lo detecto el 2026-12-30: el export para
// Captura_Ventas salia con Nombre_Titular vacio en esos casos, aunque la
// visita si tenia nombre real -- habia que abrir la foto una por una. Se
// quita el ocultar/borrar para que el nombre quede siempre como texto.
// ---------------------------------------------------------------------
function actualizarCampoNombreProspecto() {
  $("#campo-prospecto-nombre").style.display = "block";
}

// ---------------------------------------------------------------------
// Resaltado en rojo suave de los campos obligatorios del titular que
// todavia faltan por llenar -- la complementaria es opcional, no se
// resalta.
// ---------------------------------------------------------------------
function marcarCampo(idWrapper, completo) {
  const el = $(`#${idWrapper}`);
  if (el) el.classList.toggle("campo-pendiente", !completo);
}

// Si ya se subio la foto de la membresia principal, no tiene caso seguir
// exigiendo que ademas la escriban a mano -- la foto sirve de respaldo
// (aunque no se lea por OCR). Sin foto, si sigue siendo obligatorio
// capturar el numero a mano (regla de Alex, 2026-12-29).
function hayFotoMembresiaPrincipal() {
  return $("#visita-foto-membresia").files.length > 0;
}

function actualizarResaltadoTitular() {
  const estatus = $("#visita-estatus").value;
  if (estatus !== "V" && estatus !== "SS") return;

  marcarCampo("campo-tipo-membresia", !!valorRadio("tipo_membresia"));

  const prefijoOk = $("#membresia-prefijo").value.trim().length === 2;
  const consecutivoOk = $("#membresia-consecutivo").value.trim().length === 8;
  marcarCampo("campo-numero-membresia", (prefijoOk && consecutivoOk) || hayFotoMembresiaPrincipal());

  if (estatus === "V") marcarCampo("bloque-ine", identidadTitularResuelta());
}

$("#visita-foto-membresia").addEventListener("change", actualizarResaltadoTitular);

// "No cuenta con celular/correo" -- evita que el asociado tenga que
// inventar un dato falso solo para que la captura lo deje continuar.
$("#prospecto-sin-celular").addEventListener("change", () => {
  const sinDato = $("#prospecto-sin-celular").checked;
  $("#prospecto-celular").disabled = sinDato;
  if (sinDato) $("#prospecto-celular").value = "";
});
$("#prospecto-sin-correo").addEventListener("change", () => {
  const sinDato = $("#prospecto-sin-correo").checked;
  $("#prospecto-correo").disabled = sinDato;
  if (sinDato) $("#prospecto-correo").value = "";
});
