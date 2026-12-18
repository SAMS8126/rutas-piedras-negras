// GEORECON 2.0 - Tablero de supervision (solo administrador)

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel) => document.querySelector(sel);

const pantallaLogin = $("#pantalla-login");
const panel = $("#panel");
const btnLogout = $("#btn-logout");
const loginError = $("#login-error");

let mapaSup = null;
let capasMapa = [];
let capaRutaResaltada = null;
let cacheDetallesRutas = {};
let etiquetaARutaIdSup = {};
let intervaloNotificaciones = null;

// Misma meta diaria que usa visita.js (META_VISITAS_DIARIAS) -- se repite
// aqui, en vez de compartir el archivo, porque este panel no carga visita.js.
const META_VISITAS_DIARIAS_SUP = 50;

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

  cargarNotificacionesFinalizadas();
  if (intervaloNotificaciones) clearInterval(intervaloNotificaciones);
  intervaloNotificaciones = setInterval(cargarNotificacionesFinalizadas, 30000);

  // Definida en supervision-cobertura.js (carga despues de este archivo).
  // Mismo patron defensivo que incentivos.js usa con incentivos-calculadora.js.
  if (typeof iniciarCoberturaRutas === "function") iniciarCoberturaRutas();
}

function mostrarLogin() {
  pantallaLogin.style.display = "block";
  panel.style.display = "none";
  btnLogout.style.display = "none";
  if (intervaloNotificaciones) { clearInterval(intervaloNotificaciones); intervaloNotificaciones = null; }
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
      "id, numero_empleado, ruta_id, tipo_asignacion, lugar_nombre, empleados(nombre_completo), rutas_catalogo(colonia, turno, archivo_json), reportes_gps(latitud, longitud, precision_metros, distancia_a_ruta_m, estado, creado_en)"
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
      colonia: a.rutas_catalogo ? a.rutas_catalogo.colonia : (a.lugar_nombre || "-"),
      turno: a.rutas_catalogo ? a.rutas_catalogo.turno : (a.tipo_asignacion === "modulo" ? "Modulo" : a.tipo_asignacion === "operadora" ? "Operadora" : "-"),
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
      <td class="col-nombre" title="${f.nombre}">${f.nombre}</td>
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
  if (capaRutaResaltada) { capaRutaResaltada.remove(); capaRutaResaltada = null; }

  const colorPorEstado = {
    EN_RUTA: "#16a34a",
    FUERA_DE_RUTA: "#dc2626",
    PRECISION_INSUFICIENTE: "#b45309",
  };

  const archivosUnicos = [...new Set(filas.filter((f) => f.archivo_json).map((f) => f.archivo_json))];
  await Promise.all(
    archivosUnicos.map(async (archivo) => {
      if (cacheDetallesRutas[archivo]) return;
      try {
        const resp = await fetch(`rutas/${archivo}`);
        cacheDetallesRutas[archivo] = await resp.json();
      } catch (e) {
        // Si una ruta no carga, simplemente se omite su trazado del mapa.
      }
    })
  );

  archivosUnicos.forEach((archivo) => {
    const detalle = cacheDetallesRutas[archivo];
    if (!detalle) return;
    const linea = L.polyline(detalle.coords, { color: "#9ca3af", weight: 3, opacity: 0.6 }).addTo(mapaSup);
    capasMapa.push(linea);
  });

  filas.forEach((f) => {
    if (!f.reporte) return;
    const color = colorPorEstado[f.estado] || "#6b7280";
    const idBoton = `ver-ruta-${f.id}`;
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
        }${f.archivo_json ? `<br><button id="${idBoton}" style="margin-top:6px; padding:5px 9px; border:none; border-radius:6px; background:#2563eb; color:#fff; cursor:pointer;">Ver ruta asignada</button>` : ""}`
      );

    if (f.archivo_json) {
      marcador.on("popupopen", () => {
        const btn = document.getElementById(idBoton);
        if (btn) btn.addEventListener("click", () => resaltarRuta(f.archivo_json, [f.reporte.latitud, f.reporte.longitud]));
      });
    }

    capasMapa.push(marcador);
  });

  if (capasMapa.length > 0) {
    const grupo = L.featureGroup(capasMapa);
    mapaSup.fitBounds(grupo.getBounds(), { padding: [24, 24] });
  } else {
    mapaSup.setView([28.698, -100.524], 12); // vista general de Piedras Negras por default
  }
}

// ---------------------------------------------------------------------
// Resaltar UNA ruta especifica (al darle click a "Ver ruta asignada" en
// el popup de un punto) para comparar visualmente que tan desviado esta.
// ---------------------------------------------------------------------
async function resaltarRuta(archivo, puntoReporte) {
  if (capaRutaResaltada) { capaRutaResaltada.remove(); capaRutaResaltada = null; }

  let detalle = cacheDetallesRutas[archivo];
  if (!detalle) {
    try {
      const resp = await fetch(`rutas/${archivo}`);
      detalle = await resp.json();
      cacheDetallesRutas[archivo] = detalle;
    } catch (e) {
      return;
    }
  }

  capaRutaResaltada = L.polyline(detalle.coords, { color: "#2563eb", weight: 5, opacity: 0.95 }).addTo(mapaSup);

  const puntos = [...detalle.coords];
  if (puntoReporte) puntos.push(puntoReporte);
  mapaSup.fitBounds(L.latLngBounds(puntos), { padding: [40, 40] });
}

// ---------------------------------------------------------------------
// Notificaciones: rutas que el asociado marco como "finalizada" hoy y que
// el administrador aun no ha revisado. Se recarga sola cada 30s mientras el
// panel esta abierto (polling simple, mismo nivel de complejidad que el
// resto del proyecto -- no hace falta meter Supabase Realtime para esto).
// ---------------------------------------------------------------------
async function cargarNotificacionesFinalizadas() {
  const { data, error } = await sb
    .from("asignaciones_diarias")
    .select(
      "id, numero_empleado, finalizada_en, comentario_finalizacion, visitas_al_finalizar, empleados(nombre_completo), rutas_catalogo(colonia, turno)"
    )
    .eq("finalizada", true)
    .eq("notificacion_vista", false)
    .eq("eliminada", false)
    .order("finalizada_en", { ascending: false });

  const contenedor = $("#lista-notif");
  const vacio = $("#vacio-notif");
  const badge = $("#badge-notif");

  if (error) {
    vacio.style.display = "block";
    vacio.textContent = "No se pudieron cargar las notificaciones: " + error.message;
    contenedor.innerHTML = "";
    badge.textContent = "";
    return;
  }

  const filas = data || [];
  badge.textContent = filas.length > 0 ? String(filas.length) : "";

  if (filas.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "No hay rutas finalizadas pendientes de revisar.";
    contenedor.innerHTML = "";
    return;
  }

  vacio.style.display = "none";
  contenedor.innerHTML = "";

  filas.forEach((f) => {
    const visitas = f.visitas_al_finalizar ?? 0;
    const debajoDeMeta = visitas < META_VISITAS_DIARIAS_SUP;
    const nombre = f.empleados ? f.empleados.nombre_completo : f.numero_empleado;
    const colonia = f.rutas_catalogo ? `${f.rutas_catalogo.colonia} (Turno ${f.rutas_catalogo.turno})` : "-";
    const hora = f.finalizada_en ? new Date(f.finalizada_en).toLocaleString("es-MX") : "-";

    const fila = document.createElement("div");
    fila.className = debajoDeMeta ? "fila-notif alerta" : "fila-notif";
    fila.innerHTML = `
      <div>
        <div><b>${nombre}</b> (${f.numero_empleado}) -- ${colonia}</div>
        <div style="font-size:12.5px; color:var(--gris);">Finalizo: ${hora} -- ${visitas} de ${META_VISITAS_DIARIAS_SUP} visitas${debajoDeMeta ? " \u26A0\uFE0F" : ""}</div>
        ${f.comentario_finalizacion ? `<div class="comentario">"${f.comentario_finalizacion}"</div>` : ""}
      </div>
      <div class="botones-notif">
        <button type="button" class="btn-reabrir">Reabrir ruta</button>
        <button type="button" class="btn-visto">Marcar visto</button>
      </div>
    `;
    fila.querySelector(".btn-visto").addEventListener("click", () => marcarNotificacionVista(f.id));
    fila.querySelector(".btn-reabrir").addEventListener("click", () => reabrirRuta(f.id, nombre));
    contenedor.appendChild(fila);
  });
}

async function marcarNotificacionVista(asignacionId) {
  await sb.from("asignaciones_diarias").update({ notificacion_vista: true }).eq("id", asignacionId);
  cargarNotificacionesFinalizadas();
}

// Reabre la ruta el MISMO dia (por si el asociado finalizo por error) --
// solo quita la marca de "finalizada"; si la vuelve a finalizar mas tarde,
// finalizar_ruta() ya recalcula finalizada_en/comentario/visitas desde cero.
async function reabrirRuta(asignacionId, nombre) {
  const confirmado = confirm(`¿Reabrir la ruta de ${nombre} para que pueda seguir reportando/registrando visitas hoy?`);
  if (!confirmado) return;

  const { error } = await sb
    .from("asignaciones_diarias")
    .update({ finalizada: false, notificacion_vista: true })
    .eq("id", asignacionId);

  if (error) {
    alert("No se pudo reabrir la ruta: " + error.message);
    return;
  }
  cargarNotificacionesFinalizadas();
}

verificarSesion();
