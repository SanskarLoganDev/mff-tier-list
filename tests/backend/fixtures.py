"""Small in-memory workbook fixtures; no network access or source edits."""

import io
from zipfile import ZipFile
from xml.sax.saxutils import escape

from backend.services import workbook as server

def workbook(*, storm_tier="C", invalid=False):
    headers = ["Useable", "Useful", "Low Meta", "High Meta (PVE)", "Beyond Meta", "High Meta (PVP)", "Low Meta", "Useful", "Useable"]
    if invalid:
        headers[3] = "New unexpected layout"
    def cell(address, value, style=0):
        return f'<c r="{address}" s="{style}" t="inlineStr"><is><t>{escape(value)}</t></is></c>'
    content = '<row r="1">' + cell("A1", "Test Tier List") + '</row><row r="4">'
    content += ''.join(cell(f"{col}4", title) for col, title in zip("ABCDEFGHI", headers)) + '</row><row r="5">'
    content += cell(f"{storm_tier}5", "Storm 🤝😈", 1) + cell("E5", "Wolverine 🧩", 2) + cell("F5", "Sentry 👑", 3) + '</row>'
    content += '<row r="6">' + cell("E6", "Support Beyond Meta") + '</row>'
    content += '<row r="7">' + cell("E7", "White Fox 🤝", 4) + '</row>'
    content += '<row r="8">' + cell("A8", "Meme Tier") + '</row>'
    content += '<row r="9">' + cell("A9", "Okoye", 4) + '</row>'
    with io.BytesIO() as buffer:
        with ZipFile(buffer, "w") as archive:
            archive.writestr("xl/workbook.xml", f'<workbook xmlns="{server.NS["s"]}" xmlns:r="{server.REL_NS}"><sheets><sheet name="TIER LIST" r:id="rId1"/></sheets></workbook>')
            archive.writestr("xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
            colors = ["000000", "95B3D7", "DC615E", "CCC0DA", "74CA7C"]
            fills = ''.join(f'<fill><patternFill><fgColor rgb="FF{color}"/></patternFill></fill>' for color in colors)
            xfs = ''.join(f'<xf fillId="{i}"/>' for i in range(len(colors)))
            archive.writestr("xl/styles.xml", f'<styleSheet xmlns="{server.NS["s"]}"><fills>{fills}</fills><cellXfs>{xfs}</cellXfs></styleSheet>')
            archive.writestr("xl/worksheets/sheet1.xml", f'<worksheet xmlns="{server.NS["s"]}"><sheetData>{content}</sheetData></worksheet>')
        return buffer.getvalue()
