// GEORECON 2.0 - Panel de productividad en campo (solo administrador)

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel) => document.querySelector(sel);

const pantallaLogin = $("#pantalla-login");
const panel = $("#panel");
const btnLogout = $("#btn-logout");
const loginError = $("#login-error");

const ETIQUETAS_ESTATUS = {
  V: "Vendida", RC: "Reconcertar cita", CP: "Cita programada",
  SS: "Ya es socio", ND: "No estaba el dueno", NI: "No interesado",
};

const ETIQUETAS_RAZON = {
  UBICACION_CLUB: "Ubicacion del club", PRECIOS: "Precios",
  PRESENTACION_PRODUCTOS: "Presentacion de productos", CALIDAD_PRODUCTOS: "Calidad de los productos",
  PROMOCIONES: "Promociones", SERVICIO_CLIENTE: "Servicio al cliente",
  YA_SOCIO_COMPETENCIA: "Ya es socio de la competencia", ANTES_ERA_SOCIO: "Antes era socio",
};

const ETIQUETAS_TIPO_MEMBRESIA = { CLUB: "Club", PLUS: "Plus" };

const ETIQUETAS_TIPO_PAGO = { EFECTIVO: "Efectivo", BILLPOCKET: "BillPocket", PAGO_EN_LINEA: "Pago en linea" };

// ---------------------------------------------------------------------
// Sesion / login (mismo patron que admin.js y supervision.js)
// ---------------------------------------------------------------------
async function verificarSesion() {
  const { data } = await sb.auth.getSession();
  if (data.session) {
    await intentarMostrarPanel();
  } else {
    mostrarLogin();
  }
}

async function intentarMostrarPanel() {
  const { data: admins, error } = await sb.from("admins").select("user_id").limit(1);
  if (error || !admins || admins.length === 0) {
    loginError.textContent = "Esta cuenta no tiene permisos de administrador.";
    await sb.auth.signOut();
    mostrarLogin();
    return;
  }
  pantallaLogin.style.display = "none";
  panel.style.display = "block";
  btnLogout.style.display = "inline-block";
}

function mostrarLogin() {
  pantallaLogin.style.display = "block";
  panel.style.display = "none";
  btnLogout.style.display = "none";
}

$("#btn-login").addEventListener("click", async () => {
  loginError.textContent = "";
  const email = $("#login-email").value.trim();
  const password = $("#login-password").value;
  if (!email || !password) {
    loginError.textContent = "Escribe tu correo y contrasena.";
    return;
  }
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    loginError.textContent = "Correo o contrasena incorrectos.";
    return;
  }
  await intentarMostrarPanel();
});

btnLogout.addEventListener("click", async () => {
  await sb.auth.signOut();
  mostrarLogin();
});

// ---------------------------------------------------------------------
// Consulta principal
// ---------------------------------------------------------------------
$("#btn-consultar-prod").addEventListener("click", consultarProductividad);

let visitasActuales = [];
let pestanaActual = "pendientes"; // "pendientes" | "capturadas" -- filtro del panel de mostrador

async function consultarProductividad() {
  const fecha = $("#f-fecha").value;
  const vacio = $("#vacio-tabla");
  const tabla = $("#tabla-prod");

  if (!fecha) {
    vacio.style.display = "block";
    vacio.textContent = "Elige una fecha primero.";
    tabla.style.display = "none";
    return;
  }

  let query = sb
    .from("visitas_campo")
    .select("*, empleados(nombre_completo)")
    .eq("fecha", fecha)
    .order("creado_en", { ascending: true });

  const empleado = $("#f-empleado").value.trim();
  if (empleado) query = query.eq("numero_empleado", empleado);

  const estatus = $("#f-estatus").value;
  if (estatus) query = query.eq("estatus_visita", estatus);

  const tipo = $("#f-tipo").value;
  if (tipo) query = query.eq("tipo_lugar", tipo);

  const { data, error } = await query;

  if (error) {
    vacio.style.display = "block";
    vacio.textContent = "Error al consultar: " + error.message;
    tabla.style.display = "none";
    return;
  }

  visitasActuales = data || [];
  pintarResumen(visitasActuales);
  pintarTablaSegunPestana();
}

