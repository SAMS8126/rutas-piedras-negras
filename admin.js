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
    .upsert({ numero_empleado: numero, nombre_completo: nombre, puesto: puesto || null });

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
});

// ---------------------------------------------------------------------
// 3) Catalogo de rutas (datalist para el formulario de asignacion)
// ---------------------------------------------------------------------
async function cargarRutasEnDatalist() {
  const { data, error } = await sb
    .from("rutas_catalogo")
    .select("ruta_id, colonia, turno")
    .eq("activa", true)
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
// 3) Asignar ruta a un empleado en una fecha
// ---------------------------------------------------------------------
$("#btn-guardar-asignacion").addEventListener("click", async () => {
  const msg = $("#msg-asignacion");
  msg.className = "mensaje";
  msg.textContent = "";

  const fecha = $("#asig-fecha").value;
  const numero = $("#asig-numero").value.trim();
  const etiquetaRuta = $("#asig-ruta").value.trim();
  const rutaId = etiquetaARutaId[etiquetaRuta];

  if (!fecha || !numero || !rutaId) {
    msg.className = "mensaje error";
    msg.textContent = "Completa fecha, número de empleado, y elige una ruta de la lista (con el mouse o flechas, no solo texto libre).";
    return;
  }

  const { data: sesion } = await sb.auth.getUser();

  const { error } = await sb.from("asignaciones_diarias").insert({
    fecha,
    numero_empleado: numero,
    ruta_id: rutaId,
    creado_por: sesion.user ? sesion.user.id : null,
  });

  if (error) {
    msg.className = "mensaje error";
    if (error.message.includes("foreign key") && error.message.includes("numero_empleado")) {
      msg.textContent = `El empleado ${numero} no existe todavia. Date de alta arriba en la seccion 1 primero.`;
    } else if (error.message.includes("duplicate key")) {
      msg.textContent = "Esa combinacion de fecha + empleado + ruta ya estaba asignada.";
    } else {
      msg.textContent = "No se pudo guardar: " + error.message;
    }
    return;
  }

  msg.className = "mensaje ok";
  msg.textContent = `Ruta asignada a ${numero} para el ${fecha}.`;
  $("#asig-numero").value = "";
  $("#asig-ruta").value = "";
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

  if (!fecha) {
    vacio.style.display = "block";
    vacio.textContent = "Elige una fecha primero.";
    tabla.style.display = "none";
    return;
  }

  const { data, error } = await sb
    .from("asignaciones_diarias")
    .select("id, numero_empleado, ruta_id, empleados(nombre_completo), rutas_catalogo(colonia, turno)")
    .eq("fecha", fecha)
    .eq("eliminada", false)
    .order("numero_empleado", { ascending: true });

  if (error) {
    vacio.style.display = "block";
    vacio.textContent = "Error al consultar: " + error.message;
    tabla.style.display = "none";
    return;
  }

  if (!data || data.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "No hay asignaciones guardadas para esa fecha.";
    tabla.style.display = "none";
    return;
  }

  vacio.style.display = "none";
  tabla.style.display = "table";
  cuerpo.innerHTML = "";

  data.forEach((fila) => {
    const tr = document.createElement("tr");
    const nombre = fila.empleados ? fila.empleados.nombre_completo : "(empleado no encontrado)";
    const colonia = fila.rutas_catalogo ? fila.rutas_catalogo.colonia : "-";
    const turno = fila.rutas_catalogo ? fila.rutas_catalogo.turno : "-";
    tr.innerHTML = `
      <td>${fila.numero_empleado}</td>
      <td>${nombre}</td>
      <td>${fila.ruta_id}</td>
      <td>${colonia}</td>
      <td>${turno}</td>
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
});

verificarSesion();
