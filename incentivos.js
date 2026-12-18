// GEORECON 2.0 - Panel de Incentivos semanales (solo administrador)
// Objetivos personales (aprobar/rechazar) + meta grupal + captura manual.

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel) => document.querySelector(sel);

const pantallaLogin = $("#pantalla-login");
const panel = $("#panel");
const btnLogout = $("#btn-logout");
const loginError = $("#login-error");

// Minimo de membresias a la semana para que un objetivo se considere
// razonable (criterio de Alex, 2026-12-14: "por lo pronto 21"). El objetivo
// propuesto se compara contra el MAYOR entre este numero y lo que el
// asociado vendio la semana anterior -- esto es solo una referencia visual
// para el admin, la aprobacion/rechazo sigue siendo 100% su decision.
const MINIMO_SEMANAL = 21;

let semanaActualInicio = null;

// Si por timing todavia no habia llegado la respuesta de cargarResumenGrupal,
// la volvemos a pedir en el momento en vez de solo tronar con un error.
async function asegurarSemanaActual() {
  if (!semanaActualInicio) await cargarResumenGrupal();
  return semanaActualInicio;
}

// ---------------------------------------------------------------------
// Sesion / login (mismo patron que supervision.js / admin.js)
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

  cargarObjetivosPendientes();
  cargarResumenGrupal();

  // Definida en incentivos-calculadora.js (carga despues de este archivo).
  // Se llama de forma defensiva para no acoplar los 2 archivos en orden
  // estricto -- mismo patron que asociado.js usa con incentivo.js/visita.js.
  if (typeof iniciarCalculadoraIncentivos === "function") iniciarCalculadoraIncentivos();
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
    loginError.textContent = error.message.toLowerCase().includes("fetch")
      ? "No se pudo conectar con el servidor. Revisa tu conexion e intenta de nuevo."
      : "Correo o contrasena incorrectos.";
    return;
  }
  await intentarMostrarPanel();
});

btnLogout.addEventListener("click", async () => {
  await sb.auth.signOut();
  mostrarLogin();
});

