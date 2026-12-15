// GEORECON 2.0 - Vista del asociado: "Mi Ruta de Hoy"
// El asociado solo puede VER lo que el administrador ya le asigno -- no puede
// elegir ni modificar su ruta libremente (regla del proyecto).

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel) => document.querySelector(sel);

const pantallaNumero = $("#pantalla-numero");
const pantallaLista = $("#pantalla-lista");
const pantallaVacio = $("#pantalla-vacio");
const pantallaMapa = $("#pantalla-mapa");
const pantallaObjetivo = $("#pantalla-objetivo");
const pantallaBloqueado = $("#pantalla-bloqueado");

let mapa = null;
let asignacionActualId = null;
let numeroEmpleadoActual = null;
let coloniaActual = null;
let tipoAsignacionActual = null; // "cambaceo" | "modulo" | "operadora", para precargar el formulario de visita
let lugarAsignacionActual = null; // nombre de la empresa/tienda, cuando tipoAsignacionActual no es cambaceo
let watchId = null;
let marcadorUbicacion = null;
let circuloPrecision = null;

function ocultarTodasLasPantallas() {
  pantallaNumero.style.display = "none";
  pantallaLista.style.display = "none";
  pantallaVacio.style.display = "none";
  pantallaMapa.style.display = "none";
  pantallaObjetivo.style.display = "none";
  pantallaBloqueado.style.display = "none";
}

function fechaHoyISO() {
  const hoy = new Date();
  const mm = String(hoy.getMonth() + 1).padStart(2, "0");
  const dd = String(hoy.getDate()).padStart(2, "0");
  return `${hoy.getFullYear()}-${mm}-${dd}`;
}

function volverABuscarNumero() {
  ocultarTodasLasPantallas();
  pantallaNumero.style.display = "flex";
  $("#numero-empleado").value = "";
  $("#numero-error").textContent = "";
  detenerUbicacion();
  cerrarModalFinalizar();
}

// ---------------------------------------------------------------------
// Paso 1: buscar asignaciones del dia para el numero de empleado tecleado
// ---------------------------------------------------------------------
$("#btn-buscar").addEventListener("click", buscarMisRutas);
$("#numero-empleado").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter") buscarMisRutas();
});

async function buscarMisRutas() {
  const numero = $("#numero-empleado").value.trim();
  const errorBox = $("#numero-error");
  errorBox.textContent = "";

  if (!numero) {
    errorBox.textContent = "Escribe tu numero de empleado.";
    return;
  }

  numeroEmpleadoActual = numero;

  // Antes de mostrarle su ruta, nos aseguramos de que tenga resuelto su
  // objetivo personal de la semana (ver incentivo.js) -- si no, esa funcion
  // se encarga de mostrar la pantalla que corresponda y detiene el flujo.
  const puedeContinuar = await verificarObjetivoYContinuar(numero);
  if (!puedeContinuar) return;

  await continuarBusquedaRutas(numero);
}

async function continuarBusquedaRutas(numero) {
  const errorBox = $("#numero-error");

  const { data, error } = await sb
    .from("asignaciones_diarias")
    .select("id, ruta_id, tipo_asignacion, lugar_nombre, finalizada, rutas_catalogo(colonia, turno, archivo_json)")
    .eq("numero_empleado", numero)
    .eq("fecha", fechaHoyISO())
    .eq("eliminada", false);

  if (error) {
    errorBox.textContent = "No se pudo consultar tu ruta. Revisa tu conexion e intenta de nuevo.";
    return;
  }

  // Esta pantalla ("Mi Ruta de Hoy") solo sabe mostrar mapas de cambaceo.
  // Si el admin asigno modulo/operadora, no hay ruta que caminar -- se
  // avisa con el lugar en vez de intentar abrir un mapa que no existe.
  const todas = data || [];
  const rutasCambaceo = todas.filter((a) => (a.tipo_asignacion || "cambaceo") === "cambaceo");
  const otrasAsignaciones = todas.filter((a) => a.tipo_asignacion && a.tipo_asignacion !== "cambaceo");

  if (rutasCambaceo.length === 0) {
    if (otrasAsignaciones.length === 1) {
      abrirAsignacionSinRuta(otrasAsignaciones[0]);
      return;
    }
    if (otrasAsignaciones.length > 1) {
      mostrarListaDeAsignacionesSinRuta(otrasAsignaciones);
      return;
    }
    ocultarTodasLasPantallas();
    pantallaVacio.style.display = "flex";
    $("#texto-vacio").textContent = "No tienes ninguna ruta asignada para hoy. Consulta con el administrador de transporte.";
    return;
  }

  if (rutasCambaceo.length === 1) {
    abrirRuta(rutasCambaceo[0]);
    return;
  }

  mostrarListaDeRutas(rutasCambaceo);
}

