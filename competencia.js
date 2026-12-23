// GEORECON 2.0 - Captura de precios de competencia + comparativo automatico.
// Mismo patron que registrodecartas.js: identificacion por numero de empleado
// (sin login fuerte), pensado para capturarse desde el celular en campo.

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (sel) => document.querySelector(sel);

const pantallaNumero = $("#pantalla-numero");
const pantallaPrincipal = $("#pantalla-principal");

let numeroEmpleadoActual = null;

// Mapa "articulo en minusculas" -> lista de marcas, armado desde el catalogo
// de Supabase + lo que ya se ha capturado antes. Alimenta el datalist de
// marcas en cascada; nunca bloquea si el articulo/marca no esta aqui.
let catalogoArticuloMarca = new Map();

// ---------------------------------------------------------------------
// Paso 1: identificarse con el numero de empleado (solo para auditoria,
// igual criterio que el resto de GEORECON -- no es autenticacion fuerte).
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
  pantallaNumero.style.display = "none";
  pantallaPrincipal.style.display = "block";
  $("#quien-captura").innerHTML =
    `Capturando como empleado <strong>${numeroEmpleadoActual}</strong> &middot; ` +
    `<button type="button" id="btn-cambiar-numero">cambiar</button>`;
  $("#btn-cambiar-numero").addEventListener("click", () => {
    numeroEmpleadoActual = null;
    pantallaPrincipal.style.display = "none";
    pantallaNumero.style.display = "block";
    $("#numero-empleado").value = "";
  });

  cargarCatalogo();
  cargarComparativo();
}

// ---------------------------------------------------------------------
// Catalogo articulo -> marcas (cascada). Se arma con el catalogo oficial
// de Supabase + los articulos que ya se han capturado antes, para no perder
// sugerencias aunque un articulo nuevo todavia no este en el catalogo.
// ---------------------------------------------------------------------
async function cargarCatalogo() {
  const { data, error } = await sb
    .from("catalogo_articulos_marcas")
    .select("articulo, marca")
    .eq("activo", true);

  catalogoArticuloMarca = new Map();
  if (!error && data) {
    for (const fila of data) {
      agregarAlCatalogo(fila.articulo, fila.marca);
    }
  }

  actualizarListaArticulos();
}

function agregarAlCatalogo(articulo, marca) {
  const clave = articulo.trim().toLowerCase();
  if (!catalogoArticuloMarca.has(clave)) {
    catalogoArticuloMarca.set(clave, { nombre: articulo.trim(), marcas: new Set() });
  }
  if (marca) catalogoArticuloMarca.get(clave).marcas.add(marca.trim());
}

function actualizarListaArticulos() {
  const articulos = [...catalogoArticuloMarca.values()].map((v) => v.nombre).sort();
  $("#lista-articulos").innerHTML = articulos.map((a) => `<option value="${escaparHtml(a)}"></option>`).join("");
}

$("#c-articulo").addEventListener("input", actualizarListaMarcas);

function actualizarListaMarcas() {
  const clave = $("#c-articulo").value.trim().toLowerCase();
  const entrada = catalogoArticuloMarca.get(clave);
  const marcas = entrada ? [...entrada.marcas].sort() : [];
  $("#lista-marcas").innerHTML = marcas.map((m) => `<option value="${escaparHtml(m)}"></option>`).join("");
}

// ---------------------------------------------------------------------
// Guardar una captura nueva
// ---------------------------------------------------------------------
$("#btn-guardar-captura").addEventListener("click", guardarCaptura);

// Las 3 opciones de tienda son radios (no datalist/select) para que se vean
// las 3 de un jalon sin tener que desplegar nada -- aqui nomas le pintamos
// un resaltado a la que este marcada, para que se note bien en el celular.
document.querySelectorAll('input[name="c-tienda"]').forEach((radio) => {
  radio.addEventListener("change", actualizarResaltadoTienda);
});

function actualizarResaltadoTienda() {
  document.querySelectorAll(".opcion-tienda").forEach((etiqueta) => {
    const radio = etiqueta.querySelector('input[name="c-tienda"]');
    etiqueta.classList.toggle("seleccionada", radio.checked);
  });
}

function obtenerTiendaSeleccionada() {
  const radio = document.querySelector('input[name="c-tienda"]:checked');
  return radio ? radio.value : "";
}

