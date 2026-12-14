// GEORECON 2.0 - Incentivos semanales del asociado (Club/Plus, objetivo
// personal, meta grupal). Semana de trabajo: SABADO a VIERNES.
//
// Depende de globals definidos en asociado.js (sb, $, ocultarTodasLasPantallas,
// pantallaObjetivo, pantallaBloqueado, numeroEmpleadoActual, fechaHoyISO,
// continuarBusquedaRutas) -- mismo patron de scripts clasicos compartiendo
// scope que ya usan visita.js y finalizar.js.

const MESES_ES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

function formatoMoneda(valor) {
  return "$" + Number(valor || 0).toLocaleString("es-MX", { maximumFractionDigits: 0 });
}

function rangoDeSemanaTexto(semanaInicioStr) {
  const inicio = new Date(semanaInicioStr + "T00:00:00");
  const fin = new Date(inicio);
  fin.setDate(fin.getDate() + 6);
  const mesInicio = MESES_ES[inicio.getMonth()];
  const mesFin = MESES_ES[fin.getMonth()];
  if (mesInicio === mesFin) {
    return `la semana del ${inicio.getDate()} al ${fin.getDate()} de ${mesInicio}`;
  }
  return `la semana del ${inicio.getDate()} de ${mesInicio} al ${fin.getDate()} de ${mesFin}`;
}

function etiquetaTarifaActual(r) {
  if (r.grupal_cumplido) return "Tarifa grupal ($50 Club / $100 Plus) -- cumpliste tu objetivo y el grupo alcanzo su meta.";
  if (r.personal_cumplido) return "Tarifa por objetivo personal cumplido ($45 Club / $90 Plus).";
  return "Tarifa base ($30 Club / $60 Plus).";
}

// ---------------------------------------------------------------------
// Paso 0 (antes de buscar la ruta): resolver el objetivo personal de la
// semana en curso. Devuelve true si el flujo normal puede continuar, o
// false si ya mostro una pantalla (captura / bloqueo) y hay que detenerse.
// ---------------------------------------------------------------------
async function verificarObjetivoYContinuar(numero) {
  const { data, error } = await sb.rpc("estado_objetivo_actual", { p_numero_empleado: numero });

  if (error) {
    alert("No se pudo verificar tu objetivo semanal. Revisa tu conexion e intenta de nuevo.");
    return false;
  }

  const estado = data && data[0] ? data[0] : null;
  if (!estado) return true; // por seguridad, si no hay respuesta no bloqueamos

  if (estado.estatus === "RECHAZADO" && !estado.vista_asociado) {
    alert(
      "Tu objetivo personal de esta semana fue RECHAZADO.\n\n" +
      "Motivo: " + (estado.motivo_rechazo || "No se indico un motivo.") +
      (estado.ventana_abierta
        ? "\n\nTodavia puedes proponer uno nuevo ahora mismo."
        : "\n\nAcercate con tu subgerente para capturarlo manualmente.")
    );
    await sb.rpc("marcar_objetivo_visto", { p_numero_empleado: numero });
  }

  if (estado.bloqueado) {
    ocultarTodasLasPantallas();
    pantallaBloqueado.style.display = "flex";
    return false;
  }

  if (estado.ventana_abierta && estado.estatus !== "APROBADO") {
    mostrarPantallaObjetivo();
    return false;
  }

  return true;
}

function mostrarPantallaObjetivo() {
  ocultarTodasLasPantallas();
  pantallaObjetivo.style.display = "flex";
  $("#objetivo-input").value = "";
  $("#objetivo-error").textContent = "";
}

$("#btn-guardar-objetivo").addEventListener("click", async () => {
  const valor = parseInt($("#objetivo-input").value, 10);
  const errorBox = $("#objetivo-error");
  errorBox.textContent = "";

  if (!valor || valor < 1) {
    errorBox.textContent = "Escribe un numero valido, mayor a cero.";
    return;
  }

  const btn = $("#btn-guardar-objetivo");
  btn.disabled = true;

  const { error } = await sb.rpc("proponer_objetivo_semanal", {
    p_numero_empleado: numeroEmpleadoActual,
    p_objetivo: valor,
  });

  btn.disabled = false;

  if (error) {
    errorBox.textContent = "No se pudo guardar tu objetivo: " + error.message;
    return;
  }

  alert(`Listo, tu objetivo de ${valor} membresias quedo enviado. Tu administrador lo revisa cada sabado.`);
  await continuarBusquedaRutas(numeroEmpleadoActual);
});

