"""
Guion para que Alex LEA mientras presenta el ecosistema completo de herramientas
del proyecto (no son ejercicios interactivos como los otros 5 Word -- este es un
documento narrado, en primera persona, para explicar de palabra como funciona
cada pieza y como se conectan entre si).

Reutiliza los helpers de _generar_docs.py (mismo estilo visual que los demas
documentos de la carpeta simulacion/) para no duplicar estilos.
"""

from _generar_docs import (
    AZUL, GRIS, OUT_DIR,
    nuevo_documento, agregar_tabla, agregar_seccion, guardar,
)
from docx.shared import Pt


def agregar_guion(doc, texto):
    """Parrafo citado -- lo que Alex puede decir casi textual en voz alta."""
    p = doc.add_paragraph()
    run = p.add_run("\u201c" + texto + "\u201d")
    run.italic = True
    p.paragraph_format.left_indent = Pt(14)


def agregar_puntos_clave(doc, puntos):
    for punto in puntos:
        doc.add_paragraph(punto, style="List Bullet")
    doc.add_paragraph()


def agregar_preguntas_guia(doc, preguntas):
    aviso = doc.add_paragraph()
    run = aviso.add_run(
        "Esta parte no la invente -- solo tu sabes la historia real. Usa estas "
        "preguntas como guia y responde con tus propias palabras el dia de la junta:"
    )
    run.italic = True
    run.font.size = Pt(9.5)
    run.font.color.rgb = GRIS
    for pregunta in preguntas:
        doc.add_paragraph(pregunta, style="List Bullet")
    doc.add_paragraph()


