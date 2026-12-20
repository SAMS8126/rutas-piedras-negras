// GEORECON 2.0 - Panel administrativo
// Depende de supabase-config.js (SUPABASE_URL, SUPABASE_ANON_KEY) cargado antes.

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel) => document.querySelector(sel);

const pantallaLogin = $("#pantalla-login");
const panel = $("#panel");
const btnLogout = $("#btn-logout");
const loginError = $("#login-error");

let mapaRutas = {}; // ruta_id -> { colonia, turno }
let etiquetaARutaId = {}; // "RUTA_ID -- Colonia (Turno N)" -> ruta_id
let INDICE_RUTAS = []; // indice_rutas.json completo (mismo que usa la mini-app publica)
let etiquetaAEmpleado = {}; // "Nombre (numero)" -> numero_empleado

// ---------------------------------------------------------------------
// Catalogos ligeros (archivos publicos, no requieren sesion) para
// sugerir rutas del dia / empresas B2B en la seccion de asignacion.
// ---------------------------------------------------------------------
fetch("indice_rutas.json")
  .then((r) => r.json())
  .then((data) => {
    INDICE_RUTAS = data;
    actualizarRutasDelDia();
  })
  .catch(() => console.error("No se pudo cargar indice_rutas.json"));

fetch("empresas_b2b.json")
  .then((r) => r.json())
  .then((data) => {
    const datalist = $("#lista-empresas");
    datalist.innerHTML = "";
    data.forEach((e) => {
      const opt = document.createElement("option");
      opt.value = e.empresa;
      datalist.appendChild(opt);
    });
  })
  .catch(() => console.error("No se pudo cargar empresas_b2b.json"));

