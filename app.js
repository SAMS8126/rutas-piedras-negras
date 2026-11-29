// GEORECON Piedras Negras -- Mini-App movil "Mi Ruta de Hoy"
// Pedido de Alex (2026-11-28): sin VPN de Walmart, sin My Maps (no se
// puede aislar una capa por link), con ubicacion GPS en vivo como la que
// pedia de Google Maps. Carga ligera: solo indice_rutas.json al abrir
// (texto, ~140KB), y el detalle de la ruta elegida (~5KB) al tocarla.

const $ = (sel) => document.querySelector(sel);

const pantallaBusqueda = $("#pantalla-busqueda");
const pantallaMapa = $("#pantalla-mapa");
const buscador = $("#buscador");
const btnHoy = $("#btn-hoy");
const listaResultados = $("#lista-resultados");
const btnVolver = $("#btn-volver");
const tituloRuta = $("#titulo-ruta");
const cajaAcceso = $("#caja-acceso");
const statsRuta = $("#stats-ruta");
const btnUbicacion = $("#btn-ubicacion");
const textoPasos = $("#texto-pasos");

let INDICE = [];
let soloHoy = false;
let mapa = null;
let watchId = null;
let marcadorUbicacion = null;
let circuloPrecision = null;

// ---------------------------------------------------------------------
// Carga del indice (una sola vez, al abrir la pagina)
// ---------------------------------------------------------------------
fetch("indice_rutas.json")
  .then((r) => r.json())
  .then((data) => {
    INDICE = data;
    pintarResultados(INDICE);
  })
  .catch(() => {
    listaResultados.innerHTML = `<div id="vacio">No se pudo cargar el listado de rutas. Revisa tu conexion e intenta de nuevo.</div>`;
  });

