// GEORECON 2.0 - Cobertura del catalogo de rutas (las 893), panel de
// Supervision. Distinto de "Ruta finalizada" (etapa11, por dia/asignacion):
// aqui el admin decide a mano cuando una ruta del CATALOGO ya quedo
// completamente trabajada y no se debe volver a asignar (etapa17).
//
// Depende de globals definidos en supervision.js (sb, $) -- mismo patron de
// scripts clasicos compartiendo scope que ya usan incentivos.js/
// incentivos-calculadora.js.

let catalogoCobertura = []; // [{ ruta_id, colonia, turno, finalizada, finalizada_en }]

async function cargarCatalogoCobertura() {
  const vacio = $("#vacio-cobertura");
  vacio.style.display = "block";
  vacio.textContent = "Cargando catalogo...";

  const { data, error } = await sb
    .from("rutas_catalogo")
    .select("ruta_id, colonia, turno, finalizada, finalizada_en")
    .eq("activa", true)
    .order("colonia", { ascending: true });

  if (error) {
    vacio.textContent = "No se pudo cargar el catalogo: " + error.message;
    return;
  }

  catalogoCobertura = data || [];
  renderResumenCobertura();
  filtrarYRenderizarCobertura();
}

function renderResumenCobertura() {
  const total = catalogoCobertura.length;
  const finalizadas = catalogoCobertura.filter((r) => r.finalizada).length;
  const pendientes = total - finalizadas;
  const porcentaje = total ? Math.round((finalizadas / total) * 100) : 0;

  $("#resumen-cobertura").innerHTML = `
    <div class="pastilla sin-reportar">Total: ${total}</div>
    <div class="pastilla en-ruta">Finalizadas: ${finalizadas} (${porcentaje}%)</div>
    <div class="pastilla fuera-de-ruta">Pendientes: ${pendientes}</div>
  `;
}

// Limite de filas a dibujar de un jalon -- en la practica casi siempre se
// busca por colonia (pocas rutas), esto solo evita pintar las 893 de golpe
// si alguien deja el filtro vacio.
const LIMITE_FILAS_COBERTURA = 150;

function filtrarYRenderizarCobertura() {
  const texto = $("#cob-colonia").value.trim().toLowerCase();
  const estado = $("#cob-estado").value;

  const filtradas = catalogoCobertura.filter((r) => {
    if (texto && !r.colonia.toLowerCase().includes(texto) && !r.ruta_id.toLowerCase().includes(texto)) {
      return false;
    }
    if (estado === "FINALIZADA" && !r.finalizada) return false;
    if (estado === "PENDIENTE" && r.finalizada) return false;
    return true;
  });

  renderTablaCobertura(filtradas);
}

function renderTablaCobertura(filas) {
  const vacio = $("#vacio-cobertura");
  const tabla = $("#tabla-cobertura");
  const cuerpo = $("#cuerpo-cobertura");

  if (filas.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "Sin resultados para ese filtro.";
    tabla.style.display = "none";
    return;
  }

  const mostrar = filas.slice(0, LIMITE_FILAS_COBERTURA);
  vacio.style.display = filas.length > LIMITE_FILAS_COBERTURA ? "block" : "none";
  vacio.textContent = filas.length > LIMITE_FILAS_COBERTURA
    ? `Mostrando ${LIMITE_FILAS_COBERTURA} de ${filas.length} -- afina el filtro de colonia para ver menos de un jalon.`
    : "";

  tabla.style.display = "table";
  cuerpo.innerHTML = "";

  mostrar.forEach((r) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${r.ruta_id}</td>
      <td>${r.colonia}</td>
      <td>${r.turno}</td>
      <td><span class="badge ${r.finalizada ? "en-ruta" : "sin-reportar"}">${r.finalizada ? "Finalizada" : "Pendiente"}</span></td>
      <td>${r.finalizada_en ? new Date(r.finalizada_en).toLocaleDateString("es-MX") : "-"}</td>
      <td><button type="button" class="btn-toggle-cobertura">${r.finalizada ? "Reabrir" : "Marcar finalizada"}</button></td>
    `;
    tr.querySelector(".btn-toggle-cobertura").addEventListener("click", () => alternarFinalizada(r));
    cuerpo.appendChild(tr);
  });
}

async function alternarFinalizada(ruta) {
  const nuevoValor = !ruta.finalizada;

  if (nuevoValor) {
    const confirmado = confirm(
      `¿Marcar la ruta ${ruta.ruta_id} (${ruta.colonia}, turno ${ruta.turno}) como FINALIZADA?\n\n` +
      `Ya no va a aparecer para asignar en el panel de Asignaciones. Puedes reabrirla despues si te equivocas.`
    );
    if (!confirmado) return;
  }

  const { data: sesion } = await sb.auth.getUser();
  const { error } = await sb
    .from("rutas_catalogo")
    .update({
      finalizada: nuevoValor,
      finalizada_en: nuevoValor ? new Date().toISOString() : null,
      finalizada_por: nuevoValor && sesion.user ? sesion.user.id : null,
    })
    .eq("ruta_id", ruta.ruta_id);

  if (error) {
    alert("No se pudo actualizar: " + error.message);
    return;
  }

  ruta.finalizada = nuevoValor;
  ruta.finalizada_en = nuevoValor ? new Date().toISOString() : null;
  renderResumenCobertura();
  filtrarYRenderizarCobertura();
}

$("#cob-colonia").addEventListener("input", filtrarYRenderizarCobertura);
$("#cob-estado").addEventListener("change", filtrarYRenderizarCobertura);

// ---------------------------------------------------------------------
// Inicio -- llamado desde supervision.js justo despues del login exitoso.
// ---------------------------------------------------------------------
function iniciarCoberturaRutas() {
  cargarCatalogoCobertura();
}
