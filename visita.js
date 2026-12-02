// GEORECON 2.0 - Formulario de "Registrar visita" (productividad en campo)
// Depende de variables globales definidas en asociado.js: sb, $, pantallaMapa,
// asignacionActualId, numeroEmpleadoActual, coloniaActual.

const pantallaVisita = $("#pantalla-visita");

$("#btn-registrar-visita").addEventListener("click", () => {
  if (!asignacionActualId) {
    alert("No se reconoce tu ruta actual, vuelve a buscarla.");
    return;
  }
  resetearFormularioVisita();
  $("#visita-colonia").value = coloniaActual || "";
  pantallaMapa.style.display = "none";
  pantallaVisita.style.display = "flex";
});

$("#btn-cerrar-visita").addEventListener("click", () => {
  pantallaVisita.style.display = "none";
  pantallaMapa.style.display = "flex";
});

// ---------------------------------------------------------------------
// Mostrar/ocultar bloques segun el tipo de lugar
// ---------------------------------------------------------------------
function actualizarBloquesTipoLugar() {
  const tipo = valorRadio("tipo_lugar");
  $("#bloque-negocio").style.display = tipo === "NEGOCIO" ? "block" : "none";
  $("#bloque-hogar").style.display = tipo === "HOGAR" ? "block" : "none";
  $("#bloque-modulo").style.display = tipo === "MODULO" ? "block" : "none";
}
document.querySelectorAll('input[name="tipo_lugar"]').forEach((radio) => {
  radio.addEventListener("change", actualizarBloquesTipoLugar);
});

// ---------------------------------------------------------------------
// Mostrar/ocultar bloques segun el estatus de la visita
// ---------------------------------------------------------------------
$("#visita-estatus").addEventListener("change", () => {
  const estatus = $("#visita-estatus").value;
  $("#bloque-membresia").style.display = estatus === "V" || estatus === "SS" ? "block" : "none";
  $("#bloque-cita").style.display = estatus === "CP" ? "block" : "none";
  $("#bloque-prospecto").style.display = estatus === "CP" || estatus === "NI" ? "block" : "none";
  $("#bloque-no-afiliacion").style.display = estatus === "NI" ? "block" : "none";
});

function valorRadio(nombre) {
  const marcado = document.querySelector(`input[name="${nombre}"]:checked`);
  return marcado ? marcado.value : null;
}

function resetearFormularioVisita() {
  $("#form-visita").reset();
  actualizarBloquesTipoLugar();
  $("#bloque-membresia").style.display = "none";
  $("#bloque-cita").style.display = "none";
  $("#bloque-prospecto").style.display = "none";
  $("#bloque-no-afiliacion").style.display = "none";
  $("#bloque-extraordinaria").style.display = "none";
  $("#msg-visita").textContent = "";
  $("#msg-visita").className = "";
}

// ---------------------------------------------------------------------
// Guardar la visita
// ---------------------------------------------------------------------
$("#btn-guardar-visita").addEventListener("click", () => {
  const tipoLugar = valorRadio("tipo_lugar");
  const estatus = $("#visita-estatus").value;
  const msg = $("#msg-visita");

  if (!tipoLugar) {
    msg.className = "error";
    msg.textContent = "Elige el tipo de lugar visitado (Negocio, Hogar o Modulo).";
    return;
  }
  if (!estatus) {
    msg.className = "error";
    msg.textContent = "Elige el estatus de la visita.";
    return;
  }

  if (!navigator.geolocation) {
    msg.className = "error";
    msg.textContent = "Tu navegador no soporta ubicacion GPS, no se puede guardar la visita.";
    return;
  }

  msg.className = "";
  msg.textContent = "Obteniendo tu ubicacion...";
  $("#btn-guardar-visita").disabled = true;

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      guardarVisita(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
    },
    (err) => {
      msg.className = "error";
      msg.textContent = "No se pudo obtener tu ubicacion: " + err.message + ". Revisa el permiso de ubicacion del navegador.";
      $("#btn-guardar-visita").disabled = false;
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
});

async function guardarVisita(lat, lon, precision) {
  const msg = $("#msg-visita");
  const esExtraordinaria = $("#visita-extraordinaria").checked;

  const payload = {
    p_asignacion_id: asignacionActualId,
    p_numero_empleado: numeroEmpleadoActual,
    p_colonia: $("#visita-colonia").value || null,
    p_folio: $("#visita-folio").value || null,
    p_tipo_lugar: valorRadio("tipo_lugar"),
    p_negocio_nombre: $("#negocio-nombre").value || null,
    p_negocio_telefono: $("#negocio-telefono").value || null,
    p_negocio_calle: $("#negocio-calle").value || null,
    p_negocio_cp: $("#negocio-cp").value || null,
    p_hogar_calle: $("#hogar-calle").value || null,
    p_hogar_cp: $("#hogar-cp").value || null,
    p_hogar_telefono: $("#hogar-telefono").value || null,
    p_modulo_nombre_empresa: $("#modulo-nombre").value || null,
    p_modulo_cp: $("#modulo-cp").value || null,
    p_estatus_visita: $("#visita-estatus").value,
    p_numero_membresia: $("#visita-membresia").value || null,
    p_fecha_cita_programada: $("#visita-fecha-cita").value || null,
    p_prospecto_nombre: $("#prospecto-nombre").value || null,
    p_prospecto_telefono: $("#prospecto-telefono").value || null,
    p_prospecto_celular: $("#prospecto-celular").value || null,
    p_prospecto_correo: $("#prospecto-correo").value || null,
    p_razon_no_afiliacion: valorRadio("razon"),
    p_probabilidad_afiliacion: valorRadio("probabilidad"),
    p_comentarios: $("#visita-comentarios").value || null,
    p_es_extraordinaria: esExtraordinaria,
    p_lat: lat,
    p_lon: lon,
    p_precision: precision,
  };

  const { error } = await sb.rpc("registrar_visita_campo", payload);

  $("#btn-guardar-visita").disabled = false;

  if (error) {
    if (error.message.startsWith("FUERA_DE_RUTA")) {
      $("#bloque-extraordinaria").style.display = "block";
      msg.className = "error";
      msg.textContent = error.message.replace("FUERA_DE_RUTA: ", "") + " Marca la casilla de arriba y vuelve a guardar.";
    } else {
      msg.className = "error";
      msg.textContent = "No se pudo guardar la visita: " + error.message;
    }
    return;
  }

  msg.className = "ok";
  msg.textContent = "Visita guardada correctamente.";
  setTimeout(() => {
    resetearFormularioVisita();
    $("#visita-colonia").value = coloniaActual || "";
  }, 1200);
}
