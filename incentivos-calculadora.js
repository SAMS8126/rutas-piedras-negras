// GEORECON 2.0 - Calculadora de incentivos (piloto), panel de admin.
//
// Dos botones:
//  - Simulador: sandbox con campos editables, no toca la base de datos. Es
//    para demostrarle a Adriana que la formula calcula bien antes de que
//    autorice el piloto real.
//  - Calculadora: prellena Club/Plus/Objetivo personal con los datos REALES
//    del asociado (misma funcion calcular_resumen_semana que usa la
//    calculadora automatica del panel del asociado, etapa12) y el checkbox
//    de meta grupal con lo que ya se capturo en la tarjeta de arriba de esta
//    misma pagina. El admin puede ajustar antes de guardar. Al guardar queda
//    en incentivos_capturados (etapa15), listo para exportar a XLS.
//
// Depende de globals definidos en incentivos.js (sb, $) -- mismo patron de
// scripts clasicos compartiendo scope que ya usan incentivo.js/visita.js en
// asociado.html.

// ---------------------------------------------------------------------
// Formula del incentivo -- debe quedar IDENTICA a calcular_resumen_semana
// (supabase/etapa12_incentivos_semanales.sql). Si algun dia cambian las
// tarifas o las reglas, hay que actualizar los 2 lugares.
// ---------------------------------------------------------------------
function calcularIncentivo({ club, plus, objetivo, grupalAutorizado }) {
  const totalMembresias = club + plus;
  const personalCumplido = objetivo > 0 && totalMembresias >= objetivo;
  const grupalCumplido = grupalAutorizado && personalCumplido;
  const tarifaClub = grupalCumplido ? 50 : personalCumplido ? 45 : 30;
  const tarifaPlus = grupalCumplido ? 100 : personalCumplido ? 90 : 60;
  const incentivoTotal = club * tarifaClub + plus * tarifaPlus;
  return { totalMembresias, personalCumplido, grupalCumplido, tarifaClub, tarifaPlus, incentivoTotal };
}

function formatoMonedaCalc(valor) {
  return "$" + Number(valor || 0).toLocaleString("es-MX", { maximumFractionDigits: 0 });
}

// Sabado de la semana a la que pertenece una fecha cualquiera -- misma
// logica que public.semana_inicio_de() en SQL (dow: domingo=0...sabado=6).
function semanaInicioDe(fechaISO) {
  const d = new Date(fechaISO + "T00:00:00");
  const offset = (d.getDay() + 1) % 7;
  d.setDate(d.getDate() - offset);
  return d.toISOString().slice(0, 10);
}

function rangoSemanaTextoCalc(semanaInicioStr) {
  const inicio = new Date(semanaInicioStr + "T00:00:00");
  const fin = new Date(inicio);
  fin.setDate(fin.getDate() + 6);
  const fmt = (d) => d.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
  return `${fmt(inicio)} al ${fmt(fin)}`;
}

function hoyISOCalc() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function renderResultado(el, r) {
  el.innerHTML = `
    <div>Total membresias: <b>${r.totalMembresias}</b></div>
    <div>Objetivo personal: ${r.personalCumplido ? "cumplido \u2705" : "no cumplido"}</div>
    <div>Bono grupal: ${r.grupalCumplido ? "aplica \u2705" : "no aplica"}</div>
    <div>Tarifa: $${r.tarifaClub} Club / $${r.tarifaPlus} Plus</div>
    <b class="total">Incentivo total: ${formatoMonedaCalc(r.incentivoTotal)}</b>
  `;
}

// ---------------------------------------------------------------------
// Datalist de empleados para la calculadora (mismo patron que admin.js).
// ---------------------------------------------------------------------
let etiquetaAEmpleadoCalc = {};

