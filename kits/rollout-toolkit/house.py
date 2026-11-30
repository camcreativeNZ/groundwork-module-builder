"""House style for Groundwork Word documents: fonts, colours (read from the theme) and small helpers.

Used by the AI Rollout Toolkit build (build.py) and by the G6 policy template script.
"""
import os
import re

import yaml
from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
THEME_DIR = os.path.join(ROOT, 'themes', 'groundwork')

with open(os.path.join(THEME_DIR, 'theme.yaml'), encoding='utf-8') as fh:
    THEME = yaml.safe_load(fh)

HEAD = THEME['fonts']['heading']['family']
BODY = THEME['fonts']['body']['family']
COLOURS = THEME['light']


def hexcode(name):
    return COLOURS[name].lstrip('#').upper()


def rgb(name):
    return RGBColor.from_string(hexcode(name))


FOOTER = 'From the Groundwork AI Rollout Toolkit. Version 1, December 2026. A starting point, not legal advice.'


def new_document(title, footer=None):
    """A Word document with the house styles set up. footer=None leaves the footer empty."""
    doc = Document()
    for s in doc.sections:
        s.top_margin = s.bottom_margin = Cm(2)
        s.left_margin = s.right_margin = Cm(2.2)
        s.footer_distance = Cm(1)

    normal = doc.styles['Normal']
    normal.font.name = BODY
    normal.font.size = Pt(11)
    normal.font.color.rgb = rgb('ink')
    normal.paragraph_format.space_after = Pt(6)
    _east_asia_font(normal, BODY)
    for name, size, colour in (('Title', 24, 'ink'), ('Heading 1', 15, 'accent'), ('Heading 2', 12, 'ink')):
        st = doc.styles[name]
        st.font.name = HEAD
        _east_asia_font(st, HEAD)
        st.font.size = Pt(size)
        st.font.bold = True
        st.font.color.rgb = rgb(colour)
        st.paragraph_format.space_before = Pt(12 if name != 'Title' else 0)
        st.paragraph_format.space_after = Pt(4)
        st.paragraph_format.keep_with_next = True
        # The built-in Title style has a bottom border in a theme colour; remove it.
        ppr = st.element.get_or_add_pPr()
        for b in ppr.findall(qn('w:pBdr')):
            ppr.remove(b)
    note = doc.styles.add_style('Template note', WD_STYLE_TYPE.PARAGRAPH)
    note.base_style = normal
    note.font.italic = True
    note.font.color.rgb = rgb('ink-soft')
    for name in ('List Bullet', 'List Number'):
        doc.styles[name].paragraph_format.space_after = Pt(3)

    doc.core_properties.title = title
    doc.core_properties.author = 'Groundwork AI Training'
    doc.core_properties.language = 'en-NZ'
    _document_language(doc, 'en-NZ')

    if footer:
        fp = doc.sections[0].footer.paragraphs[0]
        r = fp.add_run(footer + '  Page ')
        _footer_run(r)
        _page_field(fp)
    return doc


def _east_asia_font(style, family):
    rpr = style.element.get_or_add_rPr()
    fonts = rpr.find(qn('w:rFonts'))
    if fonts is None:
        fonts = OxmlElement('w:rFonts')
        rpr.append(fonts)
    for k in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
        fonts.set(qn(k), family)
    for k in ('w:asciiTheme', 'w:hAnsiTheme', 'w:cstheme', 'w:eastAsiaTheme'):
        if fonts.get(qn(k)) is not None:
            del fonts.attrib[qn(k)]


def _document_language(doc, lang):
    rpr = doc.styles.element.find(qn('w:docDefaults')).find(qn('w:rPrDefault')).find(qn('w:rPr'))
    el = rpr.find(qn('w:lang'))
    if el is None:
        el = OxmlElement('w:lang')
        rpr.append(el)
    el.set(qn('w:val'), lang)


def _footer_run(r):
    r.font.size = Pt(9)
    r.font.color.rgb = rgb('ink-soft')


def _page_field(p):
    r = p.add_run()
    _footer_run(r)
    for kind, text in (('begin', None), (None, ' PAGE '), ('separate', None), (None, '1'), ('end', None)):
        if kind:
            el = OxmlElement('w:fldChar')
            el.set(qn('w:fldCharType'), kind)
        elif text == '1':
            el = OxmlElement('w:t')
            el.text = '1'
        else:
            el = OxmlElement('w:instrText')
            el.set(qn('xml:space'), 'preserve')
            el.text = text
        r._r.append(el)


