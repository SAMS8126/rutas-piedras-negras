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

async function guardarCaptura() {
  const msg = $("#msg-captura");
  msg.className = "";
  msg.textContent = "";

  const tienda = $("#c-tienda").value.trim();
  const articulo = $("#c-articulo").value.trim();
  const marca = $("#c-marca").value.trim();
  const piezas = parseFloat($("#c-piezas").value);
  const presentacion = parseFloat($("#c-presentacion").value);
  const unidad = $("#c-unidad").value;
  const precio = parseFloat($("#c-precio").value);
  const notas = $("#c-notas").value.trim();

  if (!tienda || !articulo) {
    msg.className = "error";
    msg.textContent = "Falta la tienda o el articulo.";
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
    p_marca: marca || null,
    p_tienda: tienda,
    p_piezas_por_paquete: piezas,
    p_presentacion: presentacion,
    p_unidad_captura: unidad,
    p_precio: precio,
    p_notas: notas || null,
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
  $("#c-notas").value = "";

  cargarComparativo();
}

// ---------------------------------------------------------------------
// Comparativo automatico: trae el resultado ya calculado por la funcion
// comparativo_competencia() (toda la "magia" vive en el SQL, aqui solo
// se agrupa por articulo para pintarlo).
// ---------------------------------------------------------------------
$("#btn-refrescar").addEventListener("click", cargarComparativo);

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
  const filasHtml = filas
    .map((f) => {
      const claseDiferenciaPieza = f.diferencia_pieza > 0 ? "mas-caro" : f.diferencia_pieza < 0 ? "mas-barato" : "";
      const claseDiferenciaPaquete = f.diferencia_paquete > 0 ? "mas-caro" : f.diferencia_paquete < 0 ? "mas-barato" : "";
      return `
        <tr>
          <td>${escaparHtml(f.tienda_competencia)}${f.marca_competencia ? ` (${escaparHtml(f.marca_competencia)})` : ""}</td>
          <td class="num">${formatoMoneda(f.precio_paquete_competencia)}</td>
          <td class="num">${f.piezas_competencia} &times; ${f.presentacion_competencia}</td>
          <td class="num">${formatoMoneda(f.precio_pieza_equivalente)}</td>
          <td class="num ${claseDiferenciaPieza}">${formatoDiferencia(f.diferencia_pieza)}</td>
          <td class="num">${formatoMoneda(f.precio_paquete_equivalente)}</td>
          <td class="num ${claseDiferenciaPaquete}">${formatoDiferencia(f.diferencia_paquete)}</td>
        </tr>`;
    })
    .join("");

  return `
    <div class="grupo-articulo">
      <h3>${escaparHtml(articulo)}${ref.marca_referencia ? ` &middot; ${escaparHtml(ref.marca_referencia)}` : ""}</h3>
      <div class="ref">
        Referencia Sam's Club${ref.marca_referencia ? ` (${escaparHtml(ref.marca_referencia)})` : ""}:
        ${ref.piezas_referencia} pieza(s) de ${ref.presentacion_referencia} ${ref.unidad_referencia} &middot;
        paquete ${formatoMoneda(ref.precio_paquete_referencia)} &middot;
        pieza ${formatoMoneda(ref.precio_pieza_referencia)}
      </div>
      <table>
        <thead>
          <tr>
            <th>Competencia</th>
            <th>Precio real</th>
            <th>Piezas &times; present.</th>
            <th>Pieza equiv.</th>
            <th>Dif. pieza</th>
            <th>Paquete equiv.</th>
            <th>Dif. paquete</th>
          </tr>
        </thead>
        <tbody>${filasHtml}</tbody>
      </table>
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

function escaparHtml(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}
