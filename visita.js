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
  preseleccionarTipoLugarSegunAsignacion();
  pantallaMapa.style.display = "none";
  pantallaVisita.style.display = "flex";
  await actualizarContadorVisitas();
  buscarDireccionPorGps();
});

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
  $("#bloque-membresia").style.display = esVentaOYaSocio ? "block" : "none";
  $("#bloque-foto-membresia").style.display = esVentaOYaSocio ? "block" : "none";
  if (esVentaOYaSocio) prellenarPrefijosMembresia();

  const esVenta = estatus === "V";
  $("#bloque-ine").style.display = esVenta ? "block" : "none";
  $("#bloque-membresia-complementaria").style.display = esVenta ? "block" : "none";
  $("#bloque-ine2").style.display = esVenta ? "block" : "none";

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

// ---------------------------------------------------------------------
// Toggle "no cuenta con INE fisico" -> cambia a captura manual
// ---------------------------------------------------------------------
$("#ine-sin-fisico").addEventListener("change", () => {
  const sinIne = $("#ine-sin-fisico").checked;
  $("#bloque-foto-ine").style.display = sinIne ? "none" : "block";
  $("#bloque-ine-manual").style.display = sinIne ? "block" : "none";
});
$("#ine2-sin-fisico").addEventListener("change", () => {
  const sinIne = $("#ine2-sin-fisico").checked;
  $("#bloque-foto-ine2").style.display = sinIne ? "none" : "block";
  $("#bloque-ine2-manual").style.display = sinIne ? "block" : "none";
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
  $("#bloque-ine").style.display = "none";
  $("#bloque-foto-ine").style.display = "block";
  $("#bloque-ine-manual").style.display = "none";
  $("#bloque-membresia-complementaria").style.display = "none";
  $("#bloque-ine2").style.display = "none";
  $("#bloque-foto-ine2").style.display = "block";
  $("#bloque-ine2-manual").style.display = "none";
  $("#bloque-cita").style.display = "none";
  $("#bloque-prospecto").style.display = "none";
  $("#bloque-razon").style.display = "none";
  $("#bloque-probabilidad").style.display = "none";
  $("#bloque-extraordinaria").style.display = "none";
  $("#aviso-direccion-hogar").textContent = "";
  $("#aviso-direccion-negocio").textContent = "";
  $("#previa-membresia").textContent = "";
  $("#previa-membresia2").textContent = "";
  $("#msg-visita").textContent = "";
  $("#msg-visita").className = "";
}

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
});
$("#membresia-consecutivo").addEventListener("input", actualizarPreviaMembresia);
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
  if (estatus === "V" && (!$("#prospecto-correo").value.trim() || !$("#prospecto-telefono").value.trim())) {
    msg.className = "error";
    msg.textContent = "Cuando la visita fue Vendida, el correo y el telefono del nuevo socio son obligatorios.";
    return;
  }
  if ((estatus === "V" || estatus === "SS")) {
    if (!valorRadio("tipo_membresia")) {
      msg.className = "error";
      msg.textContent = "Elige el tipo de membresia (Club o Plus).";
      return;
    }
    const prefijo = parseInt($("#membresia-prefijo").value.trim(), 10);
    const consecutivo = $("#membresia-consecutivo").value.trim();
    if (!prefijo || prefijo < 40 || prefijo > 49 || consecutivo.length !== 8) {
      msg.className = "error";
      msg.textContent = "Revisa el numero de membresia: el codigo debe ser de 40 a 49, y el consecutivo debe tener exactamente 8 digitos.";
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
    $("#visita-colonia").value = coloniaActual || "";
    await actualizarContadorVisitas();
    buscarDireccionPorGps();
  }, 1200);
}