function mostrarListaDeRutas(asignaciones) {
  ocultarTodasLasPantallas();
  pantallaLista.style.display = "flex";

  const contenedor = $("#lista-rutas-dia");
  contenedor.innerHTML = "";

  asignaciones.forEach((asignacion) => {
    const info = asignacion.rutas_catalogo;
    const fila = document.createElement("div");
    fila.className = "fila-ruta";
    fila.innerHTML = `
      <div>
        <div class="nombre">${info ? info.colonia : asignacion.ruta_id} -- Ruta ${info ? info.turno : ""}</div>
        <div class="detalle">${asignacion.ruta_id}</div>
      </div>
      <div style="color:var(--azul); font-size:20px;">&#8250;</div>
    `;
    fila.addEventListener("click", () => abrirRuta(asignacion));
    contenedor.appendChild(fila);
  });
}

$("#btn-otro-numero").addEventListener("click", volverABuscarNumero);
$("#btn-otro-numero-2").addEventListener("click", volverABuscarNumero);
$("#btn-otro-numero-3").addEventListener("click", volverABuscarNumero);
$("#btn-volver").addEventListener("click", volverABuscarNumero);

// ---------------------------------------------------------------------
// Modulo / operadora: no hay ruta que caminar, asi que se reutiliza la
// MISMA pantalla de productividad (panel-info) pero sin mapa ni nada que
// dependa de geometria de ruta (GPS en vivo, reportar ubicacion, stats).
// "Registrar visita", "Ver incentivo" y "Finalizar" siguen disponibles --
// la productividad se captura sin importar si hoy tocaba caminar o no.
// ---------------------------------------------------------------------
function mostrarElementosDeRuta(mostrar) {
  const visible = mostrar ? "" : "none";
  ["#mapa", "#caja-acceso", "#stats-ruta", "#texto-pasos", "#btn-ubicacion", "#msg-ubicacion", "#btn-reportar", "#msg-reporte"]
    .forEach((sel) => { $(sel).style.display = visible; });
}

function mostrarListaDeAsignacionesSinRuta(asignaciones) {
  ocultarTodasLasPantallas();
  pantallaLista.style.display = "flex";

  const contenedor = $("#lista-rutas-dia");
  contenedor.innerHTML = "";

  const etiqueta = { modulo: "Modulo", operadora: "Operadora" };
  asignaciones.forEach((asignacion) => {
    const fila = document.createElement("div");
    fila.className = "fila-ruta";
    fila.innerHTML = `
      <div>
        <div class="nombre">${etiqueta[asignacion.tipo_asignacion] || asignacion.tipo_asignacion}</div>
        <div class="detalle">${asignacion.lugar_nombre}</div>
      </div>
      <div style="color:var(--azul); font-size:20px;">&#8250;</div>
    `;
    fila.addEventListener("click", () => abrirAsignacionSinRuta(asignacion));
    contenedor.appendChild(fila);
  });
}

function abrirAsignacionSinRuta(asignacion) {
  ocultarTodasLasPantallas();
  pantallaMapa.style.display = "flex";
  mostrarElementosDeRuta(false);
  detenerUbicacion();

  asignacionActualId = asignacion.id;
  coloniaActual = null;
  tipoAsignacionActual = asignacion.tipo_asignacion;
  lugarAsignacionActual = asignacion.lugar_nombre;

  const etiqueta = { modulo: "Modulo", operadora: "Operadora" };
  $("#titulo-ruta").textContent = `${etiqueta[asignacion.tipo_asignacion] || asignacion.tipo_asignacion}: ${asignacion.lugar_nombre}`;
  $("#msg-reporte").textContent = "";
  $("#msg-reporte").className = "";

  actualizarIncentivoAcumulado();
  mostrarBannerMotivacional();

  if (asignacion.finalizada) {
    marcarRutaComoFinalizadaEnUI();
  } else {
    restablecerBotonFinalizar();
  }
}