// ---------------------------------------------------------------------
// Total acumulado de la semana en curso -- se muestra siempre en el panel
// de la ruta, y se refresca cada vez que se guarda una visita (visita.js).
// ---------------------------------------------------------------------
async function actualizarIncentivoAcumulado() {
  const caja = $("#resumen-incentivo");
  if (!numeroEmpleadoActual) return;

  const { data, error } = await sb.rpc("incentivo_semana_actual", { p_numero_empleado: numeroEmpleadoActual });
  if (error || !data || !data[0]) {
    caja.textContent = "";
    return;
  }

  const r = data[0];
  const total = (r.total_club || 0) + (r.total_plus || 0);
  caja.textContent = `Llevas ${formatoMoneda(r.incentivo_total)} de incentivo esta semana -- ${total} membresias (${r.total_club || 0} Club, ${r.total_plus || 0} Plus)`;
}

// ---------------------------------------------------------------------
// Banner motivacional: semana pasada + mejor semana historica. Se muestra
// una sola vez al dia por asociado (localStorage), no es un alert() que
// estorbe cada vez que abre su ruta.
// ---------------------------------------------------------------------
async function mostrarBannerMotivacional() {
  if (!numeroEmpleadoActual) return;

  const llaveVisto = `georecon_banner_incentivo_${numeroEmpleadoActual}_${fechaHoyISO()}`;
  if (localStorage.getItem(llaveVisto)) return;

  const [semanaPasada, mejorSemana] = await Promise.all([
    sb.rpc("incentivo_semana_anterior", { p_numero_empleado: numeroEmpleadoActual }),
    sb.rpc("incentivo_mejor_semana", { p_numero_empleado: numeroEmpleadoActual }),
  ]);

  const anterior = semanaPasada.data && semanaPasada.data[0];
  const mejor = mejorSemana.data && mejorSemana.data[0];

  let mensaje = "";
  if (anterior && anterior.incentivo_total > 0) {
    mensaje = `La semana pasada lograste ${formatoMoneda(anterior.incentivo_total)} de incentivo. Tu puedes ir por mas!`;
  }

  const mejorEsDistinta = mejor && (!anterior || mejor.semana_inicio !== anterior.semana_inicio);
  if (mejor && mejor.incentivo_total > 0 && mejorEsDistinta) {
    const extra = `Tu mejor semana fue ${rangoDeSemanaTexto(mejor.semana_inicio)}, con ${formatoMoneda(mejor.incentivo_total)}. Seguro puedes repetirlo!`;
    mensaje = mensaje ? mensaje + " " + extra : extra;
  }

  if (!mensaje) return;

  const banner = $("#banner-incentivo");
  banner.innerHTML = `<span>${mensaje}</span><button type="button" id="btn-cerrar-banner">&times;</button>`;
  banner.style.display = "block";
  $("#btn-cerrar-banner").addEventListener("click", () => { banner.style.display = "none"; });
  localStorage.setItem(llaveVisto, "1");
}

// ---------------------------------------------------------------------
// Modal "Ver mi incentivo acumulado" + desglose por dia.
// ---------------------------------------------------------------------
$("#btn-ver-incentivo").addEventListener("click", abrirModalIncentivo);
$("#btn-cerrar-incentivo").addEventListener("click", () => {
  $("#modal-incentivo").style.display = "none";
  $("#incentivo-desglose").style.display = "none";
});
$("#btn-ver-desglose").addEventListener("click", verDesgloseIncentivo);