async function cargarEmpleadosEnDatalistCalc() {
  const { data, error } = await sb
    .from("empleados")
    .select("numero_empleado, nombre_completo")
    .eq("activo", true)
    .order("nombre_completo", { ascending: true });

  if (error) {
    console.error("No se pudo cargar el catalogo de empleados:", error.message);
    return;
  }

  const datalist = $("#lista-empleados-calc");
  datalist.innerHTML = "";
  etiquetaAEmpleadoCalc = {};

  data.forEach((e) => {
    const etiqueta = `${e.nombre_completo} (${e.numero_empleado})`;
    etiquetaAEmpleadoCalc[etiqueta] = e.numero_empleado;
    const opt = document.createElement("option");
    opt.value = etiqueta;
    datalist.appendChild(opt);
  });
}

function resolverNumeroEmpleadoCalc(valorInput) {
  if (etiquetaAEmpleadoCalc[valorInput]) return etiquetaAEmpleadoCalc[valorInput];
  if (/^\d+$/.test(valorInput)) return valorInput;
  return null;
}

// ---------------------------------------------------------------------
// Simulador -- sandbox, no guarda nada.
// ---------------------------------------------------------------------
function leerSimulador() {
  return calcularIncentivo({
    club: parseInt($("#sim-club").value, 10) || 0,
    plus: parseInt($("#sim-plus").value, 10) || 0,
    objetivo: parseInt($("#sim-objetivo").value, 10) || 0,
    grupalAutorizado: $("#sim-grupal").checked,
  });
}

function recalcularSimulador() {
  renderResultado($("#sim-resultado"), leerSimulador());
}

["#sim-club", "#sim-plus", "#sim-objetivo"].forEach((sel) => {
  $(sel).addEventListener("input", recalcularSimulador);
});
$("#sim-grupal").addEventListener("change", recalcularSimulador);

$("#btn-abrir-simulador").addEventListener("click", () => {
  $("#sim-club").value = 0;
  $("#sim-plus").value = 0;
  $("#sim-objetivo").value = 0;
  $("#sim-grupal").checked = false;
  recalcularSimulador();
  $("#modal-simulador").style.display = "flex";
});
$("#btn-cerrar-simulador").addEventListener("click", () => {
  $("#modal-simulador").style.display = "none";
});

// ---------------------------------------------------------------------
// Calculadora real -- prellena con datos reales, se puede ajustar y guardar.
// ---------------------------------------------------------------------
let semanaCalculadoraActual = null;

function leerCalculadora() {
  return calcularIncentivo({
    club: parseInt($("#calc-club").value, 10) || 0,
    plus: parseInt($("#calc-plus").value, 10) || 0,
    objetivo: parseInt($("#calc-objetivo").value, 10) || 0,
    grupalAutorizado: $("#calc-grupal").checked,
  });
}

function recalcularCalculadora() {
  renderResultado($("#calc-resultado"), leerCalculadora());
}

["#calc-club", "#calc-plus", "#calc-objetivo"].forEach((sel) => {
  $(sel).addEventListener("input", recalcularCalculadora);
});
$("#calc-grupal").addEventListener("change", recalcularCalculadora);

$("#btn-abrir-calculadora").addEventListener("click", () => {
  $("#calc-empleado").value = "";
  $("#calc-fecha").value = hoyISOCalc();
  $("#calc-club").value = 0;
  $("#calc-plus").value = 0;
  $("#calc-objetivo").value = 0;
  $("#calc-grupal").checked = false;
  $("#calc-mensaje").textContent = "";
  semanaCalculadoraActual = null;
  recalcularCalculadora();
  $("#modal-calculadora").style.display = "flex";
});
$("#btn-cerrar-calculadora").addEventListener("click", () => {
  $("#modal-calculadora").style.display = "none";
});

$("#btn-cargar-reales").addEventListener("click", async () => {
  const msg = $("#calc-mensaje");
  msg.className = "";
  msg.textContent = "";

  const numero = resolverNumeroEmpleadoCalc($("#calc-empleado").value.trim());
  const fecha = $("#calc-fecha").value;
  if (!numero || !fecha) {
    msg.className = "error";
    msg.textContent = "Elige un asociado de la lista y una fecha.";
    return;
  }

  semanaCalculadoraActual = semanaInicioDe(fecha);

  const { data, error } = await sb.rpc("calcular_resumen_semana", {
    p_numero_empleado: numero,
    p_semana_inicio: semanaCalculadoraActual,
  });

  if (error || !data || !data[0]) {
    msg.className = "error";
    msg.textContent = "No se pudieron cargar los datos reales: " + (error ? error.message : "sin respuesta");
    return;
  }

  const r = data[0];
  $("#calc-club").value = r.total_club || 0;
  $("#calc-plus").value = r.total_plus || 0;
  $("#calc-objetivo").value = r.objetivo_personal || 0;
  $("#calc-grupal").checked = !!r.grupal_autorizado;
  recalcularCalculadora();

  msg.className = "ok";
  msg.textContent = `Datos reales de ${rangoSemanaTextoCalc(semanaCalculadoraActual)} cargados. Puedes ajustarlos antes de guardar.`;
});

