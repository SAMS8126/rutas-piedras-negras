// GEORECON 2.0 - "Ver mis registros de hoy" en el panel del asociado.
// Permite revisar, editar y borrar (SOLO del dia de hoy) una captura mal
// hecha, sin tener que pedirle al administrador que lo haga por
// /productividad.
//
// Depende de globals de asociado.js: sb, $, numeroEmpleadoActual.

const ETIQUETAS_ESTATUS_MIO = {
  V: "Vendida", RC: "Reconcertar cita", CP: "Cita programada",
  SS: "Ya es socio", ND: "No estaba el dueno", NI: "No interesado",
};

let misRegistrosActuales = [];

function lugarDeVisita(v) {
  if (v.tipo_lugar === "NEGOCIO") return v.negocio_nombre || "Negocio";
  if (v.tipo_lugar === "HOGAR") return v.hogar_calle || "Hogar";
  if (v.tipo_lugar === "MODULO") return v.modulo_nombre_empresa || "Modulo";
  if (v.tipo_lugar === "OPERADORA") return v.operadora_tienda || "Operadora";
  return v.colonia || "";
}

async function cargarMisRegistros() {
  const contenedor = $("#lista-mis-registros");
  contenedor.innerHTML = "<p>Cargando...</p>";

  const { data, error } = await sb.rpc("obtener_mis_visitas_hoy", {
    p_numero_empleado: numeroEmpleadoActual,
  });

  if (error) {
    contenedor.innerHTML = `<p style="color:#b91c1c;">No se pudieron cargar tus registros: ${error.message}</p>`;
    return;
  }

  misRegistrosActuales = data || [];

  if (misRegistrosActuales.length === 0) {
    contenedor.innerHTML = "<p>Todavia no tienes ninguna captura hoy.</p>";
    return;
  }

  contenedor.innerHTML = "";
  misRegistrosActuales.forEach((v) => {
    const fila = document.createElement("div");
    fila.className = "fila-registro";
    fila.innerHTML = `
      <div>
        <div style="font-weight:700;">${new Date(v.creado_en).toLocaleTimeString("es-MX")} -- ${ETIQUETAS_ESTATUS_MIO[v.estatus_visita] || v.estatus_visita}</div>
        <div style="font-size:12.5px; color:var(--gris);">${lugarDeVisita(v)}${v.numero_membresia ? " -- Membresia " + v.numero_membresia : ""}${v.prospecto_nombre ? " -- " + v.prospecto_nombre : ""}</div>
      </div>
      <div style="display:flex; gap:6px; flex-shrink:0;">
        <button type="button" class="btn-editar-registro" data-id="${v.id}">Editar</button>
        <button type="button" class="btn-borrar-registro" data-id="${v.id}">Eliminar</button>
      </div>
    `;
    contenedor.appendChild(fila);
  });

  contenedor.querySelectorAll(".btn-borrar-registro").forEach((btn) => {
    btn.addEventListener("click", () => eliminarMiRegistro(btn.dataset.id));
  });
  contenedor.querySelectorAll(".btn-editar-registro").forEach((btn) => {
    btn.addEventListener("click", () => abrirEdicionMiRegistro(btn.dataset.id));
  });
}

async function eliminarMiRegistro(id) {
  const segura = confirm("Vas a eliminar esta captura y no se puede deshacer. Seguro?");
  if (!segura) return;

  const { error } = await sb.rpc("eliminar_mi_visita_hoy", {
    p_numero_empleado: numeroEmpleadoActual,
    p_visita_id: id,
  });

  if (error) {
    alert("No se pudo eliminar: " + error.message);
    return;
  }

  await cargarMisRegistros();
  if (typeof actualizarContadorVisitas === "function") actualizarContadorVisitas();
}

$("#btn-mis-registros").addEventListener("click", async () => {
  $("#modal-mis-registros").style.display = "flex";
  await cargarMisRegistros();
});

$("#btn-cerrar-mis-registros").addEventListener("click", () => {
  $("#modal-mis-registros").style.display = "none";
});

// ---------------------------------------------------------------------
// Editar un registro de hoy (no incluye tipo de lugar, fotos ni GPS --
// para eso hay que borrar y volver a capturar).
// ---------------------------------------------------------------------
function abrirEdicionMiRegistro(id) {
  const v = misRegistrosActuales.find((x) => x.id === id);
  if (!v) return;

  $("#btn-guardar-edicion-registro").dataset.id = id;
  $("#er-estatus").value = v.estatus_visita || "V";
  $("#er-tipo-membresia").value = v.tipo_membresia || "";
  $("#er-numero-membresia").value = v.numero_membresia || "";
  $("#er-tipo-membresia2").value = v.tipo_membresia_complementaria || "";
  $("#er-numero-membresia2").value = v.numero_membresia_complementaria || "";
  $("#er-colonia").value = v.colonia || "";
  $("#er-prospecto-nombre").value = v.prospecto_nombre || "";
  $("#er-prospecto-celular").value = v.prospecto_celular || "";
  $("#er-prospecto-correo").value = v.prospecto_correo || "";
  $("#er-fecha-cita").value = v.fecha_cita_programada || "";
  $("#er-razon").value = v.razon_no_afiliacion || "";
  $("#er-probabilidad").value = v.probabilidad_afiliacion || "";
  $("#er-competencia").value = v.es_socio_competencia ? "SI" : "NO";
  $("#er-comentarios").value = v.comentarios || "";
  $("#msg-editar-registro").textContent = "";

  $("#modal-mis-registros").style.display = "none";
  $("#modal-editar-registro").style.display = "flex";
}

$("#btn-cancelar-edicion-registro").addEventListener("click", () => {
  $("#modal-editar-registro").style.display = "none";
  $("#modal-mis-registros").style.display = "flex";
});

$("#btn-guardar-edicion-registro").addEventListener("click", async () => {
  const id = $("#btn-guardar-edicion-registro").dataset.id;
  const msg = $("#msg-editar-registro");
  msg.textContent = "Guardando...";
  msg.style.color = "";

  const { error } = await sb.rpc("actualizar_mi_visita_hoy", {
    p_numero_empleado: numeroEmpleadoActual,
    p_visita_id: id,
    p_estatus_visita: $("#er-estatus").value,
    p_tipo_membresia: $("#er-tipo-membresia").value || null,
    p_numero_membresia: $("#er-numero-membresia").value.trim() || null,
    p_tipo_membresia_complementaria: $("#er-tipo-membresia2").value || null,
    p_numero_membresia_complementaria: $("#er-numero-membresia2").value.trim() || null,
    p_colonia: $("#er-colonia").value.trim() || null,
    p_prospecto_nombre: $("#er-prospecto-nombre").value.trim() || null,
    p_prospecto_celular: $("#er-prospecto-celular").value.trim() || null,
    p_prospecto_correo: $("#er-prospecto-correo").value.trim() || null,
    p_fecha_cita_programada: $("#er-fecha-cita").value || null,
    p_razon_no_afiliacion: $("#er-razon").value || null,
    p_probabilidad_afiliacion: $("#er-probabilidad").value || null,
    p_es_socio_competencia: $("#er-competencia").value === "SI",
    p_comentarios: $("#er-comentarios").value.trim() || null,
  });

  if (error) {
    msg.style.color = "#b91c1c";
    msg.textContent = "No se pudo guardar: " + error.message;
    return;
  }

  $("#modal-editar-registro").style.display = "none";
  $("#modal-mis-registros").style.display = "flex";
  await cargarMisRegistros();
});
