// GEORECON 2.0 - Formulario de "Registrar visita" (productividad en campo)
// Depende de variables globales definidas en asociado.js: sb, $, pantallaMapa,
// asignacionActualId, numeroEmpleadoActual, coloniaActual.

const pantallaVisita = $("#pantalla-visita");

// Meta diaria de visitas -- si algun dia cambia, solo hay que tocar este numero.
const META_VISITAS_DIARIAS = 50;

// Numero de visita que se esta capturando ahora mismo (se calcula al abrir
// el formulario y se vuelve a calcular despues de cada guardado exitoso).
let numeroVisitaActual = null;

$("#btn-registrar-visita").addEventListener("click", async () => {
  if (!asignacionActualId) {
    alert("No se reconoce tu ruta actual, vuelve a buscarla.");
    return;
  }
  resetearFormularioVisita();
  $("#visita-colonia").value = coloniaActual || "";
  pantallaMapa.style.display = "none";
  pantallaVisita.style.display = "flex";
  await actualizarContadorVisitas();
});

$("#btn-cerrar-visita").addEventListener("click", () => {
  pantallaVisita.style.display = "none";
  pantallaMapa.style.display = "flex";
});

// ---------------------------------------------------------------------
// Contador de visitas del dia / avance hacia la meta
// ---------------------------------------------------------------------
async function actualizarContadorVisitas() {
  const caja = $("#contador-visitas");
  caja.textContent = "Calculando tu numero de visita...";

  const { data, error } = await sb.rpc("contar_visitas_hoy", { p_numero_empleado: numeroEmpleadoActual });

  if (error) {
    caja.textContent = "";
    numeroVisitaActual = null;
    return;
  }

  const yaRegistradas = data || 0;
  numeroVisitaActual = yaRegistradas + 1;
  const faltan = Math.max(0, META_VISITAS_DIARIAS - numeroVisitaActual);

  caja.textContent =
    faltan > 0
      ? `Esta sera tu visita numero ${numeroVisitaActual} de hoy. Te faltan ${faltan} para tu meta de ${META_VISITAS_DIARIAS}.`
      : `Esta sera tu visita numero ${numeroVisitaActual} de hoy. ¡Ya cumpliste tu meta de ${META_VISITAS_DIARIAS}! `;
}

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
//   V, SS       -> numero de membresia (y foto, solo si V)
//   CP          -> fecha de cita programada
//   RC, CP, NI  -> datos del prospecto + probabilidad de afiliacion
//   NI          -> razones por las que no se afilio
// ---------------------------------------------------------------------
$("#visita-estatus").addEventListener("change", () => {
  const estatus = $("#visita-estatus").value;
  $("#bloque-membresia").style.display = estatus === "V" || estatus === "SS" ? "block" : "none";
  $("#bloque-foto-membresia").style.display = estatus === "V" ? "block" : "none";
  $("#bloque-cita").style.display = estatus === "CP" ? "block" : "none";
  $("#bloque-prospecto").style.display = ["RC", "CP", "NI"].includes(estatus) ? "block" : "none";
  $("#bloque-probabilidad").style.display = ["RC", "CP", "NI"].includes(estatus) ? "block" : "none";
  $("#bloque-razon").style.display = estatus === "NI" ? "block" : "none";
});

function valorRadio(nombre) {
  const marcado = document.querySelector(`input[name="${nombre}"]:checked`);
  return marcado ? marcado.value : null;
}

function resetearFormularioVisita() {
  $("#form-visita").reset();
  actualizarBloquesTipoLugar();
  $("#bloque-membresia").style.display = "none";
  $("#bloque-foto-membresia").style.display = "none";
  $("#bloque-cita").style.display = "none";
  $("#bloque-prospecto").style.display = "none";
  $("#bloque-razon").style.display = "none";
  $("#bloque-probabilidad").style.display = "none";
  $("#bloque-extraordinaria").style.display = "none";
  $("#aviso-ocr-membresia").textContent = "";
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

async function subirFotoMembresia() {
  const archivo = $("#visita-foto-membresia").files[0];
  if (!archivo) return null;

  const nombreArchivo = `${numeroEmpleadoActual}_${Date.now()}_${archivo.name}`;
  const { data, error } = await sb.storage.from("fotos-membresia").upload(nombreArchivo, archivo);

  if (error) {
    // No bloqueamos el guardado de la visita solo porque la foto fallo.
    return null;
  }
  return data.path;
}

// ---------------------------------------------------------------------
// Lectura automatica (OCR) del numero de membresia en la foto. Es solo una
// sugerencia -- el asociado siempre puede revisar/corregir el campo a mano.
// ---------------------------------------------------------------------
$("#visita-foto-membresia").addEventListener("change", async (ev) => {
  const archivo = ev.target.files[0];
  const aviso = $("#aviso-ocr-membresia");
  if (!archivo) {
    aviso.textContent = "";
    return;
  }

  if (typeof Tesseract === "undefined") {
    aviso.textContent = "";
    return;
  }

  aviso.textContent = "Leyendo el numero de membresia de la foto...";

  try {
    const resultado = await Tesseract.recognize(archivo, "eng");
    const numeroDetectado = extraerNumeroMembresia(resultado.data.text);

    if (numeroDetectado) {
      if (!$("#visita-membresia").value) {
        $("#visita-membresia").value = numeroDetectado;
      }
      aviso.textContent = `Numero detectado: ${numeroDetectado} (revisa que sea correcto).`;
    } else {
      aviso.textContent = "No se pudo leer el numero automaticamente, escribelo a mano.";
    }
  } catch (e) {
    aviso.textContent = "No se pudo leer el numero automaticamente, escribelo a mano.";
  }
});

function extraerNumeroMembresia(texto) {
  // El numero de membresia es de 12 digitos. El OCR a veces lo detecta con
  // espacios/guiones de separacion (ej. "1234 5678 9012"), asi que primero
  // buscamos esos grupos y, si no hay, una racha de 12 digitos pegados.
  const candidatos = texto.match(/\d[\d\s-]{8,20}\d/g) || [];
  for (const candidato of candidatos) {
    const limpio = candidato.replace(/[\s-]/g, "");
    if (limpio.length === 12) return limpio;
  }
  const directo = texto.match(/\d{12}/);
  return directo ? directo[0] : null;
}

async function guardarVisita(lat, lon, precision) {
  const msg = $("#msg-visita");
  const esExtraordinaria = $("#visita-extraordinaria").checked;

  msg.textContent = "Guardando visita...";

  const fotoMembresiaUrl = await subirFotoMembresia();

  const payload = {
    p_asignacion_id: asignacionActualId,
    p_numero_empleado: numeroEmpleadoActual,
    p_colonia: $("#visita-colonia").value || null,
    p_folio: numeroVisitaActual != null ? String(numeroVisitaActual) : null,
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
    p_foto_membresia_url: fotoMembresiaUrl,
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
  setTimeout(async () => {
    resetearFormularioVisita();
    $("#visita-colonia").value = coloniaActual || "";
    await actualizarContadorVisitas();
  }, 1200);
}
