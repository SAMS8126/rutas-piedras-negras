// GEORECON 2.0 - Panel de administracion: Registro de Cartas
// (solo lectura -- igual criterio que productividad.js: el admin ve lo que
// capturo la coordinadora, la edicion se hace desde registrodecartas.html)

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (sel) => document.querySelector(sel);

const pantallaLogin = $("#pantalla-login");
const panel = $("#panel");
const btnLogout = $("#btn-logout");
const loginError = $("#login-error");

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

// ---------------------------------------------------------------------
// Sesion / login (mismo patron que admin.js / productividad.js)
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
// Consulta principal: grupos calificados + su ultimo seguimiento
// ---------------------------------------------------------------------
$("#btn-consultar-cartas").addEventListener("click", consultarGrupos);

let gruposActuales = [];
let seguimientosPorGrupo = {}; // grupo_id -> [seguimientos ordenados desc]

async function consultarGrupos() {
  const vacio = $("#vacio-tabla");
  const tabla = $("#tabla-cartas");

  let query = sb
    .from("grupos_calificados")
    .select("*, empleados(nombre_completo)")
    .eq("activo", true)
    .order("nombre_comercial", { ascending: true });

  const nombre = $("#f-nombre").value.trim();
  if (nombre) query = query.ilike("nombre_comercial", `%${nombre}%`);

  const coordinador = $("#f-coordinador").value.trim();
  if (coordinador) query = query.eq("numero_empleado_coordinador", coordinador);

  const { data, error } = await query;

  if (error) {
    vacio.style.display = "block";
    vacio.textContent = "Error al consultar: " + error.message;
    tabla.style.display = "none";
    return;
  }

  gruposActuales = data || [];

  if (gruposActuales.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "No hay grupos calificados con estos filtros.";
    tabla.style.display = "none";
    return;
  }

  const { data: seguimientos, error: errSeg } = await sb
    .from("seguimientos_cartas")
    .select("*, empleados(nombre_completo)")
    .in("grupo_id", gruposActuales.map((g) => g.id))
    .order("fecha", { ascending: false })
    .order("creado_en", { ascending: false });

  seguimientosPorGrupo = {};
  (seguimientos || []).forEach((s) => {
    if (!seguimientosPorGrupo[s.grupo_id]) seguimientosPorGrupo[s.grupo_id] = [];
    seguimientosPorGrupo[s.grupo_id].push(s);
  });

  if (errSeg) console.error("No se pudo cargar el historial de seguimiento:", errSeg.message);

  pintarTabla();
}

function pintarTabla() {
  const vacio = $("#vacio-tabla");
  const tabla = $("#tabla-cartas");
  const cuerpo = $("#cuerpo-cartas");

  vacio.style.display = "none";
  tabla.style.display = "table";
  cuerpo.innerHTML = "";

  gruposActuales.forEach((grupo) => {
    const nombreCoordinador = grupo.empleados ? grupo.empleados.nombre_completo : (grupo.numero_empleado_coordinador || "-");
    const ultimo = (seguimientosPorGrupo[grupo.id] || [])[0];

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${grupo.nombre_comercial}</td>
      <td>${grupo.persona_contacto || "-"}</td>
      <td>${nombreCoordinador}</td>
      <td>${ultimo ? ultimo.fecha : "-"}</td>
      <td>${ultimo ? `<span class="badge">${ETIQUETAS_RESULTADO[ultimo.resultado] || ultimo.resultado}</span>` : "-"}</td>
      <td><button class="btn-detalle" data-id="${grupo.id}">Ver detalle</button></td>
    `;
    cuerpo.appendChild(tr);
  });

  document.querySelectorAll(".btn-detalle").forEach((btn) => {
    btn.addEventListener("click", () => mostrarDetalleGrupo(btn.dataset.id));
  });
}

// ---------------------------------------------------------------------
// Modal de detalle: datos del grupo + historial completo
// ---------------------------------------------------------------------
function campoDetalle(etiqueta, valor) {
  if (!valor && valor !== 0) return "";
  return `<dt>${etiqueta}</dt><dd>${valor}</dd>`;
}

function mostrarDetalleGrupo(grupoId) {
  const grupo = gruposActuales.find((g) => g.id === grupoId);
  if (!grupo) return;

  $("#titulo-modal").textContent = grupo.nombre_comercial;

  let html = "";
  html += campoDetalle("Razon social", grupo.razon_social);
  html += campoDetalle("Domicilio", grupo.domicilio);
  html += campoDetalle("Telefono", grupo.telefono);
  html += campoDetalle("Correo", grupo.correo_electronico);
  html += campoDetalle("Contacto", [grupo.persona_contacto, grupo.puesto_contacto].filter(Boolean).join(" -- "));
  html += campoDetalle("Presidente/Dueno", grupo.presidente_dueno);
  html += campoDetalle("Gerente de compras", grupo.gerente_compras);
  html += campoDetalle("Integrantes aprox.", grupo.numero_integrantes);
  html += campoDetalle("Empleados potenciales (techo de saturacion)", grupo.numero_empleados_potenciales);
  html += campoDetalle("Membresia de negocio", grupo.tiene_membresia_negocio ? ("Si" + (grupo.numero_membresia_negocio ? " (" + grupo.numero_membresia_negocio + ")" : "")) : "No");
  html += campoDetalle("Proveedor de Walmart", grupo.es_proveedor_walmart ? "Si" : "No");
  html += campoDetalle("Coordinador(a)", grupo.empleados ? grupo.empleados.nombre_completo : grupo.numero_empleado_coordinador);
  $("#detalle-grupo").innerHTML = html;

  const historial = seguimientosPorGrupo[grupoId] || [];
  const contenedorHistorial = $("#historial-modal");

  if (historial.length === 0) {
    contenedorHistorial.innerHTML = "<p style='color:#6b7280; font-size:13px;'>Sin seguimiento registrado todavia.</p>";
  } else {
    contenedorHistorial.innerHTML = historial.map((evento) => {
      const formas = (evento.formas_contacto || []).map((f) => ETIQUETAS_FORMA_CONTACTO[f] || f).join(", ");
      const registradoPor = evento.empleados ? evento.empleados.nombre_completo : evento.numero_empleado;
      let moduloHtml = "";
      if (evento.resultado === "MODULO_REALIZADO") {
        const partes = [];
        if (evento.modulo_asociado_nombre) partes.push("Asociado: " + evento.modulo_asociado_nombre);
        if (evento.modulo_horario) partes.push("Horario: " + evento.modulo_horario);
        if (evento.modulo_resultado_monto != null) partes.push("Resultado: $" + Number(evento.modulo_resultado_monto).toLocaleString("es-MX"));
        if (evento.modulo_numero_membresias != null) partes.push("Membresias: " + evento.modulo_numero_membresias);
        if (partes.length) moduloHtml = `<div>${partes.join(" · ")}</div>`;
      }
      return `
        <div class="evento-modal">
          <div class="fecha">${evento.fecha}${evento.proxima_fecha_seguimiento ? " · Proximo: " + evento.proxima_fecha_seguimiento : ""} · Registro: ${registradoPor || "-"}</div>
          <div class="resultado">${ETIQUETAS_RESULTADO[evento.resultado] || evento.resultado}</div>
          ${formas ? `<div>${formas}</div>` : ""}
          ${evento.observaciones ? `<div>${evento.observaciones}</div>` : ""}
          ${moduloHtml}
        </div>
      `;
    }).join("");
  }

  $("#fondo-modal").style.display = "flex";
}

$("#btn-cerrar-modal").addEventListener("click", () => {
  $("#fondo-modal").style.display = "none";
});

verificarSesion();
