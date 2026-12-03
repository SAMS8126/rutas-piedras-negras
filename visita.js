// GEORECON 2.0 - Formulario de "Registrar visita" (productividad en campo)
// Depende de variables globales definidas en asociado.js: sb, $, pantallaMapa,
// asignacionActualId, numeroEmpleadoActual, coloniaActual.

const pantallaVisita = $("#pantalla-visita");

// Meta diaria de visitas -- si algun dia cambia, solo hay que tocar este numero.
const META_VISITAS_DIARIAS = 50;

// Numero de visita que se esta capturando ahora mismo.
let numeroVisitaActual = null;

// Direccion sugerida por GPS (reverse geocoding), se llena al abrir el
// formulario y se aplica a Hogar/Negocio cuando el asociado elige ese tipo.
let direccionSugerida = null;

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
  buscarDireccionPorGps();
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
      : `Esta sera tu visita numero ${numeroVisitaActual} de hoy. Ya cumpliste tu meta de ${META_VISITAS_DIARIAS}.`;
}

// ---------------------------------------------------------------------
// Direccion sugerida por GPS (Nominatim/OpenStreetMap, gratuito). Es solo
// una sugerencia -- el asociado siempre revisa/corrige y agrega el numero
// exterior a mano.
// ---------------------------------------------------------------------
function buscarDireccionPorGps() {
  direccionSugerida = null;
  if (!navigator.geolocation) return;

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&addressdetails=1`;
        const resp = await fetch(url);
        const data = await resp.json();
        const direccion = data.address || {};
        direccionSugerida = {
          calle: direccion.road || null,
          cp: direccion.postcode || null,
        };
      } catch (e) {
        direccionSugerida = null;
      }
      aplicarDireccionSugerida(valorRadio("tipo_lugar"));
    },
    () => {
      direccionSugerida = null;
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

function aplicarDireccionSugerida(tipo) {
  if (tipo !== "HOGAR" && tipo !== "NEGOCIO") return;
  const prefijo = tipo === "HOGAR" ? "hogar" : "negocio";
  const aviso = $(`#aviso-direccion-${prefijo}`);

  if (!direccionSugerida) {
    aviso.textContent = "";
    return;
  }

  if (!$(`#${prefijo}-calle`).value && direccionSugerida.calle) $(`#${prefijo}-calle`).value = direccionSugerida.calle;
  if (!$(`#${prefijo}-cp`).value && direccionSugerida.cp) $(`#${prefijo}-cp`).value = direccionSugerida.cp;

  aviso.textContent = direccionSugerida.calle
    ? "Direccion sugerida por GPS -- verifica que sea correcta y agrega el numero exterior."
    : "No se pudo sugerir la direccion por GPS, llena los campos a mano.";
}

// ---------------------------------------------------------------------
// Mostrar/ocultar bloques segun el tipo de lugar
// ---------------------------------------------------------------------
function actualizarBloquesTipoLugar() {
  const tipo = valorRadio("tipo_lugar");
  $("#bloque-negocio").style.display = tipo === "NEGOCIO" ? "block" : "none";
  $("#bloque-hogar").style.display = tipo === "HOGAR" ? "block" : "none";
  $("#bloque-modulo").style.display = tipo === "MODULO" ? "block" : "none";
  $("#bloque-operadora").style.display = tipo === "OPERADORA" ? "block" : "none";
  aplicarDireccionSugerida(tipo);
}
document.querySelectorAll('input[name="tipo_lugar"]').forEach((radio) => {
  radio.addEventListener("change", actualizarBloquesTipoLugar);
});

// ---------------------------------------------------------------------
// Mostrar/ocultar bloques segun el estatus de la visita
//   V, SS      -> numero de membresia + foto de membresia (foto INE solo en V)
//   RC, CP     -> fecha de seguimiento/cita + datos del prospecto + probabilidad
//   V, CP, NI  -> ademas de RC/CP, el prospecto tambien aplica a V y NI
//   NI         -> razones por las que no se afilio (SIN probabilidad)
//   V          -> correo y telefono del nuevo socio son obligatorios
// ---------------------------------------------------------------------
$("#visita-estatus").addEventListener("change", () => {
  const estatus = $("#visita-estatus").value;

  const esVentaOYaSocio = estatus === "V" || estatus === "SS";
  $("#bloque-membresia").style.display = esVentaOYaSocio ? "block" : "none";
  $("#bloque-foto-membresia").style.display = esVentaOYaSocio ? "block" : "none";
  $("#bloque-foto-ine").style.display = estatus === "V" ? "block" : "none";

  const esSeguimiento = estatus === "RC" || estatus === "CP";
  $("#bloque-cita").style.display = esSeguimiento ? "block" : "none";
  $("#titulo-bloque-cita").textContent = estatus === "RC" ? "Fecha de seguimiento" : "Fecha de la cita programada";

  const necesitaProspecto = ["V", "RC", "CP", "NI"].includes(estatus);
  $("#bloque-prospecto").style.display = necesitaProspecto ? "block" : "none";
  $("#titulo-bloque-prospecto").textContent = estatus === "V" ? "Datos del nuevo socio" : "Datos del prospecto";
  $("#titulo-correo-prospecto").textContent = "Correo electronico" + (estatus === "V" ? " (obligatorio)" : "");

  $("#bloque-probabilidad").style.display = esSeguimiento ? "block" : "none";
  $("#bloque-razon").style.display = estatus === "NI" ? "block" : "none";
});

