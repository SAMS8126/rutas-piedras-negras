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
  aplicarColoniaAlCampo();
  preseleccionarTipoLugarSegunAsignacion();
  pantallaMapa.style.display = "none";
  pantallaVisita.style.display = "flex";
  await actualizarContadorVisitas();
  buscarDireccionPorGps();
});

// La colonia se precarga y se bloquea cuando viene de una ruta de cambaceo
// real (coloniaActual conocida). Cuando no hay ruta (modulo/operadora,
// incluida la "captura libre" de temporada) no hay colonia que precargar,
// asi que se deja vacia y EDITABLE para que el asociado la escriba a mano
// -- de otro modo el campo se quedaba deshabilitado y en blanco, sin forma
// de capturar el dato.
function aplicarColoniaAlCampo() {
  const campo = $("#visita-colonia");
  campo.value = coloniaActual || "";
  campo.disabled = !!coloniaActual;
  campo.placeholder = coloniaActual ? "" : "Escribe la colonia (no hay ruta asignada hoy)";
  $("#titulo-visita-colonia").textContent = coloniaActual ? "Colonia (de tu ruta)" : "Colonia (escribela, hoy no tienes ruta asignada)";
}

// Si al asociado le tocaba modulo/operadora (no cambaceo), ya sabemos en
// que empresa/tienda esta -- se precarga el tipo de lugar y el nombre
// para que no tenga que volver a escribirlo.
function preseleccionarTipoLugarSegunAsignacion() {
  if (tipoAsignacionActual === "modulo") {
    document.querySelector('input[name="tipo_lugar"][value="MODULO"]').checked = true;
    $("#modulo-nombre").value = lugarAsignacionActual || "";
  } else if (tipoAsignacionActual === "operadora") {
    document.querySelector('input[name="tipo_lugar"][value="OPERADORA"]').checked = true;
    const opcion = Array.from($("#operadora-tienda").options).find(
      (o) => o.value.toLowerCase() === (lugarAsignacionActual || "").toLowerCase()
    );
    $("#operadora-tienda").value = opcion ? opcion.value : "";
  }
  actualizarBloquesTipoLugar();
}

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
  $("#acordeon-titular").style.display = esVentaOYaSocio ? "block" : "none";
  if (esVentaOYaSocio) prellenarPrefijosMembresia();

  const esVenta = estatus === "V";
  $("#bloque-ine").style.display = esVenta ? "block" : "none";
  $("#acordeon-cobro").style.display = esVenta ? "block" : "none";
  actualizarPreguntaComplementaria();

  const esSeguimiento = estatus === "RC" || estatus === "CP";
  $("#bloque-cita").style.display = esSeguimiento ? "block" : "none";
  $("#titulo-bloque-cita").textContent = estatus === "RC" ? "Fecha de seguimiento" : "Fecha de la cita programada";

  const necesitaProspecto = ["V", "RC", "CP", "NI"].includes(estatus);
  $("#bloque-prospecto").style.display = necesitaProspecto ? "block" : "none";
  $("#titulo-bloque-prospecto").textContent = estatus === "V" ? "Datos del nuevo socio" : "Datos del prospecto";
  $("#titulo-celular-prospecto").textContent = "Celular" + (estatus === "V" ? " (obligatorio)" : "");
  $("#titulo-correo-prospecto").textContent = "Correo electronico" + (estatus === "V" ? " (obligatorio)" : "");

  $("#bloque-probabilidad").style.display = esSeguimiento ? "block" : "none";
  $("#bloque-razon").style.display = estatus === "NI" ? "block" : "none";
});

// ---------------------------------------------------------------------
// Toggle "no cuenta con INE fisico" -> cambia a captura manual
// ---------------------------------------------------------------------
$("#ine-sin-fisico").addEventListener("change", () => {
  const sinIne = $("#ine-sin-fisico").checked;
  $("#bloque-foto-ine").style.display = sinIne ? "none" : "block";
  $("#bloque-ine-manual").style.display = sinIne ? "block" : "none";
  actualizarPreguntaComplementaria();
  actualizarResaltadoTitular();
});
$("#ine2-sin-fisico").addEventListener("change", () => {
  const sinIne = $("#ine2-sin-fisico").checked;
  $("#bloque-foto-ine2").style.display = sinIne ? "none" : "block";
  $("#bloque-ine2-manual").style.display = sinIne ? "block" : "none";
});