async function guardarCaptura() {
  const msg = $("#msg-captura");
  msg.className = "";
  msg.textContent = "";

  const tienda = obtenerTiendaSeleccionada();
  const articulo = $("#c-articulo").value.trim();
  const marca = $("#c-marca").value.trim();
  const piezas = parseFloat($("#c-piezas").value);
  const presentacion = parseFloat($("#c-presentacion").value);
  const unidad = $("#c-unidad").value;
  const precio = parseFloat($("#c-precio").value);

  if (!tienda || !articulo || !marca) {
    msg.className = "error";
    msg.textContent = "Falta la tienda, el articulo o la marca -- los tres son obligatorios.";
    return;
  }
  if (!(piezas > 0) || !(presentacion > 0) || !(precio > 0)) {
    msg.className = "error";
    msg.textContent = "Piezas, presentacion y precio deben ser numeros mayores a 0.";
    return;
  }

  $("#btn-guardar-captura").disabled = true;

  const { error } = await sb.rpc("registrar_captura_competencia", {
    p_numero_empleado: numeroEmpleadoActual,
    p_articulo: articulo,
    p_marca: marca,
    p_tienda: tienda,
    p_piezas_por_paquete: piezas,
    p_presentacion: presentacion,
    p_unidad_captura: unidad,
    p_precio: precio,
    p_notas: null,
  });

  $("#btn-guardar-captura").disabled = false;

  if (error) {
    msg.className = "error";
    msg.textContent = error.message;
    return;
  }

  msg.className = "ok";
  msg.textContent = `Guardado: ${tienda} - ${articulo}.`;

  // Sumamos lo que se acaba de capturar al catalogo en memoria, asi la
  // sugerencia aparece de inmediato sin esperar a releer Supabase.
  agregarAlCatalogo(articulo, marca);
  actualizarListaArticulos();
  actualizarListaMarcas();

  // Dejamos el articulo/tienda por si va a capturar la siguiente competencia
  // del mismo producto, solo limpiamos los numeros.
  $("#c-marca").value = "";
  $("#c-piezas").value = "";
  $("#c-presentacion").value = "";
  $("#c-precio").value = "";

  cargarComparativo();
}

// ---------------------------------------------------------------------
// Comparativo automatico: trae el resultado ya calculado por la funcion
// comparativo_competencia() (toda la "magia" vive en el SQL, aqui solo
// se agrupa por articulo para pintarlo).
// ---------------------------------------------------------------------
$("#btn-refrescar").addEventListener("click", cargarComparativo);
$("#btn-exportar").addEventListener("click", exportarComparativoCsv);
$("#btn-limpiar-todo").addEventListener("click", limpiarTodo);

// Ultimo resultado cargado del comparativo, para que "Exportar CSV" no
// tenga que volver a pedirle nada a Supabase -- exporta lo que ya se ve.
let ultimoComparativo = [];

async function cargarComparativo() {
  const vacio = $("#vacio-comparativo");
  const cuerpo = $("#cuerpo-comparativo");
  vacio.style.display = "block";
  vacio.textContent = "Cargando...";
  cuerpo.innerHTML = "";

  const { data, error } = await sb.rpc("comparativo_competencia");

  if (error) {
    vacio.textContent = `No se pudo cargar el comparativo: ${error.message}`;
    return;
  }

  ultimoComparativo = data || [];

  if (!data || data.length === 0) {
    vacio.textContent =
      "Todavia no hay suficientes capturas para comparar (se necesita Sam's Club + al menos " +
      "una tienda mas del mismo articulo).";
    return;
  }

  vacio.style.display = "none";

  // Se agrupa por articulo + marca de referencia (no solo articulo) para
  // que cada marca capturada en Sam's Club tenga su propio bloque
  // comparativo -- asi "Leche Lala" y "Leche Nutrileche" se ven aparte en
  // vez de que la mas reciente tape a la anterior.
  const porGrupo = new Map();
  for (const fila of data) {
    const clave = fila.marca_referencia ? `${fila.articulo}::${fila.marca_referencia}` : fila.articulo;
    if (!porGrupo.has(clave)) porGrupo.set(clave, []);
    porGrupo.get(clave).push(fila);
  }

  cuerpo.innerHTML = [...porGrupo.values()]
    .map((filas) => renderGrupoArticulo(filas[0].articulo, filas))
    .join("");
}

