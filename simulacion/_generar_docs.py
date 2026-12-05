"""
Generador de los Word de la simulacion GEORECON 2.0 (Gerencia General + Regional
de Membresias). Todo el contenido vive aqui en vez de capturarlo a mano en Word,
para que si algo cambia (ej. otra colonia, otro escenario) se edite una sola vez
y se regeneren los 5 documentos sin inconsistencias entre ellos (DRY).
"""

import datetime
from pathlib import Path

from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

AZUL = RGBColor(0x00, 0x4F, 0x9F)
GRIS = RGBColor(0x6B, 0x72, 0x80)
OUT_DIR = Path(__file__).parent
OUT_DIR.mkdir(exist_ok=True)

HOY = datetime.date.today()
HOY_TXT = HOY.strftime("%d/%m/%Y")
MANANA_TXT = (HOY + datetime.timedelta(days=1)).strftime("%d/%m/%Y")
EN_UNA_SEMANA_TXT = (HOY + datetime.timedelta(days=7)).strftime("%d/%m/%Y")


# ---------------------------------------------------------------------
# Helpers de formato (para no repetir estilos en cada documento)
# ---------------------------------------------------------------------
def nuevo_documento(titulo, subtitulo):
    doc = Document()
    estilo = doc.styles["Normal"]
    estilo.font.name = "Calibri"
    estilo.font.size = Pt(10.5)

    h = doc.add_heading(titulo, level=0)
    for run in h.runs:
        run.font.color.rgb = AZUL

    p = doc.add_paragraph(subtitulo)
    p.runs[0].font.size = Pt(12)
    p.runs[0].font.color.rgb = GRIS
    p.runs[0].italic = True

    meta = doc.add_paragraph(f"GEORECON 2.0 - Piedras Negras 8126  |  Simulacion del {HOY_TXT}")
    meta.runs[0].font.size = Pt(9)
    meta.runs[0].font.color.rgb = GRIS

    doc.add_paragraph()
    return doc


def sombrear_celda(celda, color_hex):
    sombreado = OxmlElement("w:shd")
    sombreado.set(qn("w:fill"), color_hex)
    celda._tc.get_or_add_tcPr().append(sombreado)


def agregar_tabla(doc, encabezados, filas):
    tabla = doc.add_table(rows=1, cols=len(encabezados))
    tabla.style = "Table Grid"
    for i, texto in enumerate(encabezados):
        celda = tabla.rows[0].cells[i]
        celda.text = texto
        celda.paragraphs[0].runs[0].font.bold = True
        celda.paragraphs[0].runs[0].font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        sombrear_celda(celda, "004F9F")
    for fila in filas:
        celdas = tabla.add_row().cells
        for i, valor in enumerate(fila):
            celdas[i].text = str(valor)
    doc.add_paragraph()
    return tabla


def agregar_ejercicio(doc, numero, titulo, pasos, nota=None):
    h = doc.add_heading(f"Ejercicio {numero}: {titulo}", level=2)
    for run in h.runs:
        run.font.color.rgb = AZUL
    for paso in pasos:
        if isinstance(paso, tuple):
            texto, nivel = paso
            doc.add_paragraph(texto, style="List Bullet 2" if nivel else "List Bullet")
        else:
            doc.add_paragraph(paso, style="List Bullet")
    if nota:
        p = doc.add_paragraph()
        run = p.add_run("Nota: " + nota)
        run.italic = True
        run.font.size = Pt(9.5)
        run.font.color.rgb = GRIS
    doc.add_paragraph()


def agregar_seccion(doc, titulo):
    h = doc.add_heading(titulo, level=1)
    for run in h.runs:
        run.font.color.rgb = AZUL


def guardar(doc, nombre_archivo):
    ruta = OUT_DIR / nombre_archivo
    doc.save(ruta)
    print("Generado:", ruta)


