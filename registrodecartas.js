// GEORECON 2.0 - Registro de Cartas (Coordinadora de Membresias)
// Digitaliza el formato en papel "DATOS, HISTORIAL Y SEGUIMIENTO DE GRUPOS
// CALIFICADOS". Mismo patron sin-login que asociado.js: se identifica con su
// numero de empleado (debe existir en el catalogo de empleados, dado de alta
// por el admin) y todo se guarda via funciones RPC "security definer".

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (sel) => document.querySelector(sel);

const ETIQUETAS_RESULTADO = {
  PENDIENTE: "Pendiente", CARTA_ENTREGADA: "Carta entregada", EN_SEGUIMIENTO: "En seguimiento",
  INTERESADO: "Interesado", NO_INTERESADO: "No interesado", MODULO_PROGRAMADO: "Modulo programado",
  MODULO_REALIZADO: "Modulo realizado", SIN_RESPUESTA: "Sin respuesta",
};

const ETIQUETAS_FORMA_CONTACTO = {
  ENTREGA_CARTA: "Entrega de carta", VISITA_PRESENCIAL: "Visita presencial",
  CORREO_ELECTRONICO: "Correo electronico", TELEFONO_FAX: "Telefono/Fax",
  POSTERS_ROTULOS: "Posters y rotulos", INSERTO_RECIBO_NOMINA: "Inserto en recibo de nomina",
  MEMO_AVISO: "Memo/aviso", OPEN_HOUSE_TOUR: "Open house/Tour",
};

const pantallaNumero = $("#pantalla-numero");
const pantallaLista = $("#pantalla-lista");
const pantallaFormGrupo = $("#pantalla-form-grupo");
const pantallaDetalle = $("#pantalla-detalle");

let numeroEmpleadoActual = null;
let grupoActual = null; // fila completa del grupo abierto actualmente
let grupoEnEdicion = null; // si no es null, el form de grupo esta en modo edicion

function ocultarTodo() {
  pantallaNumero.style.display = "none";
  pantallaLista.style.display = "none";
  pantallaFormGrupo.style.display = "none";
  pantallaDetalle.style.display = "none";
}

// ---------------------------------------------------------------------
// Paso 1: identificarse con numero de empleado
// ---------------------------------------------------------------------
$("#btn-entrar").addEventListener("click", entrar);
$("#numero-empleado").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter") entrar();
});

function entrar() {
  const numero = $("#numero-empleado").value.trim();
  const errorBox = $("#numero-error");
  errorBox.textContent = "";

  if (!numero) {
    errorBox.textContent = "Escribe tu numero de empleado.";
    return;
  }

  numeroEmpleadoActual = numero;
  mostrarListaGrupos();
}

// ---------------------------------------------------------------------
// Paso 2: lista / busqueda de grupos calificados
// ---------------------------------------------------------------------
async function mostrarListaGrupos(textoBusqueda) {
  ocultarTodo();
  pantallaLista.style.display = "block";
  $("#titulo-lista").textContent = textoBusqueda ? "Resultados de la busqueda" : "Mis grupos calificados";

  const { data, error } = await sb.rpc("buscar_grupos_calificados", {
    p_numero_empleado: numeroEmpleadoActual,
    p_texto: textoBusqueda || null,
  });

  const lista = $("#lista-grupos");
  const vacio = $("#vacio-lista");
  lista.innerHTML = "";

  if (error) {
    vacio.style.display = "block";
    vacio.textContent = "No se pudo consultar: " + error.message;
    return;
  }

  if (!data || data.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = textoBusqueda
      ? "No se encontro ningun grupo con ese nombre."
      : "Todavia no tienes grupos calificados registrados. Usa el boton de abajo para dar de alta el primero.";
    return;
  }

  vacio.style.display = "none";
  data.forEach((grupo) => {
    const fila = document.createElement("div");
    fila.className = "fila-grupo";
    fila.innerHTML = `
      <div class="nombre">${grupo.nombre_comercial}</div>
      <div class="detalle">${grupo.persona_contacto || "Sin contacto registrado"} ${grupo.telefono ? "· " + grupo.telefono : ""}</div>
    `;
    fila.addEventListener("click", () => abrirDetalleGrupo(grupo));
    lista.appendChild(fila);
  });
}

