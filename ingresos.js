// GEORECON 2.0 - Panel de ingresos: conciliacion del cobro de membresias
// vendidas en campo (Efectivo / BillPocket / Pago en linea), agrupado por
// manada, con boton "Recibido" para ir cuadrando el dinero que entra a
// oficina. Es un control DISTINTO del estatus de campo y de "Capturada en
// mostrador" (eso es "ya lo metimos al sistema real"; esto es "ya nos
// entregaron/verificamos el dinero"). El alta en Membresia Express sigue
// siendo manual -- este panel no se conecta a eso.

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel) => document.querySelector(sel);

const pantallaLogin = $("#pantalla-login");
const panel = $("#panel");
const btnLogout = $("#btn-logout");
const loginError = $("#login-error");

const ETIQUETAS_TIPO_MEMBRESIA = { CLUB: "Club", PLUS: "Plus" };
const ETIQUETAS_TIPO_PAGO = { EFECTIVO: "Efectivo", BILLPOCKET: "BillPocket", PAGO_EN_LINEA: "Pago en linea" };

// Orden fijo en el que siempre se muestran los grupos (mismo orden en que
// aparecen en Roles de plantilla.xlsx). "SIN_MANADA" va al final -- gente
// sin grupo asignado todavia (roster desactualizado, nuevo ingreso, etc.)
// nunca debe desaparecer silenciosamente del panel.
const ORDEN_MANADA = ["Amarilla", "Azul", "Naranja", "Roja", "Turquesa", "Verde", "SIN_MANADA"];

function claveManada(v) {
  return (v.empleados && v.empleados.manada) || "SIN_MANADA";
}

function etiquetaManada(clave) {
  return clave === "SIN_MANADA" ? "Sin manada asignada" : clave;
}

// ---------------------------------------------------------------------
// Sesion / login (mismo patron que productividad.js)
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
$("#btn-consultar-ingresos").addEventListener("click", consultarIngresos);

let visitasActuales = [];
let pestanaActual = "pendientes"; // "pendientes" | "recibidos"

async function consultarIngresos() {
  const vacioResumen = $("#vacio-resumen");
  const vacioTabla = $("#vacio-tabla");

  let query = sb
    .from("visitas_campo")
    .select("*, empleados(nombre_completo, manada)")
    .eq("estatus_visita", "V")
    .order("creado_en", { ascending: true });

  const desde = $("#f-fecha-desde").value;
  if (desde) query = query.gte("fecha", desde);

  const hasta = $("#f-fecha-hasta").value;
  if (hasta) query = query.lte("fecha", hasta);

  const empleado = $("#f-empleado").value.trim();
  if (empleado) query = query.eq("numero_empleado", empleado);

  const { data, error } = await query;

  if (error) {
    vacioResumen.style.display = "block";
    vacioResumen.textContent = "Error al consultar: " + error.message;
    vacioTabla.style.display = "block";
    vacioTabla.textContent = "Error al consultar: " + error.message;
    $("#tabla-resumen").style.display = "none";
    $("#tabla-ingresos").style.display = "none";
    return;
  }

  const manadaFiltro = $("#f-manada").value;
  let visitas = data || [];
  if (manadaFiltro) {
    visitas = visitas.filter((v) => claveManada(v) === manadaFiltro);
  }

  visitas.sort((a, b) => {
    const ordenA = ORDEN_MANADA.indexOf(claveManada(a));
    const ordenB = ORDEN_MANADA.indexOf(claveManada(b));
    if (ordenA !== ordenB) return ordenA - ordenB;
    if (a.numero_empleado !== b.numero_empleado) return a.numero_empleado.localeCompare(b.numero_empleado);
    return new Date(a.creado_en) - new Date(b.creado_en);
  });

  visitasActuales = visitas;
  pintarResumenPorAsociado(visitasActuales);
  pintarResumenCobro(visitasActuales);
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
    pestanaActual === "recibidos" ? v.recibido_ingresos : !v.recibido_ingresos
  );
  pintarTablaDetalle(filtradas);
}

