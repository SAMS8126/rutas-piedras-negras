// GEORECON 2.0 - Tablero de supervision (solo administrador)

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel) => document.querySelector(sel);

const pantallaLogin = $("#pantalla-login");
const panel = $("#panel");
const btnLogout = $("#btn-logout");
const loginError = $("#login-error");

let mapaSup = null;
let capasMapa = [];
let etiquetaARutaIdSup = {};

// ---------------------------------------------------------------------
// Sesion / login (mismo patron que admin.js)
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
  cargarRutasEnDatalist();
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
// Catalogo de rutas para el filtro
// ---------------------------------------------------------------------
async function cargarRutasEnDatalist() {
  const { data, error } = await sb
    .from("rutas_catalogo")
    .select("ruta_id, colonia, turno")
    .eq("activa", true)
    .order("colonia", { ascending: true });

  if (error) return;

  const datalist = $("#lista-rutas-sup");
  datalist.innerHTML = "";
  etiquetaARutaIdSup = {};

  data.forEach((r) => {
    const etiqueta = `${r.ruta_id} -- ${r.colonia} (Turno ${r.turno})`;
    etiquetaARutaIdSup[etiqueta] = r.ruta_id;
    const opt = document.createElement("option");
    opt.value = etiqueta;
    datalist.appendChild(opt);
  });
}

// ---------------------------------------------------------------------
// Consulta principal
// ---------------------------------------------------------------------
$("#btn-consultar-sup").addEventListener("click", consultarSupervision);

function ultimoReporte(reportes) {
  if (!reportes || reportes.length === 0) return null;
  return reportes.reduce((mejor, r) => (!mejor || r.creado_en > mejor.creado_en ? r : mejor), null);
}

async function consultarSupervision() {
  const fecha = $("#f-fecha").value;
  const vacio = $("#vacio-tabla");
  const tabla = $("#tabla-sup");
  const cuerpo = $("#cuerpo-sup");

  if (!fecha) {
    vacio.style.display = "block";
    vacio.textContent = "Elige una fecha primero.";
    tabla.style.display = "none";
    return;
  }

  let query = sb
    .from("asignaciones_diarias")
    .select(
      "id, numero_empleado, ruta_id, empleados(nombre_completo), rutas_catalogo(colonia, turno, archivo_json), reportes_gps(latitud, longitud, precision_metros, distancia_a_ruta_m, estado, creado_en)"
    )
    .eq("fecha", fecha)
    .eq("eliminada", false);

  const filtroEmpleado = $("#f-empleado").value.trim();
  if (filtroEmpleado) query = query.eq("numero_empleado", filtroEmpleado);

  const etiquetaRuta = $("#f-ruta").value.trim();
  if (etiquetaRuta) {
    const rutaId = etiquetaARutaIdSup[etiquetaRuta];
    if (rutaId) query = query.eq("ruta_id", rutaId);
  }

  const { data, error } = await query.order("numero_empleado", { ascending: true });

  if (error) {
    vacio.style.display = "block";
    vacio.textContent = "Error al consultar: " + error.message;
    tabla.style.display = "none";
    return;
  }

  const filas = (data || []).map((a) => {
    const reporte = ultimoReporte(a.reportes_gps);
    return {
      id: a.id,
      numero_empleado: a.numero_empleado,
      nombre: a.empleados ? a.empleados.nombre_completo : "(no encontrado)",
      ruta_id: a.ruta_id,
      colonia: a.rutas_catalogo ? a.rutas_catalogo.colonia : "-",
      turno: a.rutas_catalogo ? a.rutas_catalogo.turno : "-",
      archivo_json: a.rutas_catalogo ? a.rutas_catalogo.archivo_json : null,
      reporte,
      estado: reporte ? reporte.estado : "SIN_REPORTAR",
    };
  });

  const filtroEstado = $("#f-estado").value;
  const filasFiltradas = filtroEstado ? filas.filter((f) => f.estado === filtroEstado) : filas;

  pintarResumen(filasFiltradas);
  pintarTabla(filasFiltradas);
  await pintarMapa(filasFiltradas);
}

function claseEstado(estado) {
  if (estado === "EN_RUTA") return "en-ruta";
  if (estado === "FUERA_DE_RUTA") return "fuera-de-ruta";
  if (estado === "PRECISION_INSUFICIENTE") return "precision";
  return "sin-reportar";
}

function textoEstado(estado) {
  if (estado === "EN_RUTA") return "En ruta";
  if (estado === "FUERA_DE_RUTA") return "Fuera de ruta";
  if (estado === "PRECISION_INSUFICIENTE") return "Precision baja";
  return "Sin reportar";
}