let temporizadorBusqueda = null;
$("#texto-busqueda").addEventListener("input", () => {
  clearTimeout(temporizadorBusqueda);
  const texto = $("#texto-busqueda").value.trim();
  temporizadorBusqueda = setTimeout(() => mostrarListaGrupos(texto), 350);
});

// ---------------------------------------------------------------------
// Alta / edicion de un grupo calificado
// ---------------------------------------------------------------------
$("#btn-nuevo-grupo").addEventListener("click", () => abrirFormGrupo(null));
$("#btn-cerrar-form-grupo").addEventListener("click", () => {
  if (grupoActual) {
    abrirDetalleGrupo(grupoActual);
  } else {
    mostrarListaGrupos($("#texto-busqueda").value.trim());
  }
});
$("#btn-editar-grupo").addEventListener("click", () => abrirFormGrupo(grupoActual));

function abrirFormGrupo(grupo) {
  ocultarTodo();
  pantallaFormGrupo.style.display = "block";
  grupoEnEdicion = grupo;
  $("#form-grupo").reset();
  $("#bloque-g-numero-membresia").style.display = "none";
  $("#msg-grupo").textContent = "";
  $("#msg-grupo").className = "";

  $("#titulo-form-grupo").textContent = grupo ? "Editar grupo calificado" : "Nuevo grupo calificado";

  if (grupo) {
    $("#g-nombre-comercial").value = grupo.nombre_comercial || "";
    $("#g-razon-social").value = grupo.razon_social || "";
    $("#g-domicilio").value = grupo.domicilio || "";
    $("#g-telefono").value = grupo.telefono || "";
    $("#g-correo").value = grupo.correo_electronico || "";
    $("#g-persona-contacto").value = grupo.persona_contacto || "";
    $("#g-puesto-contacto").value = grupo.puesto_contacto || "";
    $("#g-presidente-dueno").value = grupo.presidente_dueno || "";
    $("#g-gerente-compras").value = grupo.gerente_compras || "";
    $("#g-numero-integrantes").value = grupo.numero_integrantes || "";
    $("#g-numero-empleados-potenciales").value = grupo.numero_empleados_potenciales || "";
    $("#g-numero-membresia").value = grupo.numero_membresia_negocio || "";

    marcarRadio("g-tiene-membresia", grupo.tiene_membresia_negocio ? "SI" : "NO");
    marcarRadio("g-proveedor-walmart", grupo.es_proveedor_walmart ? "SI" : "NO");
    $("#bloque-g-numero-membresia").style.display = grupo.tiene_membresia_negocio ? "block" : "none";
  }
}

function marcarRadio(nombre, valor) {
  const radio = document.querySelector(`input[name="${nombre}"][value="${valor}"]`);
  if (radio) radio.checked = true;
}

function valorRadio(nombre) {
  const marcado = document.querySelector(`input[name="${nombre}"]:checked`);
  return marcado ? marcado.value : null;
}

document.querySelectorAll('input[name="g-tiene-membresia"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    $("#bloque-g-numero-membresia").style.display = valorRadio("g-tiene-membresia") === "SI" ? "block" : "none";
  });
});