$("#btn-guardar-captura").addEventListener("click", async () => {
  const msg = $("#calc-mensaje");
  msg.className = "";

  const numero = resolverNumeroEmpleadoCalc($("#calc-empleado").value.trim());
  const fecha = $("#calc-fecha").value;
  if (!numero || !fecha) {
    msg.className = "error";
    msg.textContent = "Elige un asociado de la lista y una fecha.";
    return;
  }

  const semana = semanaCalculadoraActual || semanaInicioDe(fecha);
  const r = leerCalculadora();
  const { data: sesion } = await sb.auth.getUser();

  const { error } = await sb.from("incentivos_capturados").upsert(
    {
      numero_empleado: numero,
      semana_inicio: semana,
      total_club: parseInt($("#calc-club").value, 10) || 0,
      total_plus: parseInt($("#calc-plus").value, 10) || 0,
      objetivo_personal: parseInt($("#calc-objetivo").value, 10) || 0,
      personal_cumplido: r.personalCumplido,
      grupal_autorizado: $("#calc-grupal").checked,
      grupal_cumplido: r.grupalCumplido,
      tarifa_club: r.tarifaClub,
      tarifa_plus: r.tarifaPlus,
      incentivo_total: r.incentivoTotal,
      capturado_por: sesion.user ? sesion.user.id : null,
      actualizado_en: new Date().toISOString(),
    },
    { onConflict: "numero_empleado,semana_inicio" }
  );

  if (error) {
    msg.className = "error";
    msg.textContent = error.message.includes("foreign key")
      ? `El empleado ${numero} no existe todavia. Dalo de alta primero en el panel de Asignaciones.`
      : "No se pudo guardar: " + error.message;
    return;
  }

  msg.className = "ok";
  msg.textContent = `Captura guardada para ${numero}, semana del ${rangoSemanaTextoCalc(semana)}.`;
  await cargarSemanasConCapturas(semana);
});

// ---------------------------------------------------------------------
// Lista de capturas guardadas + exportar a XLS (para imprimir y firmar).
// ---------------------------------------------------------------------
async function cargarSemanasConCapturas(semanaAPreseleccionar) {
  const select = $("#select-semana-export");
  const { data, error } = await sb.rpc("semanas_con_capturas");

  if (error) {
    $("#vacio-capturas").textContent = "No se pudieron cargar las capturas: " + error.message;
    return;
  }

  select.innerHTML = "";
  if (!data || data.length === 0) {
    $("#vacio-capturas").textContent = "Todavia no hay capturas guardadas.";
    $("#tabla-capturas").style.display = "none";
    return;
  }

  data.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.semana_inicio;
    opt.textContent = `${rangoSemanaTextoCalc(s.semana_inicio)} (${s.total_capturas})`;
    select.appendChild(opt);
  });

  select.value = semanaAPreseleccionar && data.some((s) => s.semana_inicio === semanaAPreseleccionar)
    ? semanaAPreseleccionar
    : data[0].semana_inicio;

  await cargarTablaCapturas(select.value);
}