document.querySelectorAll(".btn-pestana").forEach((btn) => {
  btn.addEventListener("click", () => {
    pestanaActual = btn.dataset.pestana;
    document.querySelectorAll(".btn-pestana").forEach((b) => b.classList.toggle("activa", b === btn));
    pintarTablaSegunPestana();
  });
});

function pintarTablaSegunPestana() {
  const filtradas = visitasActuales.filter((v) =>
    pestanaActual === "capturadas" ? v.procesada_mostrador : !v.procesada_mostrador
  );
  pintarTabla(filtradas);
}

function pintarResumen(visitas) {
  const conteos = {};
  visitas.forEach((v) => { conteos[v.estatus_visita] = (conteos[v.estatus_visita] || 0) + 1; });

  const capturadas = visitas.filter((v) => v.procesada_mostrador).length;

  const resumen = $("#resumen-estatus");
  const partes = [
    `<div class="pastilla">Total: ${visitas.length}</div>`,
    `<div class="pastilla">Pendientes de mostrador: ${visitas.length - capturadas}</div>`,
    `<div class="pastilla">Ya capturadas: ${capturadas}</div>`,
  ];
  Object.keys(ETIQUETAS_ESTATUS).forEach((clave) => {
    partes.push(`<div class="pastilla">${ETIQUETAS_ESTATUS[clave]}: ${conteos[clave] || 0}</div>`);
  });
  resumen.innerHTML = partes.join("");
}