function fechaHoyTexto() {
  const hoy = new Date();
  const dd = String(hoy.getDate()).padStart(2, "0");
  const mm = String(hoy.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${hoy.getFullYear()}`;
}

function pintarResultados(lista) {
  if (lista.length === 0) {
    listaResultados.innerHTML = `<div id="vacio">No encontre ninguna ruta con eso. Intenta con el nombre de tu colonia.</div>`;
    return;
  }
  listaResultados.innerHTML = lista
    .map((r) => {
      const fecha = r.fecha_programada ? `${r.dia_semana} ${r.fecha_programada}` : "Sin fecha asignada";
      return `<div class="fila-resultado" data-archivo="${r.archivo}">
        <div>
          <div class="nombre">${r.colonia} -- Ruta ${r.turno}</div>
          <div class="detalle">${fecha}</div>
        </div>
        <div class="chev">&#8250;</div>
      </div>`;
    })
    .join("");
}

function filtrarYPintar() {
  const texto = buscador.value.trim().toLowerCase();
  const hoyTxt = fechaHoyTexto();
  let lista = INDICE;
  if (soloHoy) lista = lista.filter((r) => r.fecha_programada === hoyTxt);
  if (texto) {
    lista = lista.filter(
      (r) =>
        r.colonia.toLowerCase().includes(texto) ||
        r.ruta_id.toLowerCase().includes(texto) ||
        (r.dia_semana || "").toLowerCase().includes(texto) ||
        (r.fecha_programada || "").includes(texto)
    );
  }
  pintarResultados(lista);
}

buscador.addEventListener("input", filtrarYPintar);
btnHoy.addEventListener("click", () => {
  soloHoy = !soloHoy;
  btnHoy.textContent = soloHoy ? "\u2705 Viendo solo HOY (toca para ver todas)" : "\uD83D\uDCC5 Ver solo rutas de HOY";
  filtrarYPintar();
});

listaResultados.addEventListener("click", (ev) => {
  const fila = ev.target.closest(".fila-resultado");
  if (!fila) return;
  abrirRuta(fila.dataset.archivo);
});

// ---------------------------------------------------------------------
// Pantalla de mapa
// ---------------------------------------------------------------------
function abrirRuta(archivo) {
  fetch(`rutas/${archivo}`)
    .then((r) => r.json())
    .then((detalle) => {
      pantallaBusqueda.style.display = "none";
      pantallaMapa.style.display = "flex";
      dibujarRuta(detalle);
    })
    .catch(() => alert("No se pudo cargar esa ruta, revisa tu conexion."));
}

btnVolver.addEventListener("click", () => {
  pantallaMapa.style.display = "none";
  pantallaBusqueda.style.display = "flex";
  detenerUbicacion();
});

function dibujarRuta(d) {
  tituloRuta.textContent = `${d.colonia} -- Ruta ${d.turno}${d.fecha_programada ? " (" + d.dia_semana + " " + d.fecha_programada + ")" : ""}`;

  // Caja de acceso (como llegar desde Oficinas)
  cajaAcceso.className = "";
  if (!d.acceso.needs_transit) {
    cajaAcceso.classList.add("caminable");
  } else if (d.acceso.fuera_de_cobertura) {
    cajaAcceso.classList.add("cobertura");
  }
  cajaAcceso.textContent = d.instruccion_acceso_texto;

  statsRuta.innerHTML = `
    <span>Calles: <b>${d.calle_inicio}</b> a <b>${d.calle_fin}</b></span>
    <span>Distancia: <b>${d.km_total} km</b></span>
    <span>Puertas: <b>${d.puertas_estimadas}</b></span>`;

  textoPasos.innerHTML = `<ol id="lista-pasos">${d.instrucciones.map((p) => `<li>${p.replace(/^\d+\.\s*/, "")}</li>`).join("")}</ol>`;

  if (mapa) { mapa.remove(); mapa = null; }
  mapa = L.map("mapa", { zoomControl: true });
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap",
  }).addTo(mapa);

  const capas = [];

  if (d.colonia_poligono) {
    const poligono = L.polygon(d.colonia_poligono, { color: "#D6AE39", weight: 1.5, fillOpacity: 0.12 }).addTo(mapa);
    capas.push(poligono);
  }

  const lineaRuta = L.polyline(d.coords, { color: "#dc2626", weight: 4 }).addTo(mapa);
  capas.push(lineaRuta);
  L.circleMarker(d.coords[0], { radius: 7, color: "#16a34a", fillColor: "#16a34a", fillOpacity: 1 })
    .addTo(mapa).bindPopup("Inicio de tu ruta");
  L.circleMarker(d.coords[d.coords.length - 1], { radius: 7, color: "#111827", fillColor: "#111827", fillOpacity: 1 })
    .addTo(mapa).bindPopup("Fin de tu ruta");

  if (d.ruta_camion) {
    const lineaBus = L.polyline(d.ruta_camion.coords, {
      color: d.ruta_camion.color, weight: 3, dashArray: "6 8", opacity: 0.85,
    }).addTo(mapa);
    capas.push(lineaBus);

    const iconoBus = (colorFondo) =>
      L.divIcon({
        html: `<div style="font-size:15px;background:${colorFondo};border-radius:50%;width:26px;height:26px;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.4);">&#128652;</div>`,
        className: "", iconSize: [26, 26],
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
// GPS en vivo -- reemplaza lo que Alex queria de Google Maps ("ver si
// estoy dentro de la ruta o no") sin necesitar la app ni una cuenta.
// ---------------------------------------------------------------------
btnUbicacion.addEventListener("click", () => {
  if (watchId !== null) {
    detenerUbicacion();
  } else {
    iniciarUbicacion();
  }
});

function iniciarUbicacion() {
  if (!navigator.geolocation) {
    alert("Tu navegador no soporta ubicacion GPS.");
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
      if (primeraVez) {
        mapa.panTo(ll);
        primeraVez = false;
      }
      btnUbicacion.textContent = "\uD83D\uDCCD Ubicacion activa (toca para apagar)";
      btnUbicacion.classList.add("activo");
    },
    (err) => {
      alert("No se pudo obtener tu ubicacion: " + err.message + ". Revisa el permiso de ubicacion del navegador.");
      detenerUbicacion();
    },
    { enableHighAccuracy: true, maximumAge: 5000 }
  );
}

function detenerUbicacion() {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  if (marcadorUbicacion) { marcadorUbicacion.remove(); marcadorUbicacion = null; }
  if (circuloPrecision) { circuloPrecision.remove(); circuloPrecision = null; }
  btnUbicacion.textContent = "\uD83D\uDCCD Activar mi ubicacion en vivo";
  btnUbicacion.classList.remove("activo");
}