async function abrirModalIncentivo() {
  const modal = $("#modal-incentivo");
  const resumenDiv = $("#incentivo-resumen");
  $("#incentivo-desglose").style.display = "none";
  $("#incentivo-desglose").innerHTML = "";
  resumenDiv.textContent = "Calculando...";
  modal.style.display = "flex";

  const { data, error } = await sb.rpc("incentivo_semana_actual", { p_numero_empleado: numeroEmpleadoActual });
  if (error || !data || !data[0]) {
    resumenDiv.textContent = "No se pudo calcular tu incentivo.";
    return;
  }

  const r = data[0];
  const total = (r.total_club || 0) + (r.total_plus || 0);
  const objetivoTexto = r.objetivo_personal != null
    ? `${r.objetivo_personal} (${r.personal_cumplido ? "cumplido" : "en progreso"})`
    : "No tienes objetivo aprobado esta semana";

  resumenDiv.innerHTML = `
    <div><b>Semana:</b> ${rangoDeSemanaTexto(r.semana_inicio)}</div>
    <div><b>Membresias vendidas:</b> ${total} (${r.total_club || 0} Club, ${r.total_plus || 0} Plus)</div>
    <div><b>Objetivo personal:</b> ${objetivoTexto}</div>
    <div>${etiquetaTarifaActual(r)}</div>
    <div style="font-size:18px; color:var(--verde); font-weight:700; margin-top:8px;">Total acumulado: ${formatoMoneda(r.incentivo_total)}</div>
  `;
}

async function verDesgloseIncentivo() {
  const contenedor = $("#incentivo-desglose");
  if (contenedor.style.display === "block") {
    contenedor.style.display = "none";
    return;
  }

  contenedor.innerHTML = "Cargando...";
  contenedor.style.display = "block";

  const semanaActual = await sb.rpc("incentivo_semana_actual", { p_numero_empleado: numeroEmpleadoActual });
  const semanaInicio = semanaActual.data && semanaActual.data[0] ? semanaActual.data[0].semana_inicio : null;
  if (!semanaInicio) {
    contenedor.textContent = "No se pudo calcular tu semana actual.";
    return;
  }

  const { data, error } = await sb.rpc("desglose_incentivo_diario", {
    p_numero_empleado: numeroEmpleadoActual,
    p_semana_inicio: semanaInicio,
  });

  if (error || !data) {
    contenedor.textContent = "No se pudo cargar el desglose.";
    return;
  }

  const filas = data
    .map((d) => {
      const fecha = new Date(d.fecha + "T00:00:00").toLocaleDateString("es-MX", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      return `<tr><td>${fecha}</td><td>${d.club_vendidas}</td><td>${d.plus_vendidas}</td><td>${formatoMoneda(d.incentivo_dia)}</td></tr>`;
    })
    .join("");

  contenedor.innerHTML = `
    <table>
      <thead><tr><th>Dia</th><th>Club</th><th>Plus</th><th>Incentivo</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
  `;
}

// ---------------------------------------------------------------------
// Modal "Ver acumulado grupal".
// ---------------------------------------------------------------------
$("#btn-ver-grupal").addEventListener("click", abrirModalGrupal);
$("#btn-cerrar-grupal").addEventListener("click", () => { $("#modal-grupal").style.display = "none"; });

async function abrirModalGrupal() {
  const modal = $("#modal-grupal");
  const resumenDiv = $("#grupal-resumen");
  resumenDiv.textContent = "Calculando...";
  modal.style.display = "flex";

  const { data, error } = await sb.rpc("resumen_grupal_semana");
  if (error || !data || !data[0]) {
    resumenDiv.textContent = "No se pudo calcular el acumulado grupal.";
    return;
  }

  const g = data[0];
  const metaTexto = g.meta_grupal != null ? `${g.meta_grupal} membresias` : "Aun no se ha definido";

  resumenDiv.innerHTML = `
    <div><b>Semana:</b> ${rangoDeSemanaTexto(g.semana_inicio)}</div>
    <div><b>Meta grupal:</b> ${metaTexto}</div>
    <div><b>Acumulado del grupo:</b> ${g.acumulado_grupal} membresias (${g.porcentaje}% de la meta)</div>
    <div><b>Bono grupal:</b> ${g.autorizado ? "Autorizado por el administrador \u2705" : "Todavia no autorizado"}</div>
  `;
}