async function obtenerCapturasDeLaSemana(semana) {
  const { data, error } = await sb
    .from("incentivos_capturados")
    .select("id, numero_empleado, total_club, total_plus, objetivo_personal, personal_cumplido, grupal_cumplido, tarifa_club, tarifa_plus, incentivo_total, empleados(nombre_completo)")
    .eq("semana_inicio", semana)
    .order("incentivo_total", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return data || [];
}

async function cargarTablaCapturas(semana) {
  const vacio = $("#vacio-capturas");
  const tabla = $("#tabla-capturas");
  const cuerpo = $("#cuerpo-tabla-capturas");

  let capturas;
  try {
    capturas = await obtenerCapturasDeLaSemana(semana);
  } catch (e) {
    vacio.style.display = "block";
    vacio.textContent = "No se pudieron cargar: " + e.message;
    tabla.style.display = "none";
    return;
  }

  if (capturas.length === 0) {
    vacio.style.display = "block";
    vacio.textContent = "Esta semana no tiene capturas.";
    tabla.style.display = "none";
    return;
  }

  vacio.style.display = "none";
  tabla.style.display = "table";
  cuerpo.innerHTML = "";

  capturas.forEach((c) => {
    const tr = document.createElement("tr");
    const nombre = c.empleados ? c.empleados.nombre_completo : c.numero_empleado;
    tr.innerHTML = `
      <td>${nombre}</td>
      <td class="num">${c.total_club}</td>
      <td class="num">${c.total_plus}</td>
      <td class="num">${c.objetivo_personal != null ? c.objetivo_personal : "-"}</td>
      <td class="num">${formatoMonedaCalc(c.incentivo_total)}</td>
      <td><button type="button" class="btn-borrar">Borrar</button></td>
    `;
    tr.querySelector(".btn-borrar").addEventListener("click", () => borrarCaptura(c.id, semana));
    cuerpo.appendChild(tr);
  });
}

async function borrarCaptura(id, semana) {
  if (!confirm("¿Borrar esta captura? No se puede deshacer.")) return;
  const { error } = await sb.from("incentivos_capturados").delete().eq("id", id);
  if (error) {
    alert("No se pudo borrar: " + error.message);
    return;
  }
  await cargarSemanasConCapturas(semana);
}

$("#select-semana-export").addEventListener("change", (e) => {
  cargarTablaCapturas(e.target.value);
});

$("#btn-exportar-xls").addEventListener("click", async () => {
  const semana = $("#select-semana-export").value;
  if (!semana) {
    alert("Elige una semana con capturas.");
    return;
  }

  let capturas;
  try {
    capturas = await obtenerCapturasDeLaSemana(semana);
  } catch (e) {
    alert("No se pudo exportar: " + e.message);
    return;
  }

  if (capturas.length === 0) {
    alert("Esta semana no tiene capturas para exportar.");
    return;
  }

  const encabezado = [
    "No. empleado", "Asociado", "Club", "Plus", "Objetivo personal",
    "Objetivo cumplido", "Bono grupal", "Tarifa Club", "Tarifa Plus", "Incentivo total", "Firma",
  ];

  const filas = capturas.map((c) => [
    c.numero_empleado,
    c.empleados ? c.empleados.nombre_completo : c.numero_empleado,
    c.total_club,
    c.total_plus,
    c.objetivo_personal != null ? c.objetivo_personal : "",
    c.personal_cumplido ? "Si" : "No",
    c.grupal_cumplido ? "Si" : "No",
    c.tarifa_club,
    c.tarifa_plus,
    c.incentivo_total,
    "",
  ]);

  const hoja = [
    [`GEORECON - Incentivos semanales -- semana del ${rangoSemanaTextoCalc(semana)}`],
    [],
    encabezado,
    ...filas,
  ];

  const ws = XLSX.utils.aoa_to_sheet(hoja);
  ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: encabezado.length - 1 } }];
  ws["!cols"] = [
    { wch: 12 }, { wch: 26 }, { wch: 8 }, { wch: 8 }, { wch: 14 },
    { wch: 14 }, { wch: 12 }, { wch: 11 }, { wch: 11 }, { wch: 14 }, { wch: 22 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Incentivos");
  XLSX.writeFile(wb, `incentivos_${semana}.xlsx`);
});

// ---------------------------------------------------------------------
// Inicio -- llamado desde incentivos.js justo despues del login exitoso.
// ---------------------------------------------------------------------
function iniciarCalculadoraIncentivos() {
  cargarEmpleadosEnDatalistCalc();
  cargarSemanasConCapturas();
}