function valorRadio(nombre) {
  const marcado = document.querySelector(`input[name="${nombre}"]:checked`);
  return marcado ? marcado.value : null;
}

function resetearFormularioVisita() {
  $("#form-visita").reset();
  direccionSugerida = null;
  actualizarBloquesTipoLugar();
  $("#bloque-membresia").style.display = "none";
  $("#bloque-foto-membresia").style.display = "none";
  $("#bloque-foto-ine").style.display = "none";
  $("#bloque-cita").style.display = "none";
  $("#bloque-prospecto").style.display = "none";
  $("#bloque-razon").style.display = "none";
  $("#bloque-probabilidad").style.display = "none";
  $("#bloque-extraordinaria").style.display = "none";
  $("#aviso-direccion-hogar").textContent = "";
  $("#aviso-direccion-negocio").textContent = "";
  $("#aviso-ocr-membresia").textContent = "";
  $("#msg-visita").textContent = "";
  $("#msg-visita").className = "";
}

// ---------------------------------------------------------------------
// OCR del numero de membresia (lee SOLO digitos, para no confundirse con
// el nombre u otras letras impresas en la tarjeta). Es solo una sugerencia,
// siempre revisable/editable por el asociado.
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
    const worker = await Tesseract.createWorker("eng");
    await worker.setParameters({ tessedit_char_whitelist: "0123456789" });
    const { data } = await worker.recognize(archivo);
    await worker.terminate();

    const numeroDetectado = extraerNumeroMembresia(data.text);
    if (numeroDetectado) {
      if (!$("#visita-membresia").value) $("#visita-membresia").value = numeroDetectado;
      aviso.textContent = `Numero detectado: ${numeroDetectado} (revisa que sea correcto).`;
    } else {
      aviso.textContent = "No se pudo leer el numero automaticamente. Toma la foto bien enfocada y de cerca, o escribelo a mano.";
    }
  } catch (e) {
    aviso.textContent = "No se pudo leer el numero automaticamente, escribelo a mano.";
  }
});

function extraerNumeroMembresia(texto) {
  // Como el OCR solo puede devolver digitos, cualquier otro texto de la
  // tarjeta (nombre, fecha) se convierte en grupos de digitos sueltos
  // separados por espacios/saltos de linea. Buscamos el grupo de exactamente
  // 17 digitos (el tamano real); si no hay uno exacto, usamos el grupo mas
  // largo como respaldo (si tiene al menos 15).
  const grupos = texto.split(/\s+/).filter((g) => /^\d+$/.test(g));
  const exacto = grupos.find((g) => g.length === 17);
  if (exacto) return exacto;

  const masLargo = grupos.sort((a, b) => b.length - a.length)[0];
  return masLargo && masLargo.length >= 15 ? masLargo : null;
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
    msg.textContent = "Elige el tipo de lugar visitado.";
    return;
  }
  if (!estatus) {
    msg.className = "error";
    msg.textContent = "Elige el estatus de la visita.";
    return;
  }
  if (estatus === "V" && (!$("#prospecto-correo").value.trim() || !$("#prospecto-telefono").value.trim())) {
    msg.className = "error";
    msg.textContent = "Cuando la visita fue Vendida, el correo y el telefono del nuevo socio son obligatorios.";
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

async function subirFoto(idInput, bucket, prefijo) {
  const archivo = $(idInput).files[0];
  if (!archivo) return null;

  const nombreArchivo = `${numeroEmpleadoActual}_${prefijo}_${Date.now()}_${archivo.name}`;
  const { data, error } = await sb.storage.from(bucket).upload(nombreArchivo, archivo);

  if (error) return null;
  return data.path;
}

async function guardarVisita(lat, lon, precision) {
  const msg = $("#msg-visita");
  const esExtraordinaria = $("#visita-extraordinaria").checked;

  msg.textContent = "Guardando visita...";

  const fotoMembresiaUrl = await subirFoto("#visita-foto-membresia", "fotos-membresia", "membresia");
  const fotoIneFrenteUrl = await subirFoto("#visita-foto-ine-frente", "fotos-ine", "ine-frente");
  const fotoIneReversoUrl = await subirFoto("#visita-foto-ine-reverso", "fotos-ine", "ine-reverso");

  const negocioCalleCompleta = [$("#negocio-calle").value, $("#negocio-numero-ext").value].filter(Boolean).join(" ");
  const hogarCalleCompleta = [$("#hogar-calle").value, $("#hogar-numero-ext").value].filter(Boolean).join(" ");

  const payload = {
    p_asignacion_id: asignacionActualId,
    p_numero_empleado: numeroEmpleadoActual,
    p_colonia: $("#visita-colonia").value || null,
    p_folio: numeroVisitaActual != null ? String(numeroVisitaActual) : null,
    p_tipo_lugar: valorRadio("tipo_lugar"),
    p_negocio_nombre: $("#negocio-nombre").value || null,
    p_negocio_telefono: $("#negocio-telefono").value || null,
    p_negocio_calle: negocioCalleCompleta || null,
    p_negocio_cp: $("#negocio-cp").value || null,
    p_hogar_calle: hogarCalleCompleta || null,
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
    p_es_socio_competencia: $("#visita-competencia").checked,
    p_foto_ine_frente_url: fotoIneFrenteUrl,
    p_foto_ine_reverso_url: fotoIneReversoUrl,
    p_operadora_tienda: $("#operadora-tienda").value || null,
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
    buscarDireccionPorGps();
  }, 1200);
}
