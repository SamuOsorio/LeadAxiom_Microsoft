"""Expediente PDF del lote (ReportLab)."""
from __future__ import annotations

import io
from datetime import datetime, timezone

from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

TINTA = colors.HexColor("#2b1d14")
PERGAMINO = colors.HexColor("#f1e8d6")
CEREZA = colors.HexColor("#a8321e")
GRIS = colors.HexColor("#7a6a5a")
SEMAFORO = {
    "verde": ("VERDE", colors.HexColor("#3f6b3a")),
    "amarillo": ("AMARILLO", colors.HexColor("#c58a12")),
    "rojo": ("ROJO", CEREZA),
    "gris": ("GRIS", GRIS),
    "incompleto": ("INCOMPLETO", GRIS),
}

E = {
    "h1": ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=20, leading=24, textColor=TINTA),
    "h2": ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=CEREZA,
                         spaceBefore=10, spaceAfter=4),
    "p": ParagraphStyle("p", fontName="Helvetica", fontSize=8.5, leading=11, textColor=TINTA),
    "pq": ParagraphStyle("pq", fontName="Helvetica", fontSize=7.5, leading=9.5, textColor=GRIS),
    "celda": ParagraphStyle("c", fontName="Helvetica", fontSize=7.5, leading=9.5, textColor=TINTA),
}


def _kg(g: int) -> str:
    return f"{g / 1000:,.1f} kg".replace(",", "X").replace(".", ",").replace("X", ".")


def _num(x) -> str:
    if x is None:
        return "—"
    return f"{x:,.2f}".rstrip("0").rstrip(".").replace(",", "X").replace(".", ",").replace("X", ".")


def _fecha(iso: str | None) -> str:
    if not iso:
        return "—"
    try:
        return datetime.fromisoformat(iso).strftime("%d/%m/%Y %H:%M")
    except ValueError:
        return iso


def _qr(valor: str, tam: float = 30 * mm) -> Drawing:
    w = QrCodeWidget(valor)
    x0, y0, x1, y1 = w.getBounds()
    d = Drawing(tam, tam, transform=[tam / (x1 - x0), 0, 0, tam / (y1 - y0), 0, 0])
    d.add(w)
    return d


def generar(lote: dict, url_lote: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm,
                            bottomMargin=14 * mm, title=f"Expediente {lote['codigo']}", author="LeadAxiom")
    P = lambda t, s="p": Paragraph(t, E[s])  # noqa: E731
    emitido = datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
    etiqueta, color = SEMAFORO[lote["semaforo"]]

    cab = Table([[
        [P("EXPEDIENTE DE TRAZABILIDAD · CAFÉ PERGAMINO SECO", "pq"), P(f"Lote {lote['codigo']}", "h1"),
         Spacer(1, 3),
         P(f"Acopio: <b>{lote['acopio']['nombre']}</b> ({lote['acopio']['municipio']}) · "
           f"Consolidado: {_fecha(lote['creado_en'])} · Estado: <b>{lote['estado']}</b>"
           + (f" a {lote['destino']} ({_fecha(lote['despachado_en'])})" if lote["despachado_en"] else "")),
         P(f"Total: <b>{_kg(lote['total_g'])}</b> · {len(lote['fincas'])} fincas · "
           f"{len(lote['componentes'])} entregas · Última sincronización del acopio: "
           f"{_fecha(lote['acopio']['ultima_sincronizacion'])}"),
         P(f"Emitido: {emitido} · Semáforo del lote: <font color='{color.hexval()}'><b>{etiqueta}</b></font>")],
        _qr(url_lote),
    ]], colWidths=[140 * mm, 38 * mm])
    cab.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PERGAMINO), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BOX", (0, 0), (-1, -1), 1.2, TINTA), ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 8), ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    historia = [cab]

    fincas = {f["finca"]["id"]: f for f in lote["fincas"]}
    historia.append(P("Composición del lote", "h2"))
    filas = [["Finca", "Productor", "Municipio", "Entrega", "Asignado", "Parcela", "Evaluación"]]
    for c in lote["componentes"]:
        f = fincas[c["finca_id"]]
        parcela = f["parcela"]
        ev = f["evaluacion"]
        filas.append([
            P(f["finca"]["nombre"], "celda"), P(f["finca"]["productor"], "celda"),
            P(f"{f['finca']['municipio']}, {f['finca']['departamento']}", "celda"),
            P(f"{_fecha(c['entrega']['recibido_en'])}<br/>{_kg(c['entrega']['peso_g'])} · "
              f"hum. {_num(c['entrega']['humedad'])} %", "celda"),
            P(f"<b>{_kg(c['asignado_g'])}</b>", "celda"),
            P(f"v{parcela['version']} · {_num(parcela['area_ha'])} ha" if parcela else "<font color='#a8321e'>sin confirmar</font>",
              "celda"),
            P((SEMAFORO[ev["resultado"]][0] + (" (SIMULADO)" if ev["simulacion"] else "")) if ev
              else "<font color='#a8321e'>pendiente</font>", "celda"),
        ])
    t = Table(filas, colWidths=[24 * mm, 28 * mm, 28 * mm, 30 * mm, 20 * mm, 24 * mm, 24 * mm], repeatRows=1)
    t.setStyle(TableStyle([
        ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 7.5), ("TEXTCOLOR", (0, 0), (-1, 0), PERGAMINO),
        ("BACKGROUND", (0, 0), (-1, 0), TINTA), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, PERGAMINO]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.3, GRIS), ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    historia.append(t)

    historia.append(P("Evidencia ambiental por finca", "h2"))
    for f in lote["fincas"]:
        ev = f["evaluacion"]
        ref = f["referencia"]
        predial = "omitido según el alcance compartido" if ref and ref.get("oculto") else (
            ref["codigo"] if ref and ref.get("codigo") else "sin número predial")
        texto = (f"<b>{f['finca']['nombre']}</b> — {f['finca']['productor']} · número predial: {predial}")
        if f["parcela"]:
            texto += (f"<br/>Parcela de producción v{f['parcela']['version']} ({_num(f['parcela']['area_ha'])} ha): "
                      f"{f['parcela']['procedencia']}")
        if ev:
            texto += (f"<br/>Resultado: <b>{SEMAFORO[ev['resultado']][0]}</b>"
                      + (" — <font color='#a8321e'><b>SIMULACIÓN, NO ES EVIDENCIA</b></font>" if ev["simulacion"] else "")
                      + f" · periodo {ev['periodo_inicio']} a {ev['periodo_fin']} · método {ev['metodo']}"
                      f"<br/>Fuentes: {', '.join(ev['fuentes']) or '—'}<br/>Procedencia: {ev['procedencia']}"
                      f"<br/>Motivos: {'; '.join(ev['razones'])}")
        else:
            texto += "<br/>Sin evaluación satelital vigente."
        historia.append(P(texto))
        historia.append(Spacer(1, 5))

    historia.append(P("Pendientes a la fecha de emisión", "h2"))
    if lote["pendientes"]:
        for p in lote["pendientes"]:
            historia.append(P(f"• <b>{p['finca']}</b>: {p['mensaje']}"))
    else:
        historia.append(P("Sin pendientes."))

    historia.append(Spacer(1, 10))
    historia.append(P(
        "Este expediente reúne evidencia de apoyo para la debida diligencia (EUDR). No es una certificación. "
        "Los umbrales del semáforo son experimentales hasta su calibración con parcelas conocidas. "
        "El QR contiene solo el identificador del lote; el acceso a los detalles requiere autorización.", "pq"))
    doc.build(historia)
    return buf.getvalue()