// ---------------------------------------------------------------------
// Paso 2: abrir el detalle de la ruta elegida (mismo JSON publico que ya
// usa el buscador original en rutas/<archivo>.json)
// ---------------------------------------------------------------------
async function abrirRuta(asignacion) {
  const info = asignacion.rutas_catalogo;
  if (!info || !info.archivo_json) {
    alert("No se encontro el detalle de esta ruta. Avisa al administrador.");
    return;
  }

  try {
    const resp = await fetch(`rutas/${info.archivo_json}`);
    const detalle = await resp.json();
    ocultarTodasLasPantallas();
    pantallaMapa.style.display = "flex";
    mostrarElementosDeRuta(true);
    asignacionActualId = asignacion.id;
    tipoAsignacionActual = "cambaceo";
    lugarAsignacionActual = null;
    coloniaActual = info.colonia || null;
    $("#msg-reporte").textContent = "";
    $("#msg-reporte").className = "";
    dibujarRuta(detalle);
    actualizarIncentivoAcumulado();
    mostrarBannerMotivacional();
    if (asignacion.finalizada) {
      marcarRutaComoFinalizadaEnUI();
    } else {
      restablecerBotonFinalizar();
    }
  } catch (e) {
    alert("No se pudo cargar el mapa de tu ruta. Revisa tu conexion e intenta de nuevo.");
  }
}

// ---------------------------------------------------------------------
// Paso 3: reportar ubicacion GPS, UNA sola vez, solo cuando el asociado
// presiona el boton (nunca automatico, nunca en segundo plano).
// ---------------------------------------------------------------------
$("#btn-reportar").addEventListener("click", reportarUbicacion);

function reportarUbicacion() {
  const btn = $("#btn-reportar");
  const msg = $("#msg-reporte");

  if (!navigator.geolocation) {
    msg.className = "error";
    msg.textContent = "Tu navegador no soporta ubicacion GPS.";
    return;
  }
  if (!asignacionActualId) {
    msg.className = "error";
    msg.textContent = "No se reconoce tu ruta actual, vuelve a buscarla.";
    return;
  }

  btn.disabled = true;
  msg.className = "";
  msg.textContent = "Obteniendo tu ubicacion...";

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      try {
        const { data, error } = await sb.rpc("reportar_ubicacion", {
          p_asignacion_id: asignacionActualId,
          p_lat: latitude,
          p_lon: longitude,
          p_precision: accuracy,
        });

        if (error) {
          msg.className = "error";
          msg.textContent = "No se pudo registrar tu reporte: " + error.message;
          btn.disabled = false;
          return;
        }

        const resultado = data && data[0] ? data[0].estado : null;
        mostrarResultadoReporte(resultado);
      } catch (e) {
        msg.className = "error";
        msg.textContent = "No se pudo registrar tu reporte. Revisa tu conexion e intenta de nuevo.";
      } finally {
        btn.disabled = false;
      }
    },
    (err) => {
      msg.className = "error";
      msg.textContent = "No se pudo obtener tu ubicacion: " + err.message + ". Revisa el permiso de ubicacion del navegador.";
      btn.disabled = false;
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
}

function mostrarResultadoReporte(estado) {
  const msg = $("#msg-reporte");
  if (estado === "EN_RUTA") {
    msg.className = "ok";
    msg.textContent = "Ubicacion registrada. Estas dentro de tu ruta.";
  } else if (estado === "FUERA_DE_RUTA") {
    msg.className = "aviso";
    msg.textContent = "Ubicacion registrada. Pareces estar fuera de tu ruta asignada.";
  } else if (estado === "PRECISION_INSUFICIENTE") {
    msg.className = "aviso";
    msg.textContent = "Ubicacion registrada, pero la precision del GPS fue baja -- intenta en un lugar mas abierto si puedes.";
  } else {
    msg.className = "ok";
    msg.textContent = "Ubicacion registrada.";
  }
}