# ---------------------------------------------------------------------
# Datos de prueba compartidos por TODOS los documentos (una sola fuente
# de verdad -- si se cambia un numero de empleado aqui, cambia en todos
# los Word a la vez).
# ---------------------------------------------------------------------
EMPLEADOS_DEMO = [
    ("90001", "Laura Martinez Garza", "Cambaceo", "SAN PEDRO-R1 (Turno 1)"),
    ("90002", "Jorge Trevino Salinas", "Cambaceo", "CENIZO-R2 (Turno 2) y CENIZO-R3 (Turno 3)"),
    ("90003", "Daniela Flores Reyna", "Cambaceo", "VILLA DE FUENTE-R3 (Turno 3)"),
    ("90004", "Roberto Cantu Ibarra", "Cambaceo", "ESPERANZA-R1 (Turno 1)"),
    ("90005", "Mariana Lopez Pena", "Cambaceo", "EMILIO CARRANZA ORIENTE-R2 (Turno 2)"),
    ("90006", "Carlos Villarreal Soto", "Cambaceo", "CONSTANCIA-R1 (Turno 1)"),
    ("90010", "Patricia Gomez Villanueva", "Coordinadora de Membresias", "N/A (usa Registro de Cartas)"),
]

ASIGNACIONES_RUTAS = [
    ("90001", "SAN PEDRO-R1"),
    ("90002", "CENIZO-R2"),
    ("90002", "CENIZO-R3"),
    ("90003", "VILLA DE FUENTE-R3"),
    ("90004", "ESPERANZA-R1"),
    ("90005", "EMILIO CARRANZA ORIENTE-R2"),
    ("90006", "CONSTANCIA-R1"),
]


# =======================================================================
# DOCUMENTO 0: Agenda / guion general de la simulacion
# =======================================================================
def generar_doc_agenda():
    doc = nuevo_documento(
        "GEORECON 2.0 - Guion de Simulacion",
        "Demo para Gerencia General y Regional de Membresias",
    )

    agregar_seccion(doc, "Objetivo de la simulacion")
    doc.add_paragraph(
        "Mostrar de principio a fin como funciona GEORECON 2.0: asignacion de rutas, "
        "captura de visitas en campo por el asociado, supervision en tiempo real, "
        "productividad/ventas, y el Registro de Cartas de la Coordinadora de Membresias. "
        "Todos los datos de esta simulacion son FICTICIOS -- por eso los numeros de "
        "empleado de prueba empiezan en 9, para no confundirlos nunca con numeros reales."
    )

    agregar_seccion(doc, "Participantes sugeridos")
    agregar_tabla(
        doc,
        ["Rol en la demo", "Quien lo hace", "Panel que usa"],
        [
            ("Administrador", "Alex", "admin.html"),
            ("Asociado(s) de cambaceo", "Alguien del equipo (celular)", "asociado.html"),
            ("Coordinadora de Membresias", "Alguien del equipo", "registrodecartas.html"),
            ("Regional de Membresias", "Observa / opera supervision y productividad", "supervision.html, productividad.html, cartas.html"),
            ("Gerente General", "Observador general", "Todos los paneles"),
        ],
    )

    agregar_seccion(doc, "Datos de prueba de hoy")
    agregar_tabla(
        doc,
        ["No. empleado", "Nombre (ficticio)", "Puesto", "Ruta(s) asignada(s) hoy"],
        EMPLEADOS_DEMO,
    )

    agregar_seccion(doc, f"Orden sugerido de la demo (fecha: {HOY_TXT})")
    pasos_orden = [
        "1. (Admin) Dar de alta a los 7 empleados de prueba y asignarles sus rutas de HOY. "
        "Ver documento \"01 - Ejercicios Administrador\".",
        "2. (Asociados) Cada uno entra a asociado.html con su numero, ve su ruta, activa "
        "ubicacion, reporta ubicacion y registra 1-2 visitas con distintos resultados. "
        "Ver documento \"02 - Ejercicios Asociado en Campo\".",
        "3. (Regional) Entra a supervision.html y ve en el mapa las ubicaciones recien "
        "reportadas. Ver documento \"03 - Ejercicios Supervision y Productividad\".",
        "4. (Admin/Regional) Entra a productividad.html, filtra por hoy, revisa el detalle "
        "de cada visita y exporta el CSV de membresias vendidas. Mismo documento 03.",
        "5. (Coordinadora) Entra a registrodecartas.html con el numero 90010, da de alta un "
        "grupo calificado (empresa) y le registra seguimiento. Ver documento "
        "\"04 - Ejercicios Registro de Cartas\".",
        "6. (Admin/Regional) Entra a cartas.html y revisa lo que la coordinadora acaba de "
        "capturar. Mismo documento 04.",
    ]
    for paso in pasos_orden:
        doc.add_paragraph(paso, style="List Number")
    doc.add_paragraph()

    agregar_seccion(doc, "Recomendaciones para que la demo salga bien")
    for nota in [
        "Activa los permisos de ubicacion (GPS) del navegador/celular ANTES de empezar "
        "(asociado.html y supervision.html lo piden).",
        "Si el GPS marca \"fuera de ruta\" es normal si todos estan en la misma sala de "
        "juntas: el sistema bloquea el guardado salvo que se marque \"Captura "
        "Extraordinaria\". Esto es, de hecho, un buen punto a resaltar frente al Regional: "
        "el sistema protege la calidad del dato.",
        "Todos los datos de esta simulacion son ficticios. Si despues se quiere limpiar, "
        "las asignaciones se pueden eliminar desde el panel de administrador (el historial "
        "de visitas/seguimiento se queda, por si se quiere repasar la demo luego).",
        "Anota aqui las ligas reales de tu sitio antes de la junta: "
        "index.html / asociado.html / admin.html / supervision.html / productividad.html / "
        "registrodecartas.html / cartas.html",
    ]:
        doc.add_paragraph(nota, style="List Bullet")

    guardar(doc, "00_Agenda_Simulacion_GEORECON.docx")