// yyyy-mm-dd (input type=date) -> dd/mm/yyyy (formato de indice_rutas.json)
function isoADiaMesAnio(iso) {
  const [anio, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${anio}`;
}

// ---------------------------------------------------------------------
// Sesion / login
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
  cargarEmpleadosEnDatalist();
  cargarRutasFinalizadasSet();
  cargarCatalogoCompetencia();
}

// ---------------------------------------------------------------------
// Datalist de empleados (seccion 3): escribe el nombre y elige de la
// lista. Se recarga cada vez que se da de alta un empleado nuevo (arriba
// en la seccion 1 o por carga masiva) para que aparezca sin refrescar.
// ---------------------------------------------------------------------
async function cargarEmpleadosEnDatalist() {
  const { data, error } = await sb
    .from("empleados")
    .select("numero_empleado, nombre_completo")
    .eq("activo", true)
    .order("nombre_completo", { ascending: true });

  if (error) {
    console.error("No se pudo cargar el catalogo de empleados:", error.message);
    return;
  }

  const datalist = $("#lista-empleados");
  datalist.innerHTML = "";
  etiquetaAEmpleado = {};

  data.forEach((e) => {
    const etiqueta = `${e.nombre_completo} (${e.numero_empleado})`;
    etiquetaAEmpleado[etiqueta] = e.numero_empleado;

    const opt = document.createElement("option");
    opt.value = etiqueta;
    datalist.appendChild(opt);
  });
}

// El input de la seccion 3 acepta: (a) una etiqueta elegida del
// desplegado ("Nombre (numero)"), o (b) un numero de empleado tecleado
// a mano como antes. Regresa el numero resuelto, o null si no es ninguno
// de los dos casos validos.
function resolverNumeroEmpleado(valorInput) {
  if (etiquetaAEmpleado[valorInput]) return etiquetaAEmpleado[valorInput];
  if (/^\d+$/.test(valorInput)) return valorInput;
  return null;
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
    loginError.textContent = "Escribe tu correo y contraseña.";
    return;
  }
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    loginError.textContent = "Correo o contraseña incorrectos.";
    return;
  }
  await intentarMostrarPanel();
});

btnLogout.addEventListener("click", async () => {
  await sb.auth.signOut();
  mostrarLogin();
});

// ---------------------------------------------------------------------
// 1) Dar de alta / actualizar empleado
// ---------------------------------------------------------------------
$("#btn-guardar-empleado").addEventListener("click", async () => {
  const msg = $("#msg-empleado");
  msg.className = "mensaje";
  msg.textContent = "";

  const numero = $("#emp-numero").value.trim();
  const nombre = $("#emp-nombre").value.trim();
  const puesto = $("#emp-puesto").value.trim();

  if (!numero || !nombre) {
    msg.className = "mensaje error";
    msg.textContent = "El número de empleado y el nombre son obligatorios.";
    return;
  }

  const { error } = await sb
    .from("empleados")
    .upsert({ numero_empleado: numero, nombre_completo: nombre, puesto: puesto || null, activo: true });

  if (error) {
    msg.className = "mensaje error";
    msg.textContent = "No se pudo guardar: " + error.message;
    return;
  }

  msg.className = "mensaje ok";
  msg.textContent = `Empleado ${numero} guardado correctamente.`;
  $("#emp-numero").value = "";
  $("#emp-nombre").value = "";
  $("#emp-puesto").value = "";
  cargarEmpleadosEnDatalist();
});

// Eliminar empleado: si no tiene historial relacionado (asignaciones,
// visitas, cartas, incentivos) se borra por completo. Si SI tiene
// historial, la base de datos rechaza el borrado por llave foranea
// (codigo 23503) y en vez de tronar lo marcamos inactivo: desaparece de
// las listas pero su historial queda intacto.
$("#btn-eliminar-empleado").addEventListener("click", async () => {
  const msg = $("#msg-eliminar-empleado");
  msg.className = "mensaje";
  msg.textContent = "";

  const numero = resolverNumeroEmpleado($("#elim-empleado").value.trim());
  if (!numero) {
    msg.className = "mensaje error";
    msg.textContent = "No reconozco ese empleado. Elige un nombre de la lista o escribe su numero de empleado.";
    return;
  }

  if (!confirm(`Seguro que quieres eliminar al empleado ${numero}?`)) return;

  const { error: errBorrar } = await sb.from("empleados").delete().eq("numero_empleado", numero);

  if (!errBorrar) {
    msg.className = "mensaje ok";
    msg.textContent = `Empleado ${numero} eliminado por completo.`;
    $("#elim-empleado").value = "";
    cargarEmpleadosEnDatalist();
    return;
  }

  if (errBorrar.code !== "23503") {
    msg.className = "mensaje error";
    msg.textContent = "No se pudo eliminar: " + errBorrar.message;
    return;
  }

  const { error: errDesactivar } = await sb
    .from("empleados")
    .update({ activo: false })
    .eq("numero_empleado", numero);

  if (errDesactivar) {
    msg.className = "mensaje error";
    msg.textContent = "No se pudo eliminar ni desactivar: " + errDesactivar.message;
    return;
  }

  msg.className = "mensaje ok";
  msg.textContent = `El empleado ${numero} ya tiene historial guardado (asignaciones, visitas, etc.), asi que no se puede borrar por completo. Lo marque como inactivo: ya no va a aparecer en las listas.`;
  $("#elim-empleado").value = "";
  cargarEmpleadosEnDatalist();
});

// ---------------------------------------------------------------------
// 2) Carga masiva de empleados desde CSV
// ---------------------------------------------------------------------
let filasCargaMasiva = []; // filas ya validadas, listas para subir

// Excel en espanol-Mexico suele exportar CSV con ";" en vez de "," (porque
// usa la coma como separador decimal). Detectamos cual se uso mas.
function detectarDelimitadorCsv(texto) {
  const primeraLinea = texto.split(/\r?\n/)[0] || "";
  const comas = (primeraLinea.match(/,/g) || []).length;
  const puntoYComa = (primeraLinea.match(/;/g) || []).length;
  return puntoYComa > comas ? ";" : ",";
}

// Parser sencillo que entiende comillas dobles (para nombres con comas).
function parsearLineaCsv(linea, delimitador) {
  const campos = [];
  let actual = "";
  let dentroComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') {
      dentroComillas = !dentroComillas;
    } else if (c === delimitador && !dentroComillas) {
      campos.push(actual.trim());
      actual = "";
    } else {
      actual += c;
    }
  }
  campos.push(actual.trim());
  return campos;
}

function pareceEncabezado(primeraFila) {
  const numero = (primeraFila[0] || "").replace(/\s/g, "");
  return numero !== "" && !/^\d+$/.test(numero);
}

// Muchos reportes exportados de sistemas de Walmart/Mexico (ej. CeDIS,
// nomina) vienen en windows-1252 (acentos como un solo byte) en vez de
// UTF-8. Si lo leyeramos siempre como UTF-8, nombres con "ñ" o acentos
// saldrian corruptos. Truco: intentar decodificar como UTF-8 estricto; si
// truena (byte suelto invalido en UTF-8, tipico de windows-1252), caemos a
// windows-1252 que si puede decodificar cualquier byte.
function decodificarArchivoTexto(arrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(arrayBuffer);
  } catch (e) {
    return new TextDecoder("windows-1252").decode(arrayBuffer);
  }
}

$("#archivo-carga-masiva").addEventListener("change", (evento) => {
  const archivo = evento.target.files[0];
  const msg = $("#msg-carga-masiva");
  msg.className = "mensaje";
  msg.textContent = "";
  $("#tabla-carga-masiva").style.display = "none";
  $("#btn-confirmar-carga").style.display = "none";
  filasCargaMasiva = [];
  if (!archivo) return;

  const lector = new FileReader();
  lector.onload = () => {
    const texto = decodificarArchivoTexto(lector.result);
    const delimitador = detectarDelimitadorCsv(texto);
    const lineas = texto.split(/\r?\n/).filter((l) => l.trim() !== "");

    if (lineas.length === 0) {
      msg.className = "mensaje error";
      msg.textContent = "El archivo esta vacio.";
      return;
    }

    let inicio = 0;
    if (pareceEncabezado(parsearLineaCsv(lineas[0], delimitador))) inicio = 1;

    const validas = [];
    const errores = [];
    for (let i = inicio; i < lineas.length; i++) {
      const cols = parsearLineaCsv(lineas[i], delimitador);
      const numero = (cols[0] || "").trim();
      const nombre = (cols[1] || "").trim();
      const puesto = (cols[2] || "").trim();
      if (!numero || !nombre) {
        errores.push(`Linea ${i + 1}: falta numero de empleado o nombre, se omite.`);
        continue;
      }
      validas.push({ numero_empleado: numero, nombre_completo: nombre, puesto: puesto || null });
    }

    filasCargaMasiva = validas;
    mostrarPreviewCargaMasiva(validas, errores);
  };
  lector.readAsArrayBuffer(archivo);
});

function mostrarPreviewCargaMasiva(validas, errores) {
  const msg = $("#msg-carga-masiva");
  const cuerpo = $("#cuerpo-carga-masiva");
  cuerpo.innerHTML = "";

  const limite = 50;
  validas.slice(0, limite).forEach((fila) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${fila.numero_empleado}</td><td>${fila.nombre_completo}</td><td>${fila.puesto || "-"}</td>`;
    cuerpo.appendChild(tr);
  });
  if (validas.length > limite) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td colspan="3" style="color:var(--gris);">... y ${validas.length - limite} mas</td>`;
    cuerpo.appendChild(tr);
  }

  $("#tabla-carga-masiva").style.display = validas.length ? "table" : "none";

  let texto = `${validas.length} empleado(s) listos para cargar.`;
  if (errores.length) texto += ` ${errores.length} linea(s) con error (se omitiran): ` + errores.slice(0, 5).join(" ");
  msg.className = errores.length ? "mensaje error" : "mensaje ok";
  msg.textContent = texto;

  $("#btn-confirmar-carga").style.display = validas.length ? "inline-block" : "none";
}

$("#btn-confirmar-carga").addEventListener("click", async () => {
  const msg = $("#msg-carga-masiva");
  const boton = $("#btn-confirmar-carga");
  if (!filasCargaMasiva.length) return;

  boton.disabled = true;
  msg.className = "mensaje";
  msg.textContent = "Cargando...";

  const { error } = await sb
    .from("empleados")
    .upsert(filasCargaMasiva, { onConflict: "numero_empleado" });

  boton.disabled = false;

  if (error) {
    msg.className = "mensaje error";
    msg.textContent = "No se pudo cargar: " + error.message;
    return;
  }

  msg.className = "mensaje ok";
  msg.textContent = `${filasCargaMasiva.length} empleado(s) cargados/actualizados correctamente.`;
  filasCargaMasiva = [];
  $("#tabla-carga-masiva").style.display = "none";
  $("#btn-confirmar-carga").style.display = "none";
  $("#archivo-carga-masiva").value = "";
  cargarEmpleadosEnDatalist();
});

// ---------------------------------------------------------------------
// 3) Catalogo de rutas (datalist de respaldo, "buscar en todas")
// ---------------------------------------------------------------------
async function cargarRutasEnDatalist() {
  const { data, error } = await sb
    .from("rutas_catalogo")
    .select("ruta_id, colonia, turno")
    .eq("activa", true)
    .eq("finalizada", false)
    .order("colonia", { ascending: true });

  if (error) {
    console.error("No se pudo cargar el catalogo de rutas:", error.message);
    return;
  }

  const datalist = $("#lista-rutas");
  datalist.innerHTML = "";
  mapaRutas = {};
  etiquetaARutaId = {};

  data.forEach((r) => {
    const etiqueta = `${r.ruta_id} -- ${r.colonia} (Turno ${r.turno})`;
    mapaRutas[r.ruta_id] = { colonia: r.colonia, turno: r.turno };
    etiquetaARutaId[etiqueta] = r.ruta_id;

    const opt = document.createElement("option");
    opt.value = etiqueta;
    datalist.appendChild(opt);
  });
}

// ---------------------------------------------------------------------
// 3) Asignar actividad a un empleado: cambaceo / modulo / operadora
// ---------------------------------------------------------------------

// Rutas que el admin ya marco como "finalizadas" para siempre desde el
// panel de Cobertura (Supervision, etapa17) -- se excluyen de aqui para que
// no se puedan volver a asignar por accidente.
let rutasFinalizadasSet = new Set();

async function cargarRutasFinalizadasSet() {
  const { data, error } = await sb.from("rutas_catalogo").select("ruta_id").eq("finalizada", true);
  if (error) {
    console.error("No se pudo cargar las rutas finalizadas:", error.message);
    return;
  }
  rutasFinalizadasSet = new Set((data || []).map((r) => r.ruta_id));
  actualizarRutasDelDia();
}

// Rellena el <select> de rutas sugeridas con las que indice_rutas.json
// trae agendadas para la fecha elegida (misma fuente que usa el asociado
// en la mini-app publica -- el Plan Semanal de Cambaceo por Anillos),
// quitando las que ya se marcaron como finalizadas en Cobertura.
function actualizarRutasDelDia() {
  const selectRutas = $("#asig-ruta-select");
  const aviso = $("#aviso-rutas-dia");
  const fecha = $("#asig-fecha").value;

  selectRutas.innerHTML = "";
  aviso.className = "mensaje";
  aviso.textContent = "";

  if (!fecha) {
    selectRutas.innerHTML = `<option value="">Elige primero una fecha...</option>`;
    return;
  }

  const fechaTxt = isoADiaMesAnio(fecha);
  const rutasDelDia = INDICE_RUTAS
    .filter((r) => r.fecha_programada === fechaTxt)
    .filter((r) => !rutasFinalizadasSet.has(r.ruta_id));

  if (rutasDelDia.length === 0) {
    selectRutas.innerHTML = `<option value="">Sin rutas agendadas para esta fecha</option>`;
    aviso.className = "mensaje error";
    aviso.textContent = "No hay rutas disponibles para esa fecha en el Plan Semanal (o ya estan todas finalizadas). Usa 'buscar en todo el catalogo' si necesitas asignar una ruta fuera de calendario.";
    return;
  }

  selectRutas.innerHTML = rutasDelDia
    .map((r) => `<option value="${r.ruta_id}">${r.colonia} -- Ruta ${r.turno}</option>`)
    .join("");
  aviso.className = "mensaje ok";
  aviso.textContent = `${rutasDelDia.length} ruta(s) agendada(s) para esta fecha.`;
}

$("#asig-fecha").addEventListener("change", actualizarRutasDelDia);

$("#chk-todas-rutas").addEventListener("change", (ev) => {
  $("#bloque-busqueda-todas").style.display = ev.target.checked ? "block" : "none";
});

$("#chk-empresa-otro").addEventListener("change", (ev) => {
  $("#asig-empresa").style.display = ev.target.checked ? "none" : "block";
  $("#asig-empresa-otro").style.display = ev.target.checked ? "block" : "none";
});

$("#asig-tipo").addEventListener("change", (ev) => {
  const tipo = ev.target.value;
  $("#bloque-cambaceo").style.display = tipo === "cambaceo" ? "block" : "none";
  $("#bloque-modulo").style.display = tipo === "modulo" ? "block" : "none";
  $("#bloque-operadora").style.display = tipo === "operadora" ? "block" : "none";
});

// Arma { ruta_id, lugar_nombre } segun el tipo elegido, o null si falta
// algo obligatorio (el llamador decide el mensaje de error).
function leerDestinoSegunTipo(tipo) {
  if (tipo === "cambaceo") {
    if ($("#chk-todas-rutas").checked) {
      const rutaId = etiquetaARutaId[$("#asig-ruta").value.trim()];
      return rutaId ? { ruta_id: rutaId, lugar_nombre: null } : null;
    }
    const rutaId = $("#asig-ruta-select").value;
    return rutaId ? { ruta_id: rutaId, lugar_nombre: null } : null;
  }

  if (tipo === "modulo") {
    const esOtro = $("#chk-empresa-otro").checked;
    const lugar = (esOtro ? $("#asig-empresa-otro").value : $("#asig-empresa").value).trim();
    return lugar ? { ruta_id: null, lugar_nombre: lugar } : null;
  }

  // operadora
  const tienda = $("#asig-operadora").value;
  return tienda ? { ruta_id: null, lugar_nombre: tienda } : null;
}

function limpiarFormularioAsignacion() {
  $("#asig-numero").value = "";
  $("#asig-ruta").value = "";
  $("#asig-empresa").value = "";
  $("#asig-empresa-otro").value = "";
  $("#asig-operadora").value = "";
}

$("#btn-guardar-asignacion").addEventListener("click", async () => {
  const msg = $("#msg-asignacion");
  msg.className = "mensaje";
  msg.textContent = "";

  const fecha = $("#asig-fecha").value;
  const numero = resolverNumeroEmpleado($("#asig-numero").value.trim());
  const tipo = $("#asig-tipo").value;

  if (!fecha || !numero) {
    msg.className = "mensaje error";
    msg.textContent = !fecha
      ? "Completa la fecha."
      : "No reconozco ese empleado. Elige un nombre de la lista o escribe su numero de empleado.";
    return;
  }

  const destino = leerDestinoSegunTipo(tipo);
  if (!destino) {
    msg.className = "mensaje error";
    const pistas = {
      cambaceo: "Elige una ruta de la lista.",
      modulo: "Busca la empresa en el catalogo o escribe el nombre si no esta.",
      operadora: "Elige una tienda.",
    };
    msg.textContent = pistas[tipo];
    return;
  }

  const { data: sesion } = await sb.auth.getUser();

  const { error } = await sb.from("asignaciones_diarias").insert({
    fecha,
    numero_empleado: numero,
    tipo_asignacion: tipo,
    ruta_id: destino.ruta_id,
    lugar_nombre: destino.lugar_nombre,
    creado_por: sesion.user ? sesion.user.id : null,
  });

  if (error) {
    msg.className = "mensaje error";
    if (error.message.includes("foreign key") && error.message.includes("numero_empleado")) {
      msg.textContent = `El empleado ${numero} no existe todavia. Date de alta arriba en la seccion 1 primero.`;
    } else if (error.message.includes("duplicate key")) {
      msg.textContent = "Esa combinacion de fecha + empleado + asignacion ya estaba guardada.";
    } else {
      msg.textContent = "No se pudo guardar: " + error.message;
    }
    return;
  }

  msg.className = "mensaje ok";
  const etiquetaTipo = { cambaceo: "Ruta", modulo: "Modulo", operadora: "Operadora" }[tipo];
  msg.textContent = `${etiquetaTipo} asignada a ${numero} para el ${fecha}.`;
  limpiarFormularioAsignacion();
});

// ---------------------------------------------------------------------
// 4) Consultar asignaciones de una fecha (sirve tambien como historial,
//    consultando fechas pasadas)
// ---------------------------------------------------------------------
$("#btn-consultar").addEventListener("click", async () => {
  const fecha = $("#consulta-fecha").value;
  const vacio = $("#vacio-asignaciones");
  const tabla = $("#tabla-asignaciones");
  const cuerpo = $("#cuerpo-asignaciones");
  const cajaSinAsignar = $("#caja-sin-asignar");

  if (!fecha) {
    vacio.style.display = "block";
    vacio.textContent = "Elige una fecha primero.";
    tabla.style.display = "none";
    cajaSinAsignar.style.display = "none";
    return;
  }

  const { data, error } = await sb
    .from("asignaciones_diarias")
    .select("id, numero_empleado, tipo_asignacion, ruta_id, lugar_nombre, empleados(nombre_completo), rutas_catalogo(colonia, turno)")
    .eq("fecha", fecha)
    .eq("eliminada", false)
    .order("numero_empleado", { ascending: true });

  if (error) {
    vacio.style.display = "block";
    vacio.textContent = "Error al consultar: " + error.message;
    tabla.style.display = "none";
    cajaSinAsignar.style.display = "none";
    return;
  }

  if (!data || data.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "No hay asignaciones guardadas para esa fecha.";
    tabla.style.display = "none";
  } else {
    vacio.style.display = "none";
    tabla.style.display = "table";
    cuerpo.innerHTML = "";

    const ETIQUETA_TIPO = { cambaceo: "Cambaceo", modulo: "Módulo", operadora: "Operadora" };

    data.forEach((fila) => {
      const tr = document.createElement("tr");
      const nombre = fila.empleados ? fila.empleados.nombre_completo : "(empleado no encontrado)";
      const tipo = ETIQUETA_TIPO[fila.tipo_asignacion] || fila.tipo_asignacion;
      const detalle = fila.rutas_catalogo
        ? `${fila.rutas_catalogo.colonia} (Turno ${fila.rutas_catalogo.turno})`
        : fila.lugar_nombre || "-";
      tr.innerHTML = `
        <td>${fila.numero_empleado}</td>
        <td>${nombre}</td>
        <td>${tipo}</td>
        <td>${detalle}</td>
        <td><button class="eliminar" data-id="${fila.id}">Eliminar</button></td>
      `;
      cuerpo.appendChild(tr);
    });

    cuerpo.querySelectorAll(".eliminar").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Seguro que quieres eliminar esta asignacion?")) return;
        const { error: errDel } = await sb
          .from("asignaciones_diarias")
          .update({ eliminada: true })
          .eq("id", btn.dataset.id);
        if (errDel) {
          alert("No se pudo eliminar: " + errDel.message);
          return;
        }
        $("#btn-consultar").click();
      });
    });
  }

  await mostrarAsociadosSinAsignar(fecha, data || []);
});

// Compara el catalogo completo de empleados activos contra quien ya tiene
// algo asignado ese dia -- lo que sobra son los que se te paso asignar.
async function mostrarAsociadosSinAsignar(fecha, asignacionesDelDia) {
  const caja = $("#caja-sin-asignar");
  const { data: empleadosActivos, error } = await sb
    .from("empleados")
    .select("numero_empleado, nombre_completo")
    .eq("activo", true)
    .order("nombre_completo", { ascending: true });

  if (error) {
    caja.style.display = "none";
    return;
  }

  const yaAsignados = new Set(asignacionesDelDia.map((a) => a.numero_empleado));
  const sinAsignar = (empleadosActivos || []).filter((e) => !yaAsignados.has(e.numero_empleado));

  if (sinAsignar.length === 0) {
    caja.style.display = "none";
    return;
  }

  caja.style.display = "block";
  $("#conteo-sin-asignar").textContent = sinAsignar.length;
  $("#lista-sin-asignar").innerHTML = sinAsignar
    .map((e) => `${e.nombre_completo} (${e.numero_empleado})`)
    .join(" &nbsp;|&nbsp; ");
}

verificarSesion();

// ---------------------------------------------------------------------
// Catalogo de articulos y marcas para Precios de Competencia (seccion 5).
// Mismo patron de upsert/soft-delete que empleados, pero aqui "eliminar"
// solo apaga la sugerencia (activo = false); nunca borra capturas ya
// guardadas porque esta tabla no se relaciona con capturas_competencia.
// ---------------------------------------------------------------------
async function cargarCatalogoCompetencia() {
  const { data, error } = await sb
    .from("catalogo_articulos_marcas")
    .select("id, articulo, marca")
    .eq("activo", true)
    .order("articulo", { ascending: true })
    .order("marca", { ascending: true });

  if (error || !data) return;

  const articulos = [...new Set(data.map((f) => f.articulo))].sort();
  $("#lista-articulos-catalogo").innerHTML = articulos.map((a) => `<option value="${a}"></option>`).join("");

  const cuerpo = $("#cuerpo-catalogo");
  cuerpo.innerHTML = data
    .map(
      (fila) => `
      <tr>
        <td>${fila.articulo}</td>
        <td>${fila.marca}</td>
        <td><button class="eliminar" data-id="${fila.id}">Quitar</button></td>
      </tr>`
    )
    .join("");

  cuerpo.querySelectorAll("button.eliminar").forEach((btn) => {
    btn.addEventListener("click", () => eliminarDelCatalogoCompetencia(btn.dataset.id));
  });
}

$("#btn-guardar-catalogo").addEventListener("click", async () => {
  const msg = $("#msg-catalogo");
  msg.className = "mensaje";
  msg.textContent = "";

  const articulo = $("#cat-articulo").value.trim();
  const marca = $("#cat-marca").value.trim();

  if (!articulo || !marca) {
    msg.className = "mensaje error";
    msg.textContent = "Captura articulo y marca.";
    return;
  }

  const { error } = await sb
    .from("catalogo_articulos_marcas")
    .upsert({ articulo, marca, activo: true }, { onConflict: "articulo,marca" });

  if (error) {
    msg.className = "mensaje error";
    msg.textContent = "No se pudo guardar: " + error.message;
    return;
  }

  msg.className = "mensaje ok";
  msg.textContent = `${articulo} / ${marca} agregado.`;
  $("#cat-marca").value = "";
  cargarCatalogoCompetencia();
});

async function eliminarDelCatalogoCompetencia(id) {
  if (!confirm("Quitar esta marca de las sugerencias?")) return;
  const { error } = await sb.from("catalogo_articulos_marcas").update({ activo: false }).eq("id", id);
  if (!error) cargarCatalogoCompetencia();
}