// ---------------------------------------------------------------------
// Resumen por asociado: la "previa" de cuanto dinero hay que recibir de
// cada persona, agrupado por manada. Solo el efectivo suma un monto en
// dinero -- BillPocket/Pago en linea solo se cuentan (se verifican por ID
// de transaccion, el dinero ya entro directo al procesador de pagos).
// ---------------------------------------------------------------------
function pintarResumenPorAsociado(visitas) {
  const vacio = $("#vacio-resumen");
  const tabla = $("#tabla-resumen");
  const cuerpo = $("#cuerpo-resumen");

  if (visitas.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "No hay membresias vendidas con estos filtros.";
    tabla.style.display = "none";
    return;
  }

  const porEmpleado = {};
  visitas.forEach((v) => {
    const clave = v.numero_empleado;
    if (!porEmpleado[clave]) {
      porEmpleado[clave] = {
        numero_empleado: v.numero_empleado,
        nombre: v.empleados ? v.empleados.nombre_completo : "(no encontrado)",
        manada: claveManada(v),
        efectivoPendiente: 0,
        efectivoRecibido: 0,
        porVerificar: 0,
      };
    }
    const fila = porEmpleado[clave];
    if (v.tipo_pago === "EFECTIVO") {
      const monto = Number(v.monto_efectivo) || 0;
      if (v.recibido_ingresos) fila.efectivoRecibido += monto;
      else fila.efectivoPendiente += monto;
    } else if (v.tipo_pago === "BILLPOCKET" || v.tipo_pago === "PAGO_EN_LINEA") {
      if (!v.recibido_ingresos) fila.porVerificar += 1;
    }
  });

  const filas = Object.values(porEmpleado).sort((a, b) => {
    const ordenA = ORDEN_MANADA.indexOf(a.manada);
    const ordenB = ORDEN_MANADA.indexOf(b.manada);
    if (ordenA !== ordenB) return ordenA - ordenB;
    return a.numero_empleado.localeCompare(b.numero_empleado);
  });

  vacio.style.display = "none";
  tabla.style.display = "table";
  cuerpo.innerHTML = "";

  let manadaPrevia = null;
  filas.forEach((fila) => {
    if (fila.manada !== manadaPrevia) {
      manadaPrevia = fila.manada;
      const trGrupo = document.createElement("tr");
      trGrupo.className = "fila-grupo-manada";
      trGrupo.innerHTML = `<td colspan="6"><span class="chip-manada chip-${fila.manada}"></span>${etiquetaManada(fila.manada)}</td>`;
      cuerpo.appendChild(trGrupo);
    }
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><span class="chip-manada chip-${fila.manada}"></span>${etiquetaManada(fila.manada)}</td>
      <td>${fila.numero_empleado}</td>
      <td>${fila.nombre}</td>
      <td>$${fila.efectivoPendiente.toFixed(2)}</td>
      <td>$${fila.efectivoRecibido.toFixed(2)}</td>
      <td>${fila.porVerificar}</td>
    `;
    cuerpo.appendChild(tr);
  });
}

// ---------------------------------------------------------------------
// Pastillas de resumen general (arriba de la tabla de detalle).
// ---------------------------------------------------------------------
function pintarResumenCobro(visitas) {
  const efectivoPendiente = visitas
    .filter((v) => v.tipo_pago === "EFECTIVO" && !v.recibido_ingresos)
    .reduce((suma, v) => suma + (Number(v.monto_efectivo) || 0), 0);
  const efectivoRecibido = visitas
    .filter((v) => v.tipo_pago === "EFECTIVO" && v.recibido_ingresos)
    .reduce((suma, v) => suma + (Number(v.monto_efectivo) || 0), 0);
  const porVerificar = visitas.filter(
    (v) => (v.tipo_pago === "BILLPOCKET" || v.tipo_pago === "PAGO_EN_LINEA") && !v.recibido_ingresos
  ).length;
  const verificadas = visitas.filter(
    (v) => (v.tipo_pago === "BILLPOCKET" || v.tipo_pago === "PAGO_EN_LINEA") && v.recibido_ingresos
  ).length;

  $("#resumen-cobro").innerHTML = `
    <div class="pastilla">Total de ventas: ${visitas.length}</div>
    <div class="pastilla pendiente">Efectivo pendiente: $${efectivoPendiente.toFixed(2)}</div>
    <div class="pastilla recibido">Efectivo recibido: $${efectivoRecibido.toFixed(2)}</div>
    <div class="pastilla pendiente">BillPocket/En linea por verificar: ${porVerificar}</div>
    <div class="pastilla recibido">BillPocket/En linea verificadas: ${verificadas}</div>
  `;
}

// ---------------------------------------------------------------------
// Tabla de detalle, con el boton "Recibido" para cuadrar cada transaccion.
// ---------------------------------------------------------------------
function celdaConFoto(texto, bucket, ruta) {
  if (texto) return texto;
  if (ruta) return `<button class="btn-foto-mini" data-bucket="${bucket}" data-ruta="${ruta}">Ver foto</button>`;
  return "-";
}

function celdaRecibido(v) {
  if (v.recibido_ingresos) {
    const hora = v.recibido_ingresos_en ? new Date(v.recibido_ingresos_en).toLocaleString("es-MX") : "";
    return `<span class="marca-recibido">&#10003; Recibido ${hora}</span><button class="btn-regresar-pendiente" data-id="${v.id}">Regresar a pendiente</button>`;
  }
  return `<button class="btn-recibido" data-id="${v.id}">Recibido</button>`;
}

function pintarTablaDetalle(visitas) {
  const vacio = $("#vacio-tabla");
  const tabla = $("#tabla-ingresos");
  const cuerpo = $("#cuerpo-ingresos");

  if (visitas.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "No hay cobros con estos filtros.";
    tabla.style.display = "none";
    return;
  }

  vacio.style.display = "none";
  tabla.style.display = "table";
  cuerpo.innerHTML = "";

  let manadaPrevia = null;
  visitas.forEach((v) => {
    const clave = claveManada(v);
    if (clave !== manadaPrevia) {
      manadaPrevia = clave;
      const trGrupo = document.createElement("tr");
      trGrupo.className = "fila-grupo-manada";
      trGrupo.innerHTML = `<td colspan="10"><span class="chip-manada chip-${clave}"></span>${etiquetaManada(clave)}</td>`;
      cuerpo.appendChild(trGrupo);
    }

    const hora = new Date(v.creado_en).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
    const nombre = v.empleados ? v.empleados.nombre_completo : "(no encontrado)";
    const membresia = [ETIQUETAS_TIPO_MEMBRESIA[v.tipo_membresia] || v.tipo_membresia, v.numero_membresia]
      .filter(Boolean).join(" ");
    const monto = v.tipo_pago === "EFECTIVO" && v.monto_efectivo != null ? "$" + Number(v.monto_efectivo).toFixed(2) : "-";

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${v.fecha}</td>
      <td>${hora}</td>
      <td>${v.numero_empleado}</td>
      <td>${nombre}</td>
      <td>${membresia || "-"}</td>
      <td><span class="badge-pago ${v.tipo_pago}">${ETIQUETAS_TIPO_PAGO[v.tipo_pago] || v.tipo_pago || "-"}</span></td>
      <td>${celdaConFoto(v.folio_remision, "fotos-ingresos", v.foto_folio_remision_url)}</td>
      <td>${celdaConFoto(v.id_transaccion, "fotos-ingresos", v.foto_id_transaccion_url)}</td>
      <td>${monto}</td>
      <td>${celdaRecibido(v)}</td>
    `;
    cuerpo.appendChild(tr);
  });

  document.querySelectorAll(".btn-foto-mini").forEach((btn) => {
    btn.addEventListener("click", () => verFotoPrivada(btn.dataset.bucket, btn.dataset.ruta));
  });
  document.querySelectorAll(".btn-recibido").forEach((btn) => {
    btn.addEventListener("click", () => marcarRecibido(btn.dataset.id, true));
  });
  document.querySelectorAll(".btn-regresar-pendiente").forEach((btn) => {
    btn.addEventListener("click", () => marcarRecibido(btn.dataset.id, false));
  });
}

async function marcarRecibido(id, recibido) {
  const { error } = await sb.from("visitas_campo").update({
    recibido_ingresos: recibido,
    recibido_ingresos_en: recibido ? new Date().toISOString() : null,
  }).eq("id", id);

  if (error) {
    alert("No se pudo actualizar: " + error.message);
    return;
  }

  const v = visitasActuales.find((x) => x.id === id);
  if (v) {
    v.recibido_ingresos = recibido;
    v.recibido_ingresos_en = recibido ? new Date().toISOString() : null;
  }
  pintarResumenPorAsociado(visitasActuales);
  pintarResumenCobro(visitasActuales);
  pintarTablaSegunPestana();
}

async function verFotoPrivada(bucket, ruta) {
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(ruta, 60);
  if (error || !data) {
    alert("No se pudo cargar la foto: " + (error ? error.message : "error desconocido"));
    return;
  }
  window.open(data.signedUrl, "_blank");
}

verificarSesion();