# =======================================================================
# DOCUMENTO 1: Ejercicios - Panel de Administrador
# =======================================================================
def generar_doc_admin():
    doc = nuevo_documento(
        "Ejercicios - Panel de Administrador",
        "Alta de empleados de prueba y asignacion de rutas del dia",
    )

    doc.add_paragraph(
        "Requisito: tener a la mano el correo y contrasena de la cuenta de administrador "
        "que ya usas en admin.html."
    )
    doc.add_paragraph()

    agregar_ejercicio(
        doc, 1, "Dar de alta a los empleados de prueba",
        [
            "Abre admin.html e inicia sesion con tu cuenta.",
            "En la seccion \"1. Dar de alta / actualizar empleado\", captura UNO POR UNO "
            "los siguientes registros (dale \"Guardar empleado\" despues de cada uno):",
        ],
        nota="Si ya existe un numero de empleado, \"Guardar\" lo actualiza sin problema (no truena).",
    )
    agregar_tabla(
        doc,
        ["No. empleado", "Nombre completo", "Puesto"],
        [(e[0], e[1], e[2]) for e in EMPLEADOS_DEMO],
    )

    agregar_ejercicio(
        doc, 2, f"Asignar las rutas de HOY ({HOY_TXT})",
        [
            f"En la seccion \"2. Asignar ruta a un empleado\", pon la fecha {HOY_TXT}.",
            "Para cada fila de la tabla de abajo: escribe el numero de empleado, busca la "
            "ruta en el campo de autocompletado (escribe el nombre de la colonia) y "
            "ELIGE la opcion exacta de la lista con el mouse o las flechas -- no basta con "
            "dejar solo el texto escrito.",
            "Dale \"Guardar asignacion\" despues de cada fila.",
        ],
        nota="Jorge Trevino (90002) lleva DOS rutas el mismo dia -- repite el paso dos veces "
        "para el, una por cada ruta. Esto demuestra que un asociado SI puede tener mas de "
        "una ruta el mismo dia.",
    )
    agregar_tabla(
        doc,
        ["No. empleado", "Ruta a buscar y seleccionar"],
        ASIGNACIONES_RUTAS,
    )

    agregar_ejercicio(
        doc, 3, "Consultar las asignaciones del dia",
        [
            f"En la seccion \"3. Asignaciones por fecha\", escribe la fecha {HOY_TXT} y dale \"Consultar\".",
            "Deben aparecer 7 filas en la tabla (6 asociados, uno de ellos -Jorge- con 2 rutas).",
            "Muestra el boton \"Eliminar\" de alguna fila para explicar que una asignacion "
            "mal capturada se puede corregir sin tocar la base de datos directamente.",
        ],
    )

    guardar(doc, "01_Ejercicios_Administrador.docx")


