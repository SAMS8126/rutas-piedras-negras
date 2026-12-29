// GEORECON 2.0 - "Ver mis registros de hoy" en el panel del asociado.
// Permite revisar y borrar (SOLO del dia de hoy) una captura mal hecha,
// sin tener que pedirle al administrador que lo haga por /productividad.
//
// Depende de globals de asociado.js: sb, $, numeroEmpleadoActual.

const ETIQUETAS_ESTATUS_MIO = {
  V: "Vendida", RC: "Reconcertar cita", CP: "Cita programada",
  SS: "Ya es socio", ND: "No estaba el dueno", NI: "No interesado",
};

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

  if (!data || data.length === 0) {
    contenedor.innerHTML = "<p>Todavia no tienes ninguna captura hoy.</p>";
    return;
  }

  contenedor.innerHTML = "";
  data.forEach((v) => {
    const fila = document.createElement("div");
    fila.className = "fila-registro";
    fila.innerHTML = `
      <div>
        <div style="font-weight:700;">${new Date(v.creado_en).toLocaleTimeString("es-MX")} -- ${ETIQUETAS_ESTATUS_MIO[v.estatus_visita] || v.estatus_visita}</div>
        <div style="font-size:12.5px; color:var(--gris);">${lugarDeVisita(v)}${v.numero_membresia ? " -- Membresia " + v.numero_membresia : ""}${v.prospecto_nombre ? " -- " + v.prospecto_nombre : ""}</div>
      </div>
      <button type="button" class="btn-borrar-registro" data-id="${v.id}">Eliminar</button>
    `;
    contenedor.appendChild(fila);
  });

  contenedor.querySelectorAll(".btn-borrar-registro").forEach((btn) => {
    btn.addEventListener("click", () => eliminarMiRegistro(btn.dataset.id));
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