// ---------------------------------------------------------------------
// Helper: restar N dias a una fecha ISO ("YYYY-MM-DD") sin lios de huso
// horario (todo en fechas puras, sin horas).
// ---------------------------------------------------------------------
function restarDias(fechaISO, dias) {
  const d = new Date(fechaISO + "T00:00:00");
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------
// Objetivos personales pendientes de revisar.
// ---------------------------------------------------------------------
async function cargarObjetivosPendientes() {
  const vacio = $("#vacio-objetivos");
  const contenedor = $("#lista-objetivos");
  vacio.style.display = "block";
  vacio.textContent = "Cargando...";
  contenedor.innerHTML = "";

  const { data, error } = await sb
    .from("objetivos_semanales")
    .select("id, numero_empleado, semana_inicio, objetivo_personal, origen, empleados(nombre_completo)")
    .eq("estatus", "PENDIENTE")
    .order("semana_inicio", { ascending: false });

  if (error) {
    vacio.textContent = "No se pudieron cargar: " + error.message;
    return;
  }

  if (!data || data.length === 0) {
    vacio.textContent = "No hay objetivos pendientes de revisar.";
    return;
  }

  vacio.style.display = "none";

  for (const item of data) {
    const semanaAnterior = restarDias(item.semana_inicio, 7);
    const { data: resumenAnterior } = await sb.rpc("calcular_resumen_semana", {
      p_numero_empleado: item.numero_empleado,
      p_semana_inicio: semanaAnterior,
    });
    const r = resumenAnterior && resumenAnterior[0] ? resumenAnterior[0] : null;
    const productividadAnterior = r ? (r.total_club || 0) + (r.total_plus || 0) : 0;
    const minimoAplicable = Math.max(MINIMO_SEMANAL, productividadAnterior);
    const alerta = item.objetivo_personal < minimoAplicable;

    const nombre = item.empleados ? item.empleados.nombre_completo : item.numero_empleado;

    const fila = document.createElement("div");
    fila.className = alerta ? "fila-objetivo alerta" : "fila-objetivo";
    fila.innerHTML = `
      <div class="info">
        <div><b>${nombre}</b> (${item.numero_empleado})</div>
        <div>Semana: ${item.semana_inicio}</div>
        <div>Objetivo propuesto: <b>${item.objetivo_personal}</b>${item.origen === "ADMIN" ? " (capturado por admin)" : ""}</div>
        <div>Vendio la semana anterior: ${productividadAnterior} -- minimo esperado: ${minimoAplicable}${alerta ? " \u26A0\uFE0F por debajo del minimo" : ""}</div>
      </div>
      <div class="botones">
        <button type="button" class="btn-aprobar">Aprobar</button>
        <button type="button" class="btn-rechazar">Rechazar</button>
      </div>
    `;
    fila.querySelector(".btn-aprobar").addEventListener("click", () => aprobarObjetivo(item.id));
    fila.querySelector(".btn-rechazar").addEventListener("click", () => rechazarObjetivo(item.id));
    contenedor.appendChild(fila);
  }
}

async function aprobarObjetivo(id) {
  const { data: sesion } = await sb.auth.getUser();
  const { error } = await sb
    .from("objetivos_semanales")
    .update({
      estatus: "APROBADO",
      revisado_en: new Date().toISOString(),
      revisado_por: sesion.user ? sesion.user.id : null,
    })
    .eq("id", id);

  if (error) {
    alert("No se pudo aprobar: " + error.message);
    return;
  }
  cargarObjetivosPendientes();
}

async function rechazarObjetivo(id) {
  const motivo = prompt("Motivo del rechazo (se lo mostramos al asociado):");
  if (motivo === null) return;
  if (!motivo.trim()) {
    alert("Escribe un motivo, el asociado necesita saber por que.");
    return;
  }

  const { data: sesion } = await sb.auth.getUser();
  const { error } = await sb
    .from("objetivos_semanales")
    .update({
      estatus: "RECHAZADO",
      motivo_rechazo: motivo.trim(),
      vista_asociado: false,
      revisado_en: new Date().toISOString(),
      revisado_por: sesion.user ? sesion.user.id : null,
    })
    .eq("id", id);

  if (error) {
    alert("No se pudo rechazar: " + error.message);
    return;
  }
  cargarObjetivosPendientes();
}

// ---------------------------------------------------------------------
// Meta grupal de la semana en curso.
// ---------------------------------------------------------------------
async function cargarResumenGrupal() {
  const caja = $("#resumen-grupal-admin");
  const btn = $("#btn-autorizar-grupal");

  const { data, error } = await sb.rpc("resumen_grupal_semana");
  if (error || !data || !data[0]) {
    caja.textContent = error ? "No se pudo cargar: " + error.message : "No se pudo cargar el resumen grupal.";
    return;
  }

  const g = data[0];
  semanaActualInicio = g.semana_inicio;
  $("#meta-grupal-input").value = g.meta_grupal || "";

  caja.innerHTML = `
    <div class="pastilla-grupal">Semana: ${g.semana_inicio}</div>
    <div class="pastilla-grupal">Acumulado: ${g.acumulado_grupal} membresias</div>
    <div class="pastilla-grupal">Avance: ${g.porcentaje}%</div>
  `;

  btn.textContent = g.autorizado ? "Quitar autorizacion del bono grupal" : "Autorizar bono grupal esta semana";
  btn.className = g.autorizado ? "autorizado" : "";
  btn.dataset.autorizado = g.autorizado ? "1" : "0";
}

$("#btn-guardar-meta").addEventListener("click", async () => {
  const msg = $("#mensaje-meta");
  msg.className = "";
  msg.textContent = "";

  const valor = parseInt($("#meta-grupal-input").value, 10);
  if (!valor || valor < 1) {
    msg.className = "error";
    msg.textContent = "Escribe una meta valida (mayor a cero).";
    return;
  }
  if (!await asegurarSemanaActual()) {
    msg.className = "error";
    msg.textContent = "No se pudo determinar la semana actual. Intenta de nuevo.";
    return;
  }

  const { error } = await sb
    .from("metas_grupales_semanales")
    .upsert({ semana_inicio: semanaActualInicio, meta_grupal: valor }, { onConflict: "semana_inicio" });

  if (error) {
    msg.className = "error";
    msg.textContent = "No se pudo guardar: " + error.message;
    return;
  }

  msg.className = "ok";
  msg.textContent = "Meta guardada.";
  cargarResumenGrupal();
});

$("#btn-autorizar-grupal").addEventListener("click", async () => {
  const valorMeta = parseInt($("#meta-grupal-input").value, 10);
  if (!valorMeta || valorMeta < 1) {
    alert("Primero guarda una meta grupal valida.");
    return;
  }
  if (!await asegurarSemanaActual()) return;

  const yaAutorizado = $("#btn-autorizar-grupal").dataset.autorizado === "1";
  const { data: sesion } = await sb.auth.getUser();

  const { error } = await sb.from("metas_grupales_semanales").upsert(
    {
      semana_inicio: semanaActualInicio,
      meta_grupal: valorMeta,
      autorizado: !yaAutorizado,
      autorizado_en: new Date().toISOString(),
      autorizado_por: sesion.user ? sesion.user.id : null,
    },
    { onConflict: "semana_inicio" }
  );

  if (error) {
    alert("No se pudo actualizar: " + error.message);
    return;
  }
  cargarResumenGrupal();
});

// ---------------------------------------------------------------------
// Captura manual de objetivo (subgerente, fuera de la ventana de autoservicio).
// Queda APROBADO de inmediato porque ya lo reviso una persona en el momento.
// ---------------------------------------------------------------------
$("#btn-guardar-manual").addEventListener("click", async () => {
  const msg = $("#mensaje-manual");
  msg.className = "";
  msg.textContent = "";

  const numero = $("#manual-numero").value.trim();
  const objetivo = parseInt($("#manual-objetivo").value, 10);

  if (!numero || !objetivo || objetivo < 1) {
    msg.className = "error";
    msg.textContent = "Completa el numero de empleado y un objetivo valido.";
    return;
  }
  if (!await asegurarSemanaActual()) {
    msg.className = "error";
    msg.textContent = "No se pudo determinar la semana actual. Intenta de nuevo.";
    return;
  }

  const { data: sesion } = await sb.auth.getUser();
  const { error } = await sb.from("objetivos_semanales").upsert(
    {
      numero_empleado: numero,
      semana_inicio: semanaActualInicio,
      objetivo_personal: objetivo,
      estatus: "APROBADO",
      origen: "ADMIN",
      motivo_rechazo: null,
      vista_asociado: true,
      revisado_en: new Date().toISOString(),
      revisado_por: sesion.user ? sesion.user.id : null,
    },
    { onConflict: "numero_empleado,semana_inicio" }
  );

  if (error) {
    msg.className = "error";
    msg.textContent = error.message.includes("foreign key")
      ? `El empleado ${numero} no existe todavia. Dalo de alta primero en el panel de Asignaciones.`
      : "No se pudo guardar: " + error.message;
    return;
  }

  msg.className = "ok";
  msg.textContent = `Objetivo de ${objetivo} guardado y aprobado para ${numero}.`;
  $("#manual-numero").value = "";
  $("#manual-objetivo").value = "";
  cargarObjetivosPendientes();
});

verificarSesion();