// ---------------------------------------------------------------------
// Datos de cobro: segun el tipo de pago, cambia que se pide ademas del
// folio de remision (que SIEMPRE se pide, sin importar el metodo).
//   EFECTIVO              -> folio de remision + monto cobrado
//   BILLPOCKET / EN LINEA -> folio de remision + ID de transaccion
// ---------------------------------------------------------------------
document.querySelectorAll('input[name="tipo_pago"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    const tipoPago = valorRadio("tipo_pago");
    $("#bloque-folio-remision").style.display = tipoPago ? "block" : "none";
    $("#bloque-id-transaccion").style.display = (tipoPago === "BILLPOCKET" || tipoPago === "PAGO_EN_LINEA") ? "block" : "none";
    $("#bloque-monto-efectivo").style.display = tipoPago === "EFECTIVO" ? "block" : "none";
  });
});

function valorRadio(nombre) {
  const marcado = document.querySelector(`input[name="${nombre}"]:checked`);
  return marcado ? marcado.value : null;
}

function resetearFormularioVisita() {
  $("#form-visita").reset();
  direccionSugerida = null;
  actualizarBloquesTipoLugar();
  $("#acordeon-titular").style.display = "none";
  $("#bloque-ine").style.display = "none";
  $("#bloque-foto-ine").style.display = "block";
  $("#bloque-ine-manual").style.display = "none";
  $("#pregunta-complementaria").style.display = "none";
  $("#acordeon-complementaria").style.display = "none";
  $("#bloque-foto-ine2").style.display = "block";
  $("#bloque-ine2-manual").style.display = "none";
  $("#bloque-cita").style.display = "none";
  $("#bloque-prospecto").style.display = "none";
  $("#campo-prospecto-nombre").style.display = "block";
  $("#acordeon-cobro").style.display = "none";
  $("#bloque-folio-remision").style.display = "none";
  $("#bloque-id-transaccion").style.display = "none";
  $("#bloque-monto-efectivo").style.display = "none";
  $("#prospecto-celular").disabled = false;
  $("#prospecto-correo").disabled = false;
  $("#titulo-celular-prospecto").textContent = "Celular";
  $("#titulo-correo-prospecto").textContent = "Correo electronico";
  $("#bloque-razon").style.display = "none";
  $("#bloque-probabilidad").style.display = "none";
  $("#bloque-extraordinaria").style.display = "none";
  $("#aviso-direccion-hogar").textContent = "";
  $("#aviso-direccion-negocio").textContent = "";
  $("#previa-membresia").textContent = "";
  $("#previa-membresia2").textContent = "";
  document.querySelectorAll(".campo-pendiente").forEach((el) => el.classList.remove("campo-pendiente"));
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
    msg.textContent = "Elige el tipo de lugar visitado.";
    return;
  }
  if (!estatus) {
    msg.className = "error";
    msg.textContent = "Elige el estatus de la visita.";
    return;
  }
  if (!valorRadio("es_socio_competencia")) {
    msg.className = "error";
    msg.textContent = "Indica si es socio de la competencia (Si o No).";
    return;
  }
  if (estatus === "V") {
    const sinCelular = $("#prospecto-sin-celular").checked;
    const sinCorreo = $("#prospecto-sin-correo").checked;
    if (!sinCelular && !$("#prospecto-celular").value.trim()) {
      msg.className = "error";
      msg.textContent = "Cuando la visita fue Vendida, el celular del nuevo socio es obligatorio (o marca que no cuenta con celular).";
      return;
    }
    if (!sinCorreo && !$("#prospecto-correo").value.trim()) {
      msg.className = "error";
      msg.textContent = "Cuando la visita fue Vendida, el correo del nuevo socio es obligatorio (o marca que no cuenta con correo).";
      return;
    }
  }
  if ((estatus === "V" || estatus === "SS")) {
    if (!valorRadio("tipo_membresia")) {
      msg.className = "error";
      msg.textContent = "Elige el tipo de membresia (Club o Plus).";
      return;
    }
    const prefijo = parseInt($("#membresia-prefijo").value.trim(), 10);
    const consecutivo = $("#membresia-consecutivo").value.trim();
    if (!hayFotoMembresiaPrincipal() && (!prefijo || prefijo < 40 || prefijo > 49 || consecutivo.length !== 8)) {
      msg.className = "error";
      msg.textContent = "Revisa el numero de membresia: el codigo debe ser de 40 a 49, y el consecutivo debe tener exactamente 8 digitos. (O sube la foto de la membresia para no tener que escribirlo.)";
      return;
    }
  }
  if (estatus === "V") {
    const consecutivo2 = $("#membresia2-consecutivo").value.trim();
    if (consecutivo2) {
      const prefijo2 = parseInt($("#membresia2-prefijo").value.trim(), 10);
      if (!prefijo2 || prefijo2 < 40 || prefijo2 > 49 || consecutivo2.length !== 8) {
        msg.className = "error";
        msg.textContent = "La membresia complementaria es opcional, pero si la empiezas a llenar debe quedar completa: codigo de 40 a 49 y 8 digitos de consecutivo.";
        return;
      }
      if (!valorRadio("tipo_membresia_complementaria")) {
        msg.className = "error";
        msg.textContent = "Elige el tipo de la membresia complementaria (Club o Plus).";
        return;
      }
    }
  }

  if (estatus === "V") {
    const tipoPago = valorRadio("tipo_pago");
    if (!tipoPago) {
      msg.className = "error";
      msg.textContent = "Elige como se pago la membresia (Efectivo, BillPocket o Pago en linea).";
      return;
    }
    const hayFolioTexto = $("#folio-remision").value.trim().length > 0;
    const hayFolioFoto = $("#visita-foto-folio-remision").files.length > 0;
    if (!hayFolioTexto && !hayFolioFoto) {
      msg.className = "error";
      msg.textContent = "Captura el folio de la remision, escrito o en foto.";
      return;
    }
    if (tipoPago === "BILLPOCKET" || tipoPago === "PAGO_EN_LINEA") {
      const hayIdTexto = $("#id-transaccion").value.trim().length > 0;
      const hayIdFoto = $("#visita-foto-id-transaccion").files.length > 0;
      if (!hayIdTexto && !hayIdFoto) {
        msg.className = "error";
        msg.textContent = "Captura el ID de transaccion, escrito o en foto.";
        return;
      }
    }
    if (tipoPago === "EFECTIVO") {
      const monto = parseFloat($("#monto-efectivo").value);
      if (!monto || monto <= 0) {
        msg.className = "error";
        msg.textContent = "Captura el monto que cobraste en efectivo.";
        return;
      }
    }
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
  const fotoMembresia2Url = await subirFoto("#visita-foto-membresia2", "fotos-membresia", "membresia2");
  const fotoIne2FrenteUrl = await subirFoto("#visita-foto-ine2-frente", "fotos-ine", "ine2-frente");
  const fotoIne2ReversoUrl = await subirFoto("#visita-foto-ine2-reverso", "fotos-ine", "ine2-reverso");
  const fotoFolioRemisionUrl = await subirFoto("#visita-foto-folio-remision", "fotos-ingresos", "folio-remision");
  const fotoIdTransaccionUrl = await subirFoto("#visita-foto-id-transaccion", "fotos-ingresos", "id-transaccion");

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
    p_numero_membresia: numeroMembresiaCompleto(),
    p_fecha_cita_programada: $("#visita-fecha-cita").value || null,
    p_prospecto_nombre: $("#prospecto-nombre").value || null,
    p_prospecto_telefono: null, // campo retirado del formulario -- solo se usa celular + correo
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
    p_es_socio_competencia: valorRadio("es_socio_competencia") === "SI",
    p_foto_ine_frente_url: fotoIneFrenteUrl,
    p_foto_ine_reverso_url: fotoIneReversoUrl,
    p_operadora_tienda: $("#operadora-tienda").value || null,
    p_numero_membresia_complementaria: numeroMembresiaComplementariaCompleto(),
    p_foto_membresia_complementaria_url: fotoMembresia2Url,
    p_foto_ine2_frente_url: fotoIne2FrenteUrl,
    p_foto_ine2_reverso_url: fotoIne2ReversoUrl,
    p_ine_manual: $("#ine-sin-fisico").checked ? ($("#ine-manual").value || null) : null,
    p_ine2_manual: $("#ine2-sin-fisico").checked ? ($("#ine2-manual").value || null) : null,
    p_tipo_membresia: valorRadio("tipo_membresia"),
    p_tipo_membresia_complementaria: valorRadio("tipo_membresia_complementaria"),
    p_tipo_pago: valorRadio("tipo_pago"),
    p_folio_remision: $("#folio-remision").value.trim() || null,
    p_foto_folio_remision_url: fotoFolioRemisionUrl,
    p_id_transaccion: $("#id-transaccion").value.trim() || null,
    p_foto_id_transaccion_url: fotoIdTransaccionUrl,
    p_monto_efectivo: valorRadio("tipo_pago") === "EFECTIVO" ? (parseFloat($("#monto-efectivo").value) || null) : null,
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
  if (typeof actualizarIncentivoAcumulado === "function") actualizarIncentivoAcumulado();
  setTimeout(async () => {
    resetearFormularioVisita();
    aplicarColoniaAlCampo();
    preseleccionarTipoLugarSegunAsignacion();
    await actualizarContadorVisitas();
    buscarDireccionPorGps();
  }, 1200);
}