$("#btn-guardar-grupo").addEventListener("click", async () => {
  const msg = $("#msg-grupo");
  const nombreComercial = $("#g-nombre-comercial").value.trim();

  if (!nombreComercial) {
    msg.className = "error";
    msg.textContent = "El nombre comercial del grupo es obligatorio.";
    return;
  }

  msg.className = "";
  msg.textContent = "Guardando...";
  $("#btn-guardar-grupo").disabled = true;

  const payload = {
    p_nombre_comercial: nombreComercial,
    p_razon_social: $("#g-razon-social").value.trim() || null,
    p_domicilio: $("#g-domicilio").value.trim() || null,
    p_telefono: $("#g-telefono").value.trim() || null,
    p_correo_electronico: $("#g-correo").value.trim() || null,
    p_persona_contacto: $("#g-persona-contacto").value.trim() || null,
    p_puesto_contacto: $("#g-puesto-contacto").value.trim() || null,
    p_presidente_dueno: $("#g-presidente-dueno").value.trim() || null,
    p_gerente_compras: $("#g-gerente-compras").value.trim() || null,
    p_numero_integrantes: $("#g-numero-integrantes").value ? parseInt($("#g-numero-integrantes").value, 10) : null,
    p_numero_empleados_potenciales: $("#g-numero-empleados-potenciales").value ? parseInt($("#g-numero-empleados-potenciales").value, 10) : null,
    p_tiene_membresia_negocio: valorRadio("g-tiene-membresia") === "SI",
    p_numero_membresia_negocio: $("#g-numero-membresia").value.trim() || null,
    p_es_proveedor_walmart: valorRadio("g-proveedor-walmart") === "SI",
    p_numero_empleado_coordinador: numeroEmpleadoActual,
    p_id: grupoEnEdicion ? grupoEnEdicion.id : null,
  };

  const { data: nuevoId, error } = await sb.rpc("registrar_grupo_calificado", payload);

  $("#btn-guardar-grupo").disabled = false;

  if (error) {
    msg.className = "error";
    msg.textContent = "No se pudo guardar: " + error.message;
    return;
  }

  msg.className = "ok";
  msg.textContent = "Grupo calificado guardado correctamente.";

  const { data: grupoFresco } = await sb.rpc("buscar_grupos_calificados", {
    p_numero_empleado: numeroEmpleadoActual,
    p_texto: nombreComercial,
  });
  const encontrado = (grupoFresco || []).find((g) => g.id === nuevoId) || (grupoFresco || [])[0];

  setTimeout(() => {
    if (encontrado) {
      abrirDetalleGrupo(encontrado);
    } else {
      mostrarListaGrupos();
    }
  }, 900);
});

// ---------------------------------------------------------------------
// Detalle de un grupo + historial de seguimiento
// ---------------------------------------------------------------------
$("#btn-cerrar-detalle").addEventListener("click", () => mostrarListaGrupos($("#texto-busqueda").value.trim()));

async function abrirDetalleGrupo(grupo) {
  grupoActual = grupo;
  ocultarTodo();
  pantallaDetalle.style.display = "block";
  $("#titulo-detalle").textContent = grupo.nombre_comercial;
  resetearFormSeguimiento();
  pintarInfoGrupo(grupo);
  await cargarHistorial(grupo.id);
}

function campoInfo(etiqueta, valor) {
  if (!valor && valor !== 0) return "";
  return `<dt>${etiqueta}</dt><dd>${valor}</dd>`;
}

function pintarInfoGrupo(grupo) {
  let html = "";
  html += campoInfo("Razon social", grupo.razon_social);
  html += campoInfo("Domicilio", grupo.domicilio);
  html += campoInfo("Telefono", grupo.telefono);
  html += campoInfo("Correo", grupo.correo_electronico);
  html += campoInfo("Contacto", [grupo.persona_contacto, grupo.puesto_contacto].filter(Boolean).join(" -- "));
  html += campoInfo("Presidente/Dueno", grupo.presidente_dueno);
  html += campoInfo("Gerente de compras", grupo.gerente_compras);
  html += campoInfo("Integrantes aprox.", grupo.numero_integrantes);
  html += campoInfo("Empleados potenciales (techo de saturacion)", grupo.numero_empleados_potenciales);
  html += campoInfo("Membresia de negocio", grupo.tiene_membresia_negocio ? ("Si" + (grupo.numero_membresia_negocio ? " (" + grupo.numero_membresia_negocio + ")" : "")) : "No");
  html += campoInfo("Proveedor de Walmart", grupo.es_proveedor_walmart ? "Si" : "No");
  $("#info-grupo").innerHTML = html;
}