# =======================================================================
# DOCUMENTO 2: Ejercicios - Asociado en campo
# =======================================================================
def generar_doc_asociado():
    doc = nuevo_documento(
        "Ejercicios - Simulacion del Asociado en Campo",
        "asociado.html - Consultar ruta, reportar ubicacion y registrar visitas",
    )

    doc.add_paragraph(
        "Requisito: las rutas de hoy ya deben estar asignadas (Documento 01). Cada "
        "\"asociado\" necesita un celular o navegador con permiso de ubicacion (GPS) "
        "activado. Para entrar, solo se escribe el numero de empleado -- no pide "
        "contrasena (es la misma logica que ya usan en campo)."
    )
    doc.add_paragraph()

    agregar_ejercicio(
        doc, 1, "Laura Martinez Garza (90001) - Visita VENDIDA en un negocio",
        [
            "Entra a asociado.html, escribe 90001 y dale \"Ver mi ruta de hoy\".",
            "Debe aparecer la ruta SAN PEDRO-R1. Dale \"Activar mi ubicacion en vivo\" y "
            "despues \"Reportar mi ubicacion\".",
            "Dale \"Registrar visita\". Tipo de lugar: A. Negocio.",
            "Es socio de la competencia: No.",
            "Datos del negocio -- Nombre: \"Abarrotes Dona Licha\", Telefono: 8781234567, "
            "calle/numero/CP los que sugiera el GPS o cualquiera.",
            "Estatus de la visita: V - Vendida.",
            "Numero de membresia: codigo 43, consecutivo 90000001.",
            "Datos del nuevo socio -- Nombre: \"Alicia Perez Moreno\", telefono, celular y "
            "correo (correo y telefono son obligatorios cuando es Vendida).",
            "Identificacion (INE): marca \"No cuenta con INE fisico\" para simplificar la "
            "demo y escribe cualquier dato de prueba.",
            "Membresia complementaria: dejala vacia (es opcional).",
            "Comentarios: \"Cliente interesada, pidio folleto de beneficios.\"",
            "Dale \"Guardar visita\".",
        ],
        nota="Si el navegador reporta que estas lejos de la ruta real (comun si todos estan "
        "en una sala de juntas), el sistema va a pedir marcar \"Captura Extraordinaria\" "
        "antes de guardar -- es el mismo control que se usa en el Ejercicio 6.",
    )

    agregar_ejercicio(
        doc, 2, "Jorge Trevino Salinas (90002) - Dos rutas el mismo dia",
        [
            "Entra con 90002. Como tiene 2 rutas hoy, va a salir la pantalla \"Tienes mas "
            "de una ruta hoy\" -- elige primero CENIZO-R2.",
            "Visita 1 -- Tipo de lugar: B. Hogar. Estatus: CP - Cita programada.",
            (f"Fecha de la cita programada: {MANANA_TXT}.", True),
            "Datos del prospecto: nombre, telefono y celular (correo opcional en este caso).",
            "Probabilidad de afiliacion: Media.",
            "Comentarios: \"Le interesa pero quiere consultarlo con su esposo.\"",
            "Guarda la visita, dale \"Buscar otra\" y ahora elige CENIZO-R3.",
            "Visita 2 -- Tipo de lugar: A. Negocio. Estatus: ND - No estaba el dueno.",
            "Nombre del negocio y telefono (los que quieras). Comentarios: \"Regresar en la tarde.\"",
            "Guarda la visita.",
        ],
        nota="Este ejercicio muestra que el contador de visitas del dia (\"visita numero N "
        "de 50\") sigue sumando aunque sean rutas distintas.",
    )

    agregar_ejercicio(
        doc, 3, "Daniela Flores Reyna (90003) - No interesado, ya es socio de la competencia",
        [
            "Entra con 90003, ruta VILLA DE FUENTE-R3.",
            "Registrar visita -- Tipo de lugar: B. Hogar.",
            "Es socio de la competencia: Si.",
            "Estatus de la visita: NI - No interesado.",
            "Datos del prospecto (los que quieras, son opcionales aqui).",
            "Razon de no afiliacion: \"Ya es socio de la competencia\".",
            "Comentarios: \"Ya tiene membresia de otro club de precios.\"",
            "Guarda la visita.",
        ],
    )

    agregar_ejercicio(
        doc, 4, "Roberto Cantu Ibarra (90004) - Ya es socio (SS)",
        [
            "Entra con 90004, ruta ESPERANZA-R1.",
            "Registrar visita -- Tipo de lugar: A. Negocio.",
            "Estatus de la visita: SS - Ya es socio.",
            "Numero de membresia: codigo 44, consecutivo 90000002.",
            "Comentarios: \"Confirma que ya es socio desde hace 2 anos.\"",
            "Guarda la visita.",
        ],
        nota="SS no pide INE ni datos de prospecto obligatorios -- es una confirmacion rapida.",
    )

    agregar_ejercicio(
        doc, 5, "Mariana Lopez Pena (90005) - Modulo en empresa (RC)",
        [
            "Entra con 90005, ruta EMILIO CARRANZA ORIENTE-R2.",
            "Registrar visita -- Tipo de lugar: C. Modulo (empresa o publico).",
            "Nombre de la empresa: \"Maquiladora Industrias del Norte\" (la misma que vamos "
            "a usar en el Registro de Cartas, Documento 04). C.P. el que quieras.",
            "Estatus de la visita: RC - Reconcertar cita.",
            (f"Fecha de seguimiento: {MANANA_TXT}.", True),
            "Datos del prospecto (los que quieras).",
            "Probabilidad de afiliacion: Alta.",
            "Comentarios: \"El Gerente de RH pidio mas informacion para presentar a direccion.\"",
            "Guarda la visita.",
        ],
    )

    agregar_ejercicio(
        doc, 6, "Carlos Villarreal Soto (90006) - Captura Extraordinaria (fuera de ruta)",
        [
            "Entra con 90006, ruta CONSTANCIA-R1.",
            "Registrar visita -- Tipo de lugar: D. Operadora, elige \"Walmart Las Fuentes\" "
            "o \"Walmart Republica\".",
            "Estatus de la visita: V - Vendida (repite membresia + prospecto + INE como en "
            "el Ejercicio 1, con datos de prueba).",
            "Al dar \"Guardar visita\", si sale el mensaje \"estas a X metros de tu ruta "
            "asignada\", marca la casilla \"Confirmo que esta es una Captura Extraordinaria\" "
            "y dale \"Guardar visita\" otra vez.",
        ],
        nota="Este es el ejercicio mas importante para el Gerente General y el Regional: "
        "demuestra que el sistema NO deja capturar visitas falsas fuera de ruta, salvo que "
        "el asociado confirme explicitamente que es una excepcion real.",
    )

    guardar(doc, "02_Ejercicios_Asociado_en_Campo.docx")