function renderGrupoArticulo(articulo, filas) {
  const ref = filas[0];
  const banner = ref.marca_referencia ? `${articulo} ${ref.marca_referencia}` : articulo;

  // Orden fijo: Sam's Club siempre primero (ya va aparte abajo), y las
  // demas tiendas alfabeticamente -- asi el orden nunca depende de en que
  // momento se capturo cada precio.
  const filasOrdenadas = [...filas].sort((a, b) =>
    a.tienda_competencia.localeCompare(b.tienda_competencia, "es")
  );

  const lineasCompetencia = filasOrdenadas
    .map((f) => {
      const clase = f.diferencia_paquete > 0 ? "mas-caro" : f.diferencia_paquete < 0 ? "mas-barato" : "";
      const marcaTxt = f.marca_competencia ? ` &middot; marca: ${escaparHtml(f.marca_competencia)}` : "";
      return `
        <li>
          <span class="tienda-nombre">${escaparHtml(f.tienda_competencia)}</span>
          <span class="tienda-precio ${clase}">${formatoMoneda(f.precio_paquete_equivalente)}</span>
          <span class="tienda-detalle">
            equivalente a tu paquete (diferencia ${formatoDiferencia(f.diferencia_paquete)}) &middot;
            precio real ${formatoMoneda(f.precio_paquete_competencia)} por
            ${f.piezas_competencia} &times; ${f.presentacion_competencia} ${ref.unidad_referencia}${marcaTxt}
            &middot; capturado ${formatoFecha(f.actualizado_competencia)}
          </span>
        </li>`;
    })
    .join("");

  return `
    <div class="grupo-articulo">
      <h3>${escaparHtml(banner)}</h3>
      <ul class="lista-precios-tienda">
        <li class="fila-referencia">
          <span class="tienda-nombre">Sam's Club</span>
          <span class="tienda-precio">${formatoMoneda(ref.precio_paquete_referencia)}</span>
          <span class="tienda-detalle">${ref.piezas_referencia} &times; ${ref.presentacion_referencia} ${ref.unidad_referencia} &middot; capturado ${formatoFecha(ref.actualizado_referencia)}</span>
        </li>
        ${lineasCompetencia}
      </ul>
    </div>`;
}

function formatoMoneda(valor) {
  if (valor === null || valor === undefined) return "-";
  return `$${Number(valor).toFixed(2)}`;
}

function formatoDiferencia(valor) {
  if (valor === null || valor === undefined) return "-";
  const signo = valor > 0 ? "+" : "";
  return `${signo}$${Number(valor).toFixed(2)}`;
}

function formatoFecha(iso) {
  if (!iso) return "-";
  const fecha = new Date(iso);
  return fecha.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
}

// ---------------------------------------------------------------------
// Exportar a CSV lo que ya esta cargado en pantalla (no vuelve a pedirle
// nada a Supabase, exporta exactamente lo que se ve).
// ---------------------------------------------------------------------
function exportarComparativoCsv() {
  if (!ultimoComparativo.length) {
    alert("Todavia no hay datos en el comparativo para exportar.");
    return;
  }

  const encabezados = [
    "Articulo", "Marca Sam's", "Piezas Sam's", "Presentacion Sam's", "Unidad", "Precio Sam's",
    "Fecha captura Sam's", "Tienda competencia", "Marca competencia", "Piezas competencia",
    "Presentacion competencia", "Precio real competencia", "Precio equivalente pieza",
    "Precio equivalente paquete", "Diferencia pieza", "Diferencia paquete", "Fecha captura competencia",
  ];

  const filas = ultimoComparativo.map((f) => [
    f.articulo, f.marca_referencia ?? "", f.piezas_referencia, f.presentacion_referencia, f.unidad_referencia,
    f.precio_paquete_referencia, formatoFecha(f.actualizado_referencia), f.tienda_competencia,
    f.marca_competencia ?? "", f.piezas_competencia, f.presentacion_competencia, f.precio_paquete_competencia,
    f.precio_pieza_equivalente, f.precio_paquete_equivalente, f.diferencia_pieza, f.diferencia_paquete,
    formatoFecha(f.actualizado_competencia),
  ]);

  const csv = [encabezados, ...filas].map((fila) => fila.map(celdaCsv).join(",")).join("\r\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  const hoy = new Date().toISOString().slice(0, 10);
  enlace.href = url;
  enlace.download = `comparativo-competencia-${hoy}.csv`;
  enlace.click();
  URL.revokeObjectURL(url);
}

function celdaCsv(valor) {
  const texto = String(valor ?? "");
  if (/[",\n]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

// ---------------------------------------------------------------------
// Limpiar todo: borra (desactiva) TODAS las capturas de competencia, de
// todas las tiendas y articulos, para todos. Pide escribir "BORRAR" como
// confirmacion extra porque no hay un segundo filtro de permisos aqui.
// ---------------------------------------------------------------------
async function limpiarTodo() {
  const confirmacion = prompt(
    "Esto borra TODAS las capturas de precios de competencia (de todas las tiendas y articulos, " +
    "de todos los que han capturado). No se puede deshacer desde aqui.\n\n" +
    "Escribe BORRAR (en mayusculas) para confirmar:"
  );
  if (confirmacion !== "BORRAR") return;

  const { data, error } = await sb.rpc("limpiar_capturas_competencia", {
    p_numero_empleado: numeroEmpleadoActual,
  });

  if (error) {
    alert(`No se pudo limpiar: ${error.message}`);
    return;
  }

  alert(`Listo, se borraron ${data} captura(s). El tablero quedo en blanco.`);
  cargarComparativo();
}

function escaparHtml(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}