async function cargarHistorial(grupoId) {
  const contenedor = $("#historial-grupo");
  const vacio = $("#vacio-historial");
  contenedor.innerHTML = "";

  const { data, error } = await sb.rpc("listar_seguimientos_grupo", { p_grupo_id: grupoId });

  if (error || !data || data.length === 0) {
    vacio.style.display = "block";
    if (error) vacio.textContent = "No se pudo cargar el historial: " + error.message;
    return;
  }

  vacio.style.display = "none";
  data.forEach((evento) => {
    const formas = (evento.formas_contacto || []).map((f) => ETIQUETAS_FORMA_CONTACTO[f] || f).join(", ");
    const div = document.createElement("div");
    div.className = "evento";
    let moduloHtml = "";
    if (evento.resultado === "MODULO_REALIZADO") {
      const partes = [];
      if (evento.modulo_asociado_nombre) partes.push("Asociado: " + evento.modulo_asociado_nombre);
      if (evento.modulo_horario) partes.push("Horario: " + evento.modulo_horario);
      if (evento.modulo_resultado_monto != null) partes.push("Resultado: $" + Number(evento.modulo_resultado_monto).toLocaleString("es-MX"));
      if (evento.modulo_numero_membresias != null) partes.push("Membresias: " + evento.modulo_numero_membresias);
      if (partes.length) moduloHtml = `<div class="obs">${partes.join(" · ")}</div>`;
    }
    div.innerHTML = `
      <div class="fecha">${evento.fecha}${evento.proxima_fecha_seguimiento ? " · Proximo seguimiento: " + evento.proxima_fecha_seguimiento : ""}</div>
      <div class="resultado">${ETIQUETAS_RESULTADO[evento.resultado] || evento.resultado}</div>
      ${formas ? `<div class="formas">${formas}</div>` : ""}
      ${evento.observaciones ? `<div class="obs">${evento.observaciones}</div>` : ""}
      ${moduloHtml}
    `;
    contenedor.appendChild(div);
  });
}

// ---------------------------------------------------------------------
// Nuevo seguimiento
// ---------------------------------------------------------------------
$("#s-resultado").addEventListener("change", () => {
  $("#bloque-modulo-resultado").style.display = $("#s-resultado").value === "MODULO_REALIZADO" ? "block" : "none";
});

function resetearFormSeguimiento() {
  $("#form-nuevo-seguimiento").reset();
  $("#bloque-modulo-resultado").style.display = "none";
  $("#msg-seguimiento").textContent = "";
  $("#msg-seguimiento").className = "";
}

$("#btn-guardar-seguimiento").addEventListener("click", async () => {
  const msg = $("#msg-seguimiento");
  const resultado = $("#s-resultado").value;
  const formasMarcadas = Array.from(document.querySelectorAll('#form-nuevo-seguimiento input[type=checkbox]:checked')).map((c) => c.value);

  if (!resultado) {
    msg.className = "error";
    msg.textContent = "Elige el resultado de este seguimiento.";
    return;
  }
  if (formasMarcadas.length === 0) {
    msg.className = "error";
    msg.textContent = "Marca al menos una forma de contacto/seguimiento usada.";
    return;
  }

  msg.className = "";
  msg.textContent = "Guardando...";
  $("#btn-guardar-seguimiento").disabled = true;

  const payload = {
    p_grupo_id: grupoActual.id,
    p_numero_empleado: numeroEmpleadoActual,
    p_formas_contacto: formasMarcadas,
    p_resultado: resultado,
    p_observaciones: $("#s-observaciones").value.trim() || null,
    p_proxima_fecha_seguimiento: $("#s-proxima-fecha").value || null,
    p_modulo_asociado_nombre: resultado === "MODULO_REALIZADO" ? ($("#s-modulo-asociado").value.trim() || null) : null,
    p_modulo_horario: resultado === "MODULO_REALIZADO" ? ($("#s-modulo-horario").value.trim() || null) : null,
    p_modulo_resultado_monto: resultado === "MODULO_REALIZADO" && $("#s-modulo-monto").value ? parseFloat($("#s-modulo-monto").value) : null,
    p_modulo_numero_membresias: resultado === "MODULO_REALIZADO" && $("#s-modulo-membresias").value ? parseInt($("#s-modulo-membresias").value, 10) : null,
  };

  const { error } = await sb.rpc("registrar_seguimiento_carta", payload);

  $("#btn-guardar-seguimiento").disabled = false;

  if (error) {
    msg.className = "error";
    msg.textContent = "No se pudo guardar: " + error.message;
    return;
  }

  msg.className = "ok";
  msg.textContent = "Seguimiento guardado correctamente.";
  setTimeout(async () => {
    resetearFormSeguimiento();
    await cargarHistorial(grupoActual.id);
  }, 900);
});