def shade(el_pr, fill):
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), fill)
    el_pr.append(shd)


def para_border(p, sides, colour, size=8, space=4):
    ppr = p._p.get_or_add_pPr()
    bdr = OxmlElement('w:pBdr')
    for side in sides:
        b = OxmlElement('w:' + side)
        b.set(qn('w:val'), 'single')
        b.set(qn('w:sz'), str(size))
        b.set(qn('w:space'), str(space))
        b.set(qn('w:color'), colour)
        bdr.append(b)
    ppr.append(bdr)


def add_inline(p, text, bold=False):
    """Adds text to a paragraph, turning **bold** into bold runs."""
    for i, part in enumerate(re.split(r'\*\*', text)):
        if part:
            r = p.add_run(part)
            if bold or i % 2 == 1:
                r.bold = True
    return p


def how_to_box(doc, text):
    """The grey 'How to use this' box under each title."""
    p = doc.add_paragraph()
    add_inline(p, text)
    ppr = p._p.get_or_add_pPr()
    para_border(p, ('top', 'left', 'bottom', 'right'), hexcode('line'), size=6, space=6)
    shade(ppr, hexcode('surface-2'))
    p.paragraph_format.left_indent = Cm(0.2)
    p.paragraph_format.right_indent = Cm(0.2)
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(12)
    return p


def numbered(doc, n, text):
    """A numbered line that always starts from the number given (Word lists carry on between lists)."""
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.9)
    p.paragraph_format.first_line_indent = Cm(-0.6)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.tab_stops.add_tab_stop(Cm(0.9))
    p.add_run(str(n) + '.\t')
    return add_inline(p, text)


def checkbox(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.9)
    p.paragraph_format.first_line_indent = Cm(-0.7)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.tab_stops.add_tab_stop(Cm(0.9))
    box = p.add_run('☐\t')
    box.font.size = Pt(13)
    box.font.color.rgb = rgb('accent')
    return add_inline(p, text)


def table(doc, header, rows, widths=None, group_rows=()):
    """A table with a coloured header row that repeats on each page.
    group_rows: indexes of rows that are section labels (shown across the whole row)."""
    t = doc.add_table(rows=1, cols=len(header))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    _table_borders(t, hexcode('line'))
    hdr = t.rows[0]
    trpr = hdr._tr.get_or_add_trPr()
    rep = OxmlElement('w:tblHeader')
    rep.set(qn('w:val'), 'true')
    trpr.append(rep)
    for cell, text in zip(hdr.cells, header):
        cell.text = ''
        r = cell.paragraphs[0].add_run(text)
        r.bold = True
        r.font.name = HEAD
        r.font.color.rgb = rgb('accent-ink')
        shade(cell._tc.get_or_add_tcPr(), hexcode('accent'))
    for i, row in enumerate(rows):
        cells = t.add_row().cells
        if i in group_rows:
            merged = cells[0].merge(cells[-1])
            merged.text = ''
            add_inline(merged.paragraphs[0], row[0].replace('**', ''), bold=True)
            shade(merged._tc.get_or_add_tcPr(), hexcode('accent-soft'))
            continue
        for cell, text in zip(cells, row):
            cell.text = ''
            add_inline(cell.paragraphs[0], text)
    for row in t.rows:
        row.cantSplit = True
        tr = row._tr.get_or_add_trPr()
        cs = OxmlElement('w:cantSplit')
        tr.append(cs)
        for cell in row.cells:
            for p in cell.paragraphs:
                p.paragraph_format.space_after = Pt(2)
                p.paragraph_format.space_before = Pt(2)
    if widths:
        t.autofit = False
        for col, w in zip(t._tbl.tblGrid.findall(qn('w:gridCol')), widths):
            col.set(qn('w:w'), str(int(Cm(w).twips)))
        for row in t.rows:
            for cell, w in zip(row.cells, widths):
                cell.width = Cm(w)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t


def _table_borders(t, colour):
    tblpr = t._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for side in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        b = OxmlElement('w:' + side)
        b.set(qn('w:val'), 'single')
        b.set(qn('w:sz'), '6')
        b.set(qn('w:space'), '0')
        b.set(qn('w:color'), colour)
        borders.append(b)
    tblpr.append(borders)


def page_break(doc):
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