# =======================================================================
# DOCUMENTO 3: Ejercicios - Supervision y Productividad
# =======================================================================
def generar_doc_supervision_productividad():
    doc = nuevo_documento(
        "Ejercicios - Supervision GPS y Productividad",
        "supervision.html y productividad.html - Vista del Regional / Gerencia",
    )

    doc.add_paragraph(
        "Requisito: que ya se hayan hecho los ejercicios del Documento 02 (las visitas y "
        "ubicaciones de hoy ya capturadas)."
    )
    doc.add_paragraph()

    agregar_ejercicio(
        doc, 1, "Supervision en tiempo real",
        [
            "Abre supervision.html e inicia sesion con la cuenta de administrador.",
            f"Filtra por la fecha de hoy ({HOY_TXT}).",
            "Deben verse en el mapa los puntos de ubicacion que reportaron Laura, Jorge, "
            "Daniela, Roberto, Mariana y Carlos.",
            "Dale clic a \"Ver ruta asignada\" de alguno de ellos para comparar su "
            "ubicacion real contra la ruta que se le asigno.",
        ],
    )

    agregar_ejercicio(
        doc, 2, "Productividad en campo",
        [
            "Abre productividad.html (mismo login).",
            f"Filtra por la fecha de hoy ({HOY_TXT}).",
            "Revisa el resumen de pastillas por estatus (Vendida, Reconcertar cita, Cita "
            "programada, Ya es socio, No estaba el dueno, No interesado) -- debe coincidir "
            "con lo capturado en el Documento 02.",
            "Dale \"Ver detalle\" a la visita de Laura Martinez (90001, Vendida) para "
            "mostrar el detalle completo de la venta.",
            "Dale \"Exportar membresias (CSV)\" -- se descarga un CSV con las visitas "
            "\"Vendida\" del dia (Laura y Carlos). Abrelo en Excel para mostrar el control "
            "de plasticos vendidos.",
        ],
        nota="Este es el panel que el Regional y el Gerente usarian dia a dia para ver "
        "avance contra la meta de 50 visitas diarias por asociado.",
    )

    guardar(doc, "03_Ejercicios_Supervision_y_Productividad.docx")