function pintarTabla(visitas) {
  const vacio = $("#vacio-tabla");
  const tabla = $("#tabla-prod");
  const cuerpo = $("#cuerpo-prod");

  if (visitas.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "No hay visitas registradas con estos filtros.";
    tabla.style.display = "none";
    return;
  }

  vacio.style.display = "none";
  tabla.style.display = "table";
  cuerpo.innerHTML = "";

  visitas.forEach((v, indice) => {
    const hora = new Date(v.creado_en).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
    const nombre = v.empleados ? v.empleados.nombre_completo : "(no encontrado)";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${indice + 1}</td>
      <td>${hora}</td>
      <td>${v.numero_empleado}</td>
      <td>${nombre}</td>
      <td>${v.colonia || "-"}</td>
      <td>${v.tipo_lugar}</td>
      <td>
        <span class="badge">${ETIQUETAS_ESTATUS[v.estatus_visita] || v.estatus_visita}</span>
        ${v.es_extraordinaria ? '<span class="badge extraordinaria">Extraordinaria</span>' : ""}
      </td>
      <td>${celdaMostrador(v)}</td>
      <td><button class="btn-detalle" data-id="${v.id}">Ver detalle</button></td>
    `;
    cuerpo.appendChild(tr);
  });

  document.querySelectorAll(".btn-detalle").forEach((btn) => {
    btn.addEventListener("click", () => mostrarDetalle(btn.dataset.id));
  });
  document.querySelectorAll(".btn-capturar").forEach((btn) => {
    btn.addEventListener("click", () => marcarCapturadaMostrador(btn.dataset.id, true));
  });
  document.querySelectorAll(".btn-regresar-pendiente").forEach((btn) => {
    btn.addEventListener("click", () => marcarCapturadaMostrador(btn.dataset.id, false));
  });
}

// ---------------------------------------------------------------------
// "Capturada" / mostrador -- para que los asociados de mostrador vean de
// un vistazo cuales membresias ya metieron al sistema real y cuales les
// faltan, sin tener que acordarse de memoria (evita duplicar captura).
// ---------------------------------------------------------------------
function celdaMostrador(v) {
  if (v.procesada_mostrador) {
    const hora = v.procesada_mostrador_en ? new Date(v.procesada_mostrador_en).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }) : "";
    return `<span class="marca-capturada">&#10003; Capturada ${hora}</span><button class="btn-regresar-pendiente" data-id="${v.id}">Regresar a pendiente</button>`;
  }
  return `<button class="btn-capturar" data-id="${v.id}">Capturada</button>`;
}

async function marcarCapturadaMostrador(id, capturada) {
  const { error } = await sb.from("visitas_campo").update({
    procesada_mostrador: capturada,
    procesada_mostrador_en: capturada ? new Date().toISOString() : null,
  }).eq("id", id);

  if (error) {
    alert("No se pudo actualizar: " + error.message);
    return;
  }

  const v = visitasActuales.find((x) => x.id === id);
  if (v) {
    v.procesada_mostrador = capturada;
    v.procesada_mostrador_en = capturada ? new Date().toISOString() : null;
  }
  pintarResumen(visitasActuales);
  pintarTablaSegunPestana();
}

// ---------------------------------------------------------------------
// Modal de detalle (y boton para ver foto de membresia con URL firmada)
// ---------------------------------------------------------------------
function campoDetalle(etiqueta, valor) {
  if (!valor) return "";
  return `<dt>${etiqueta}</dt><dd>${valor}</dd>`;
}

function mostrarDetalle(id) {
  const v = visitasActuales.find((x) => x.id === id);
  if (!v) return;

  $("#btn-eliminar-visita").dataset.id = id;

  let html = "";
  html += campoDetalle("Folio / numero de visita", v.folio);
  html += campoDetalle("Colonia", v.colonia);

  if (v.tipo_lugar === "NEGOCIO") {
    html += campoDetalle("Negocio", v.negocio_nombre);
    html += campoDetalle("Telefono", v.negocio_telefono);
    html += campoDetalle("Direccion", [v.negocio_calle, v.negocio_cp].filter(Boolean).join(", "));
  } else if (v.tipo_lugar === "HOGAR") {
    html += campoDetalle("Direccion", [v.hogar_calle, v.hogar_cp].filter(Boolean).join(", "));
    html += campoDetalle("Telefono", v.hogar_telefono);
  } else if (v.tipo_lugar === "MODULO") {
    html += campoDetalle("Empresa", v.modulo_nombre_empresa);
    html += campoDetalle("C.P.", v.modulo_cp);
  } else if (v.tipo_lugar === "OPERADORA") {
    html += campoDetalle("Tienda", v.operadora_tienda);
  }

  html += campoDetalle("Estatus", ETIQUETAS_ESTATUS[v.estatus_visita] || v.estatus_visita);
  html += campoDetalle("Tipo de membresia", ETIQUETAS_TIPO_MEMBRESIA[v.tipo_membresia] || v.tipo_membresia);
  html += campoDetalle("Numero de membresia", v.numero_membresia);
  html += campoDetalle("Tipo de membresia complementaria", ETIQUETAS_TIPO_MEMBRESIA[v.tipo_membresia_complementaria] || v.tipo_membresia_complementaria);
  html += campoDetalle("Numero de membresia complementaria", v.numero_membresia_complementaria);
  html += campoDetalle("Fecha de cita programada", v.fecha_cita_programada);

  html += campoDetalle("Prospecto", v.prospecto_nombre);
  html += campoDetalle("Telefono del prospecto", v.prospecto_telefono);
  html += campoDetalle("Celular del prospecto", v.prospecto_celular);
  html += campoDetalle("Correo del prospecto", v.prospecto_correo);

  html += campoDetalle("Razon de no afiliacion", ETIQUETAS_RAZON[v.razon_no_afiliacion] || v.razon_no_afiliacion);
  html += campoDetalle("Probabilidad de afiliacion", v.probabilidad_afiliacion);
  html += campoDetalle("Operadora", v.operadora_tienda);
  html += campoDetalle("Es socio de la competencia", v.es_socio_competencia ? "Si" : null);
  html += campoDetalle("Identificacion a mano (socio principal)", v.ine_manual);
  html += campoDetalle("Identificacion a mano (complementaria)", v.ine2_manual);

  html += campoDetalle("Tipo de pago", ETIQUETAS_TIPO_PAGO[v.tipo_pago] || v.tipo_pago);
  html += campoDetalle("Folio de remision", v.folio_remision);
  html += campoDetalle("ID de transaccion", v.id_transaccion);
  html += campoDetalle("Monto cobrado en efectivo", v.monto_efectivo != null ? "$" + Number(v.monto_efectivo).toFixed(2) : null);
  html += campoDetalle("Recibido en oficina", v.recibido_ingresos ? ("Si, " + new Date(v.recibido_ingresos_en).toLocaleString("es-MX")) : null);

  html += campoDetalle("Comentarios", v.comentarios);

  html += campoDetalle("Ubicacion vs ruta", v.estado_ubicacion);
  html += campoDetalle("Distancia a la ruta", v.distancia_a_ruta_m != null ? Number(v.distancia_a_ruta_m).toFixed(0) + " m" : null);
  html += campoDetalle("Captura extraordinaria", v.es_extraordinaria ? "Si" : null);
  html += campoDetalle("Capturada en mostrador", v.procesada_mostrador ? ("Si, " + new Date(v.procesada_mostrador_en).toLocaleString("es-MX")) : null);

  $("#detalle-visita").innerHTML = html;

  const btnFoto = $("#btn-ver-foto");
  if (v.foto_membresia_url) {
    btnFoto.style.display = "inline-block";
    btnFoto.onclick = () => verFotoPrivada("fotos-membresia", v.foto_membresia_url);
  } else {
    btnFoto.style.display = "none";
  }

  const btnIneFrente = $("#btn-ver-ine-frente");
  if (v.foto_ine_frente_url) {
    btnIneFrente.style.display = "inline-block";
    btnIneFrente.onclick = () => verFotoPrivada("fotos-ine", v.foto_ine_frente_url);
  } else {
    btnIneFrente.style.display = "none";
  }

  const btnIneReverso = $("#btn-ver-ine-reverso");
  if (v.foto_ine_reverso_url) {
    btnIneReverso.style.display = "inline-block";
    btnIneReverso.onclick = () => verFotoPrivada("fotos-ine", v.foto_ine_reverso_url);
  } else {
    btnIneReverso.style.display = "none";
  }

  const btnFoto2 = $("#btn-ver-foto2");
  if (v.foto_membresia_complementaria_url) {
    btnFoto2.style.display = "inline-block";
    btnFoto2.onclick = () => verFotoPrivada("fotos-membresia", v.foto_membresia_complementaria_url);
  } else {
    btnFoto2.style.display = "none";
  }

  const btnIne2Frente = $("#btn-ver-ine2-frente");
  if (v.foto_ine2_frente_url) {
    btnIne2Frente.style.display = "inline-block";
    btnIne2Frente.onclick = () => verFotoPrivada("fotos-ine", v.foto_ine2_frente_url);
  } else {
    btnIne2Frente.style.display = "none";
  }

  const btnIne2Reverso = $("#btn-ver-ine2-reverso");
  if (v.foto_ine2_reverso_url) {
    btnIne2Reverso.style.display = "inline-block";
    btnIne2Reverso.onclick = () => verFotoPrivada("fotos-ine", v.foto_ine2_reverso_url);
  } else {
    btnIne2Reverso.style.display = "none";
  }

  const btnFotoFolio = $("#btn-ver-foto-folio");
  if (v.foto_folio_remision_url) {
    btnFotoFolio.style.display = "inline-block";
    btnFotoFolio.onclick = () => verFotoPrivada("fotos-ingresos", v.foto_folio_remision_url);
  } else {
    btnFotoFolio.style.display = "none";
  }

  const btnFotoTransaccion = $("#btn-ver-foto-transaccion");
  if (v.foto_id_transaccion_url) {
    btnFotoTransaccion.style.display = "inline-block";
    btnFotoTransaccion.onclick = () => verFotoPrivada("fotos-ingresos", v.foto_id_transaccion_url);
  } else {
    btnFotoTransaccion.style.display = "none";
  }

  $("#fondo-modal").style.display = "flex";
}

async function verFotoPrivada(bucket, ruta) {
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(ruta, 60);
  if (error || !data) {
    alert("No se pudo cargar la foto: " + (error ? error.message : "error desconocido"));
    return;
  }
  window.open(data.signedUrl, "_blank");
}

$("#btn-cerrar-modal").addEventListener("click", () => {
  $("#fondo-modal").style.display = "none";
});

// ---------------------------------------------------------------------
// Eliminar captura (para corregir visitas mal capturadas) -- borrado
// definitivo, solo el administrador llega aqui (panel con login propio),
// y requiere confirmacion explicita porque no hay forma de deshacerlo.
// ---------------------------------------------------------------------
$("#btn-eliminar-visita").addEventListener("click", async () => {
  const id = $("#btn-eliminar-visita").dataset.id;
  if (!id) return;

  const segura = confirm("Esto borra la captura por completo y no se puede deshacer. Seguro que quieres eliminarla?");
  if (!segura) return;

  const { error } = await sb.from("visitas_campo").delete().eq("id", id);
  if (error) {
    alert("No se pudo eliminar la captura: " + error.message);
    return;
  }

  $("#fondo-modal").style.display = "none";
  await consultarProductividad();
});

// ---------------------------------------------------------------------
// Editar captura (corregir datos sin tener que borrar y recapturar).
// Deliberadamente NO incluye tipo de lugar, direcciones, fotos ni GPS --
// ver nota en el HTML/SQL de por que se dejaron fuera.
// ---------------------------------------------------------------------
$("#btn-editar-visita").addEventListener("click", () => {
  const id = $("#btn-eliminar-visita").dataset.id;
  const v = visitasActuales.find((x) => x.id === id);
  if (!v) return;

  $("#btn-guardar-edicion").dataset.id = id;
  $("#ed-estatus").value = v.estatus_visita || "V";
  $("#ed-tipo-membresia").value = v.tipo_membresia || "";
  $("#ed-numero-membresia").value = v.numero_membresia || "";
  $("#ed-tipo-membresia2").value = v.tipo_membresia_complementaria || "";
  $("#ed-numero-membresia2").value = v.numero_membresia_complementaria || "";
  $("#ed-colonia").value = v.colonia || "";
  $("#ed-prospecto-nombre").value = v.prospecto_nombre || "";
  $("#ed-prospecto-celular").value = v.prospecto_celular || "";
  $("#ed-prospecto-correo").value = v.prospecto_correo || "";
  $("#ed-fecha-cita").value = v.fecha_cita_programada || "";
  $("#ed-razon").value = v.razon_no_afiliacion || "";
  $("#ed-probabilidad").value = v.probabilidad_afiliacion || "";
  $("#ed-competencia").value = v.es_socio_competencia ? "SI" : "NO";
  $("#ed-comentarios").value = v.comentarios || "";
  $("#msg-editar-visita").textContent = "";
  $("#msg-editar-visita").className = "";

  $("#fondo-modal").style.display = "none";
  $("#fondo-modal-editar").style.display = "flex";
});

$("#btn-cancelar-edicion").addEventListener("click", () => {
  $("#fondo-modal-editar").style.display = "none";
});

$("#btn-guardar-edicion").addEventListener("click", async () => {
  const id = $("#btn-guardar-edicion").dataset.id;
  const msg = $("#msg-editar-visita");
  msg.className = "";
  msg.textContent = "Guardando...";

  const { error } = await sb.from("visitas_campo").update({
    estatus_visita: $("#ed-estatus").value,
    tipo_membresia: $("#ed-tipo-membresia").value || null,
    numero_membresia: $("#ed-numero-membresia").value.trim() || null,
    tipo_membresia_complementaria: $("#ed-tipo-membresia2").value || null,
    numero_membresia_complementaria: $("#ed-numero-membresia2").value.trim() || null,
    colonia: $("#ed-colonia").value.trim() || null,
    prospecto_nombre: $("#ed-prospecto-nombre").value.trim() || null,
    prospecto_celular: $("#ed-prospecto-celular").value.trim() || null,
    prospecto_correo: $("#ed-prospecto-correo").value.trim() || null,
    fecha_cita_programada: $("#ed-fecha-cita").value || null,
    razon_no_afiliacion: $("#ed-razon").value || null,
    probabilidad_afiliacion: $("#ed-probabilidad").value || null,
    es_socio_competencia: $("#ed-competencia").value === "SI",
    comentarios: $("#ed-comentarios").value.trim() || null,
  }).eq("id", id);

  if (error) {
    msg.className = "error";
    msg.textContent = "No se pudo guardar: " + error.message;
    return;
  }

  $("#fondo-modal-editar").style.display = "none";
  await consultarProductividad();
});

// ---------------------------------------------------------------------
// Exportar Excel con 2 pestanas: (1) el detalle de siempre, y (2) una
// hoja ya acomodada columna-por-columna como el Master de Captura_Ventas
// de preapertura, lista para copiar y pegar.
//
// Pedido de Alex (2026-12-30): usa este export para (a) capturar el alta
// en Membresia Express -- sigue siendo manual, la iPad de Sam's Club no
// se puede conectar y no se busca que eso pase -- y (b) vaciar lo mismo a
// mano en Master_Ventas_Preapertura_SamsClub_PN.xlsx, pestana
// Captura_Ventas. La pestana 2 de aqui elimina lo tedioso de (b).
// ---------------------------------------------------------------------
function canalVentaCaptura(v) {
  if (v.tipo_lugar === "HOGAR" || v.tipo_lugar === "NEGOCIO") return "C";
  if (v.tipo_lugar === "MODULO") return "PI";
  if (v.tipo_lugar === "OPERADORA") return "O";
  return "";
}

function tipoMembresiaCaptura(v) {
  if (v.tipo_membresia === "CLUB") return "Afiliacion Club";
  if (v.tipo_membresia === "PLUS") return "Afiliacion Plus";
  return "";
}

function registroComplementarioCaptura(v) {
  if (!v.tipo_membresia_complementaria) return "";
  const etiqueta = ETIQUETAS_TIPO_MEMBRESIA[v.tipo_membresia_complementaria] || v.tipo_membresia_complementaria;
  return (etiqueta + " " + (v.numero_membresia_complementaria || "")).trim();
}

// Cuando ya se identifico al titular con foto de INE o a mano, visita.js
// oculta y VACIA el campo "Nombre del prospecto" para no repetir captura
// (ver actualizarCampoNombreProspecto en visita-membresia.js) -- por eso
// el nombre real puede venir en prospecto_nombre O en ine_manual, nunca
// hay que asumir solo el primero.
function nombreTitularCaptura(v) {
  return v.prospecto_nombre || v.ine_manual || "";
}

$("#btn-exportar-membresias").addEventListener("click", () => {
  const vendidas = visitasActuales.filter((v) => v.estatus_visita === "V");

  if (vendidas.length === 0) {
    alert("No hay visitas 'Vendida' en los resultados actuales para exportar.");
    return;
  }

  const fechaArchivo = $("#f-fecha").value || "reporte";

  // --- Pestana 1: el mismo detalle completo de siempre (ahora en Excel) ---
  const encabezadosDetalle = [
    "Fecha", "Hora", "Numero de empleado", "Asociado", "Tipo de membresia", "Numero de membresia",
    "Tipo de membresia complementaria", "Numero de membresia complementaria",
    "Colonia", "Tipo de lugar", "Nombre del socio", "Telefono", "Correo",
    "Es socio de la competencia", "Captura extraordinaria", "Capturada en mostrador",
  ];
  const filasDetalle = vendidas.map((v) => [
    v.fecha,
    new Date(v.creado_en).toLocaleTimeString("es-MX"),
    v.numero_empleado,
    v.empleados ? v.empleados.nombre_completo : "",
    ETIQUETAS_TIPO_MEMBRESIA[v.tipo_membresia] || v.tipo_membresia || "",
    v.numero_membresia || "",
    ETIQUETAS_TIPO_MEMBRESIA[v.tipo_membresia_complementaria] || v.tipo_membresia_complementaria || "",
    v.numero_membresia_complementaria || "",
    v.colonia || "",
    v.tipo_lugar,
    nombreTitularCaptura(v),
    v.prospecto_telefono || v.prospecto_celular || "",
    v.prospecto_correo || "",
    v.es_socio_competencia ? "Si" : "No",
    v.es_extraordinaria ? "Si" : "No",
    v.procesada_mostrador ? "Si" : "No",
  ]);

  // --- Pestana 2: mismo orden de columnas que Captura_Ventas del Master
  // (Fecha, Numero_Asociado, Nombre_Asociado, Canal_Venta, Tipo_Membresia,
  // Nombre_Titular, Telefono_Titular, Monto_Venta, Aplico_Cupon,
  // Registro_Complementario, ID_Empresa_PI, Colonia_Cambaceo,
  // Determinante_Operadora). La columna Nombre_Asociado se deja VACIA a
  // proposito -- alla es una formula automatica (BUSCARV del nombre), y si
  // se pega encima se borra.
  const encabezadosCaptura = [
    "Fecha", "Numero_Asociado", "Nombre_Asociado (NO PEGAR -- formula)", "Canal_Venta",
    "Tipo_Membresia", "Nombre_Titular", "Telefono_Titular", "Monto_Venta", "Aplico_Cupon",
    "Registro_Complementario", "ID_Empresa_PI", "Colonia_Cambaceo", "Determinante_Operadora",
  ];
  const filasCaptura = vendidas.map((v) => [
    v.fecha,
    v.numero_empleado,
    "",
    canalVentaCaptura(v),
    tipoMembresiaCaptura(v),
    nombreTitularCaptura(v),
    v.prospecto_telefono || v.prospecto_celular || "",
    "",
    "",
    registroComplementarioCaptura(v),
    v.tipo_lugar === "MODULO" ? (v.modulo_nombre_empresa || "") : "",
    (v.tipo_lugar === "HOGAR" || v.tipo_lugar === "NEGOCIO") ? (v.colonia || "") : "",
    v.tipo_lugar === "OPERADORA" ? (v.operadora_tienda || "") : "",
  ]);

  const notaCaptura = [
    "Pega esto en la hoja Captura_Ventas del Master, empezando en la primera fila vacia.",
    "OJO: pega en DOS pasos para no pisar la formula de Nombre_Asociado (columna C):",
    "  1) Selecciona A2 de Captura_Ventas y pega solo las columnas A y B de aqui.",
    "  2) Selecciona D2 de Captura_Ventas y pega las columnas D a M de aqui.",
    "Monto_Venta y Aplico_Cupon quedan vacios -- Mini Ruta Movil no captura precio ni cupon, llenalos a mano.",
  ];

  const hojaCaptura = [
    ...notaCaptura.map((linea) => [linea]),
    [],
    encabezadosCaptura,
    ...filasCaptura,
  ];

  const wsDetalle = XLSX.utils.aoa_to_sheet([encabezadosDetalle, ...filasDetalle]);
  const wsCaptura = XLSX.utils.aoa_to_sheet(hojaCaptura);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsDetalle, "Membresias Vendidas");
  XLSX.utils.book_append_sheet(wb, wsCaptura, "Para Captura_Ventas");
  XLSX.writeFile(wb, `membresias_vendidas_${fechaArchivo}.xlsx`);
});

verificarSesion();