def generar():
    doc = nuevo_documento(
        "Guion: Ecosistema de Herramientas GEORECON",
        "Notas para Alex - como presentar cada herramienta, en orden",
    )

    doc.add_paragraph(
        "Este documento NO es para repartir -- es para que lo tengas abierto en tu "
        "celular o impreso mientras presentas, como apoyo para no perder el hilo. "
        "Cada seccion trae un parrafo en comillas que puedes usar casi tal cual, y "
        "despues los puntos clave que no se te deben olvidar mencionar."
    )
    doc.add_paragraph()

    # -------------------------------------------------------------
    agregar_seccion(doc, "0. El panorama completo (abre la presentacion con esto)")
    agregar_guion(
        doc,
        "Antes de entrar al detalle, quiero que vean el mapa completo de como se "
        "mueve la informacion en el proyecto: la Coordinadora de Membresias captura "
        "en un Excel que llamamos GEORECON, ahi vive el CRM y el catalogo de Empresas "
        "VIP. De ese Excel, la informacion se extrae para actualizar dos cosas: el "
        "Dashboard que ve la gerencia, y Google Earth, donde vemos todo "
        "geograficamente de forma inmediata. Por otro lado, el cambaceo dirigido -- "
        "las 893 rutas del catalogo -- se planea y se mide con otro Excel, el Plan "
        "Semanal de Cambaceo por Anillos, que tambien alimenta ese mismo Dashboard y "
        "ese mismo Google Earth. Y todo esto, al final, es lo que nos permite armar "
        "las carpetas fisicas de las Empresas VIP."
    )
    agregar_puntos_clave(doc, [
        "Hay DOS fuentes de captura (el Excel GEORECON de la coordinadora, y el Plan "
        "Semanal de Cambaceo por Anillos de las rutas).",
        "Ambas alimentan las MISMAS dos salidas: el Dashboard (vista ejecutiva) y "
        "Google Earth (vista geografica).",
        "El resultado final tangible de todo esto son las carpetas fisicas de "
        "Empresas VIP que se usan en campo.",
    ])

    # -------------------------------------------------------------
    agregar_seccion(doc, "1. Excel GEORECON - Agenda de la Coordinadora de Membresias")
    agregar_guion(
        doc,
        "Este Excel es la agenda de trabajo de la Coordinadora de Membresias. Ahi "
        "captura, empresa por empresa, el seguimiento que le da a cada una: desde "
        "que se califica como candidata, hasta que se le entrega la carta de "
        "afiliacion y se le da seguimiento en el tiempo. Dentro de este mismo "
        "archivo viven dos cosas muy importantes: el catalogo de Empresas VIP -- las "
        "cuentas prioritarias -- y el CRM, que es el historial de relacion con cada "
        "una de ellas."
    )
    agregar_puntos_clave(doc, [
        "Que informacion tiene: datos generales de la empresa (contacto, domicilio, "
        "telefono), el catalogo de Empresas VIP, y el CRM (historial de cada "
        "interaccion -- llamadas, visitas, cartas entregadas, resultados).",
        "Para que se llena: para que la Coordinadora organice su agenda diaria/"
        "semanal y para tener UN solo lugar donde esta el historial completo de cada "
        "cuenta (no se pierde informacion si cambia de coordinadora).",
        "Que se hace con esa informacion: se extrae periodicamente para actualizar "
        "el Dashboard (asi la gerencia ve el avance sin pedir el Excel) y para "
        "actualizar Google Earth de forma inmediata (asi cualquiera ve en el mapa "
        "donde esta cada Empresa VIP y en que estatus va).",
    ])

    # -------------------------------------------------------------
    agregar_seccion(doc, "2. Como funciona Google Earth en el proyecto")
    agregar_guion(
        doc,
        "Google Earth nos da la fotografia geografica inmediata de todo el "
        "proyecto. En cuanto se actualiza la informacion en el Excel, se refleja en "
        "el mapa: ahi vemos donde estan ubicadas las Empresas VIP, que tan cerca "
        "estan de las rutas de cambaceo que ya estamos trabajando, y el estatus de "
        "cada una de un vistazo."
    )
    agregar_puntos_clave(doc, [
        "Ventaja principal: ver en el mapa, no en una tabla, donde esta parado el "
        "proyecto -- mas facil de digerir para gerencia en una junta.",
        "Se actualiza de forma inmediata cada vez que cambia la informacion fuente "
        "(el Excel GEORECON y el Plan Semanal de Cambaceo por Anillos).",
        "[COMPLETA AQUI]: menciona que tan seguido se sube la actualizacion (diario, "
        "semanal) y si es un proceso manual o automatico, para que quede claro el "
        "esfuerzo detras de mantenerlo al dia.",
    ])

    # -------------------------------------------------------------
    agregar_seccion(doc, "3. El Dashboard")
    agregar_guion(
        doc,
        "El Dashboard es el tablero ejecutivo: ahi se concentran los numeros que le "
        "importan a la gerencia sin tener que entrar al detalle del Excel. Se "
        "alimenta de las mismas dos fuentes: el Excel GEORECON de la Coordinadora, y "
        "el Plan Semanal de Cambaceo por Anillos de las rutas."
    )
    agregar_puntos_clave(doc, [
        "Para quien es: Gerencia General y Regional de Membresias -- una vista "
        "resumida y ejecutiva.",
        "Que muestra: avance de Empresas VIP, resultados del CRM (cartas entregadas, "
        "modulos realizados, membresias vendidas), y productividad de las rutas de "
        "cambaceo.",
        "[COMPLETA AQUI]: si quieres, menciona en que herramienta esta hecho el "
        "Dashboard (Excel con tablas dinamicas, Power BI, Google Sheets, etc.) para "
        "que quede claro en la presentacion.",
    ])

    # -------------------------------------------------------------
    agregar_seccion(doc, "4. Rutas de Cambaceo Dirigido y el Plan Semanal de Cambaceo por Anillos")
    agregar_guion(
        doc,
        "Tenemos un catalogo de 893 rutas de cambaceo. Para poder planear y medir "
        "la productividad de cada una, se diseno un Excel aparte: el Plan Semanal "
        "de Cambaceo por Anillos. Ahi visualizamos las fechas que tenemos asignadas "
        "para trabajar cada una de las 893 rutas, y despues capturamos la fecha "
        "real en la que se ejecuto, quien la ejecuto, y la productividad que se "
        "obtuvo en ella."
    )
    agregar_puntos_clave(doc, [
        "Por que se creo: con 893 rutas, se necesitaba una forma de planear CUANDO "
        "se iba a trabajar cada una, y despues confirmar si realmente se trabajo "
        "(comparar plan contra realidad).",
        "Que captura exactamente: (1) la fecha asignada/planeada de cada una de las "
        "893 rutas, (2) la fecha real de ejecucion, (3) quien la ejecuto, y (4) la "
        "productividad obtenida.",
        "Para que sirve: detectar rutas que se quedaron sin trabajar o que llevan "
        "mucho tiempo sin visitarse, y comparar el plan contra lo que en realidad "
        "paso en campo.",
        "De aqui tambien se extrae informacion para actualizar el Dashboard (avance "
        "real de las 893 rutas) y Google Earth (donde ya se trabajo y donde falta).",
    ])

    # -------------------------------------------------------------
    agregar_seccion(doc, "5. Como se consiguieron los datos de Empresas VIP y CRM (carpetas fisicas)")
    agregar_guion(
        doc,
        "Quiero compartirles tambien de donde salio la informacion que tenemos hoy "
        "de las Empresas VIP y el CRM, porque detras de cada carpeta fisica hay "
        "trabajo de campo real."
    )
    agregar_preguntas_guia(doc, [
        "De donde salio el primer listado de Empresas VIP? (padron municipal, "
        "camaras de comercio, prospeccion del equipo de cambaceo, bases de datos de "
        "socios actuales, referencias, etc.)",
        "Como se valido la informacion de contacto (telefono, direccion, persona de "
        "contacto) antes de imprimir la carpeta fisica?",
        "Que contiene exactamente cada carpeta fisica? (caratula con datos "
        "generales, criterios de seleccion, carta de invitacion, formato de "
        "seguimiento tipo el que ya digitalizamos en GEORECON 2.0)",
        "Quien arma y actualiza las carpetas fisicas hoy, y con que frecuencia?",
        "Cuantas Empresas VIP tenemos hoy en el catalogo, y cual es la meta?",
    ])

    # -------------------------------------------------------------
    agregar_seccion(doc, "6. Como se conecta todo esto con GEORECON 2.0 (lo que ya construimos)")
    agregar_guion(
        doc,
        "Para cerrar, quiero conectar todo esto con lo que ya construimos en "
        "GEORECON 2.0, la aplicacion web. Ya digitalizamos dos piezas de este "
        "rompecabezas: el Reporte de Visita, que antes era un papel que llenaba "
        "cada asociado de cambaceo, y ahora el Registro de Cartas, que es "
        "exactamente el historial y seguimiento que antes vivia solo en el Excel "
        "GEORECON y en el CRM de la Coordinadora. La meta es ir reemplazando, pieza "
        "por pieza, los Excels y el proceso manual de actualizar Google Earth, por "
        "un sistema donde la informacion se captura UNA sola vez en campo y se "
        "refleja sola en los paneles, sin tener que exportar ni copiar nada a mano."
    )
    agregar_puntos_clave(doc, [
        "Ya digitalizado: Reporte de Visita (productividad del asociado en campo) y "
        "Registro de Cartas (historial y seguimiento de Empresas VIP / CRM).",
        "Beneficio inmediato: la informacion queda en una base de datos en vivo, "
        "consultable desde el panel de administracion, sin esperar a que alguien "
        "actualice un Excel o suba una capa a Google Earth a mano.",
        "Propuesta para cerrar fuerte: el siguiente candidato natural a digitalizar "
        "es el Plan Semanal de Cambaceo por Anillos -- GEORECON 2.0 YA tiene cargado "
        "el catalogo completo de las 893 rutas y el concepto de asignacion diaria, "
        "asi que ampliarlo para capturar fecha real de ejecucion, quien ejecuto y "
        "productividad es una extension natural de lo que ya existe.",
    ])

    guardar(doc, "05_Guion_Ecosistema_Herramientas.docx")


if __name__ == "__main__":
    generar()