function pintarResumen(filas) {
  const conteos = { EN_RUTA: 0, FUERA_DE_RUTA: 0, PRECISION_INSUFICIENTE: 0, SIN_REPORTAR: 0 };
  filas.forEach((f) => { conteos[f.estado] = (conteos[f.estado] || 0) + 1; });

  const resumen = $("#resumen-estados");
  resumen.innerHTML = `
    <div class="pastilla en-ruta">En ruta: ${conteos.EN_RUTA}</div>
    <div class="pastilla fuera-de-ruta">Fuera de ruta: ${conteos.FUERA_DE_RUTA}</div>
    <div class="pastilla precision">Precision baja: ${conteos.PRECISION_INSUFICIENTE}</div>
    <div class="pastilla sin-reportar">Sin reportar: ${conteos.SIN_REPORTAR}</div>
  `;
}

function pintarTabla(filas) {
  const vacio = $("#vacio-tabla");
  const tabla = $("#tabla-sup");
  const cuerpo = $("#cuerpo-sup");

  if (filas.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "No hay asignaciones que coincidan con estos filtros.";
    tabla.style.display = "none";
    return;
  }

  vacio.style.display = "none";
  tabla.style.display = "table";
  cuerpo.innerHTML = "";

  filas.forEach((f) => {
    const hora = f.reporte ? new Date(f.reporte.creado_en).toLocaleString("es-MX") : "-";
    const precision = f.reporte && f.reporte.precision_metros != null ? Number(f.reporte.precision_metros).toFixed(0) : "-";
    const distancia = f.reporte && f.reporte.distancia_a_ruta_m != null ? Number(f.reporte.distancia_a_ruta_m).toFixed(0) : "-";

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${f.numero_empleado}</td>
      <td>${f.nombre}</td>
      <td>${f.ruta_id}</td>
      <td>${f.colonia}</td>
      <td>${f.turno}</td>
      <td>${hora}</td>
      <td>${precision}</td>
      <td>${distancia}</td>
      <td><span class="badge ${claseEstado(f.estado)}">${textoEstado(f.estado)}</span></td>
    `;
    cuerpo.appendChild(tr);
  });
}

// ---------------------------------------------------------------------
// Mapa: un marcador por cada reporte (coloreado por estado) + el trazado
// de las rutas involucradas en los resultados actuales.
// ---------------------------------------------------------------------
async function pintarMapa(filas) {
  if (!mapaSup) {
    mapaSup = L.map("mapa-supervision");
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(mapaSup);
  }

  capasMapa.forEach((capa) => capa.remove());
  capasMapa = [];

  const colorPorEstado = {
    EN_RUTA: "#16a34a",
    FUERA_DE_RUTA: "#dc2626",
    PRECISION_INSUFICIENTE: "#b45309",
  };

  const archivosUnicos = [...new Set(filas.filter((f) => f.archivo_json).map((f) => f.archivo_json))];
  const detallesPorArchivo = {};
  await Promise.all(
    archivosUnicos.map(async (archivo) => {
      try {
        const resp = await fetch(`rutas/${archivo}`);
        detallesPorArchivo[archivo] = await resp.json();
      } catch (e) {
        // Si una ruta no carga, simplemente se omite su trazado del mapa.
      }
    })
  );

  Object.values(detallesPorArchivo).forEach((detalle) => {
    const linea = L.polyline(detalle.coords, { color: "#9ca3af", weight: 3, opacity: 0.7 }).addTo(mapaSup);
    capasMapa.push(linea);
  });

  filas.forEach((f) => {
    if (!f.reporte) return;
    const color = colorPorEstado[f.estado] || "#6b7280";
    const marcador = L.circleMarker([f.reporte.latitud, f.reporte.longitud], {
      radius: 8,
      color,
      fillColor: color,
      fillOpacity: 0.85,
      weight: 2,
    })
      .addTo(mapaSup)
      .bindPopup(
        `<b>${f.numero_empleado} - ${f.nombre}</b><br>Ruta: ${f.ruta_id}<br>Estado: ${textoEstado(f.estado)}<br>Distancia: ${
          f.reporte.distancia_a_ruta_m != null ? Number(f.reporte.distancia_a_ruta_m).toFixed(0) + " m" : "-"
        }`
      );
    capasMapa.push(marcador);
  });

  if (capasMapa.length > 0) {
    const grupo = L.featureGroup(capasMapa);
    mapaSup.fitBounds(grupo.getBounds(), { padding: [24, 24] });
  } else {
    mapaSup.setView([28.698, -100.524], 12); // vista general de Piedras Negras por default
  }
}

verificarSesion();