function dibujarRuta(d) {
  $("#titulo-ruta").textContent = `${d.colonia} -- Ruta ${d.turno}`;

  const cajaAcceso = $("#caja-acceso");
  cajaAcceso.className = "";
  if (!d.acceso.needs_transit) {
    cajaAcceso.classList.add("caminable");
  } else if (d.acceso.fuera_de_cobertura) {
    cajaAcceso.classList.add("cobertura");
  }
  cajaAcceso.textContent = d.instruccion_acceso_texto;

  $("#stats-ruta").innerHTML = `
    <span>Calles: <b>${d.calle_inicio}</b> a <b>${d.calle_fin}</b></span>
    <span>Distancia: <b>${d.km_total} km</b></span>
    <span>Puertas: <b>${d.puertas_estimadas}</b></span>`;

  $("#texto-pasos").innerHTML = `<ol id="lista-pasos">${d.instrucciones
    .map((p) => `<li>${p.replace(/^\d+\.\s*/, "")}</li>`)
    .join("")}</ol>`;

  if (mapa) { mapa.remove(); mapa = null; }
  mapa = L.map("mapa", { zoomControl: true });
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap",
  }).addTo(mapa);

  const capas = [];

  if (d.colonia_poligono) {
    capas.push(L.polygon(d.colonia_poligono, { color: "#D6AE39", weight: 1.5, fillOpacity: 0.12 }).addTo(mapa));
  }

  capas.push(L.polyline(d.coords, { color: "#dc2626", weight: 4 }).addTo(mapa));
  L.circleMarker(d.coords[0], { radius: 7, color: "#16a34a", fillColor: "#16a34a", fillOpacity: 1 })
    .addTo(mapa).bindPopup("Inicio de tu ruta");
  L.circleMarker(d.coords[d.coords.length - 1], { radius: 7, color: "#111827", fillColor: "#111827", fillOpacity: 1 })
    .addTo(mapa).bindPopup("Fin de tu ruta");

  if (d.ruta_camion) {
    capas.push(
      L.polyline(d.ruta_camion.coords, { color: d.ruta_camion.color, weight: 3, dashArray: "6 8", opacity: 0.85 }).addTo(mapa)
    );
    const iconoBus = (colorFondo) =>
      L.divIcon({
        html: `<div style="font-size:15px;background:${colorFondo};border-radius:50%;width:26px;height:26px;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.4);">&#128652;</div>`,
        className: "",
        iconSize: [26, 26],
      });
    if (d.acceso.punto_abordaje) {
      L.marker(d.acceso.punto_abordaje, { icon: iconoBus("#22c55e") })
        .addTo(mapa).bindPopup(`Abordar aqui: ${d.acceso.calle_abordaje_oficinas || ""}`);
    }
    if (d.acceso.punto_bajada) {
      L.marker(d.acceso.punto_bajada, { icon: iconoBus("#2563eb") })
        .addTo(mapa).bindPopup(`Bajar aqui: ${d.acceso.calle_bajada || ""}`);
    }
  }

  L.marker(d.oficinas, { icon: L.divIcon({ html: "\uD83C\uDFE2", className: "", iconSize: [24, 24] }) })
    .addTo(mapa).bindPopup("Oficinas Temporales");

  const grupo = L.featureGroup(capas);
  mapa.fitBounds(grupo.getBounds(), { padding: [24, 24] });

  iniciarUbicacion();
}

// ---------------------------------------------------------------------
// Punterito azul de "donde estoy parado" en el mapa -- 100% local en el
// navegador, NUNCA se envia a la base de datos. Distinto del boton
// "Reportar mi ubicacion" de arriba, que si manda el dato a Supabase.
// ---------------------------------------------------------------------
$("#btn-ubicacion").addEventListener("click", () => {
  if (watchId !== null) {
    detenerUbicacion();
  } else {
    iniciarUbicacion();
  }
});

function iniciarUbicacion() {
  const msgUbicacion = $("#msg-ubicacion");
  if (msgUbicacion) msgUbicacion.textContent = "";

  if (!navigator.geolocation) {
    if (msgUbicacion) msgUbicacion.textContent = "Tu navegador no soporta ubicacion GPS.";
    return;
  }

  let primeraVez = true;
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const ll = [pos.coords.latitude, pos.coords.longitude];
      if (!marcadorUbicacion) {
        marcadorUbicacion = L.circleMarker(ll, { radius: 8, color: "#2563eb", fillColor: "#60a5fa", fillOpacity: 1, weight: 2 }).addTo(mapa);
        circuloPrecision = L.circle(ll, { radius: pos.coords.accuracy, color: "#2563eb", weight: 1, fillOpacity: 0.08 }).addTo(mapa);
      } else {
        marcadorUbicacion.setLatLng(ll);
        circuloPrecision.setLatLng(ll);
        circuloPrecision.setRadius(pos.coords.accuracy);
      }
      if (primeraVez && mapa) {
        mapa.panTo(ll);
        primeraVez = false;
      }
      const btn = $("#btn-ubicacion");
      btn.textContent = "Ubicacion activa (toca para apagar)";
      btn.classList.add("activo");
    },
    (err) => {
      if (msgUbicacion) {
        msgUbicacion.textContent = "No se pudo activar: " + err.message + " (codigo " + err.code + ")";
      }
      detenerUbicacion();
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
  );
}

function detenerUbicacion() {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  if (marcadorUbicacion) { marcadorUbicacion.remove(); marcadorUbicacion = null; }
  if (circuloPrecision) { circuloPrecision.remove(); circuloPrecision = null; }
  const btn = $("#btn-ubicacion");
  if (btn) {
    btn.textContent = "Activar mi ubicacion en vivo";
    btn.classList.remove("activo");
  }
}