# =======================================================================
# DOCUMENTO 4: Ejercicios - Registro de Cartas
# =======================================================================
def generar_doc_cartas():
    doc = nuevo_documento(
        "Ejercicios - Registro de Cartas",
        "registrodecartas.html y cartas.html - Coordinadora de Membresias",
    )

    doc.add_paragraph(
        "Requisito: Patricia Gomez Villanueva (90010) ya debe estar dada de alta como "
        "empleada (Documento 01, Ejercicio 1)."
    )
    doc.add_paragraph()

    agregar_ejercicio(
        doc, 1, "Dar de alta un grupo calificado (Coordinadora)",
        [
            "Abre registrodecartas.html, escribe 90010 y dale \"Entrar\".",
            "Dale \"+ Registrar nuevo grupo calificado\" y captura:",
        ],
    )
    agregar_tabla(
        doc,
        ["Campo", "Valor de prueba"],
        [
            ("Nombre comercial del grupo", "Maquiladora Industrias del Norte"),
            ("Razon social", "Industrias del Norte S.A. de C.V."),
            ("Domicilio", "Parque Industrial Piedras Negras, Nave 12"),
            ("Telefono", "8787654321"),
            ("Correo electronico", "rh@industriasdelnorte.com.mx"),
            ("Persona que solicito la calificacion", "Lic. Fernando Rios"),
            ("Puesto de esa persona", "Gerente de Recursos Humanos"),
            ("Presidente y/o dueno", "Ing. Arturo Benavides"),
            ("Gerente o encargado de compras", "Lic. Sandra Quintanilla"),
            ("Numero aproximado de integrantes", "180"),
            ("Numero de empleados POTENCIALES", "220"),
            ("Ya cuenta con membresia de negocio", "No"),
            ("Es proveedor de Walmart", "No"),
        ],
    )
    doc.add_paragraph(
        "Dale \"Guardar grupo calificado\" -- se abre el detalle de la empresa con su "
        "historial vacio."
    )
    doc.add_paragraph()

    agregar_ejercicio(
        doc, 2, "Registrar el primer seguimiento (entrega de carta)",
        [
            "En \"Agregar nuevo seguimiento\", marca \"Entrega de carta de afiliacion\" y "
            "\"Visita presencial\".",
            "Resultado: \"Carta entregada\".",
            "Observaciones: \"Se entrego carta de invitacion al programa de Grupos "
            "Calificados, el Lic. Rios quedo de comentarlo con Direccion General.\"",
            f"Proxima fecha de seguimiento: {EN_UNA_SEMANA_TXT}.",
            "Dale \"Guardar seguimiento\" -- debe aparecer arriba, en el historial.",
        ],
    )

    agregar_ejercicio(
        doc, 3, "Buscar la empresa despues y registrar un modulo realizado",
        [
            "Vuelve a la lista (\"Volver\") y usa el buscador para encontrar "
            "\"Industrias del Norte\".",
            "Entra al detalle y agrega otro seguimiento: marca \"Telefono/Fax\".",
            "Resultado: \"Modulo realizado\" -- deben aparecer los campos extra del modulo:",
            ("Asociado que trabajo el modulo: \"Laura Martinez Garza\"", True),
            ("Horario del modulo: \"09:00 a 13:00\"", True),
            ("Resultado total ($): 25000", True),
            ("Numero de membresias vendidas: 6", True),
            "Dale \"Guardar seguimiento\".",
        ],
    )

    agregar_ejercicio(
        doc, 4, "Revision desde el panel de administracion (Regional / Gerencia)",
        [
            "Abre cartas.html e inicia sesion con la cuenta de administrador.",
            "Dale \"Consultar\" sin filtros -- debe aparecer \"Maquiladora Industrias del "
            "Norte\" con su ultimo seguimiento \"Modulo realizado\".",
            "Dale \"Ver detalle\" -- revisa toda la info de la empresa y el historial "
            "completo con los 2 seguimientos capturados.",
            "(Opcional) Filtra por \"Numero de empleado (coordinador)\" = 90010 para ver "
            "solo lo que capturo Patricia.",
        ],
        nota="Este panel es el que le interesa mas al Regional de Membresias: el historial "
        "completo de seguimiento a cada empresa, sin depender de la carpeta de papel.",
    )

    guardar(doc, "04_Ejercicios_Registro_de_Cartas.docx")


if __name__ == "__main__":
    generar_doc_agenda()
    generar_doc_admin()
    generar_doc_asociado()
    generar_doc_supervision_productividad()
    generar_doc_cartas()
    print("Listo. 5 documentos generados en", OUT_DIR.resolve())
