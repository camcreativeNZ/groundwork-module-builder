"""Makes the staff briefing slides (piece 7) from the slide table in wording.md.

Ten 16:9 slides in the house style: real slide titles (so screen readers can move between slides),
large text, speaker notes, a logo space on slide 1, and no pictures or product names.
"""
import re

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

import house

W, H = Inches(13.333), Inches(7.5)
LEFT = Inches(0.9)
WIDTH = W - 2 * LEFT


def colour(name):
    return RGBColor.from_string(house.hexcode(name))


def unescape(s):
    return re.sub(r'\\([\[\]\-\*_().!#+])', r'\1', s)


def slide_rows(body):
    rows = []
    for line in body:
        if not line.startswith('|'):
            continue
        cells = [unescape(c.strip()) for c in line.strip().strip('|').split('|')]
        if all(re.match(r'^:?-+:?$', c) for c in cells if c) or cells[0] == 'Slide':
            continue
        title = re.sub(r'^\*\*\d+\.\s*(.+?)\*\*$', r'\1', cells[0])
        rows.append((title, cells[1], cells[2]))
    return rows


def points(text):
    """Splits 'On the slide' text into one line per sentence. Numbered steps stay numbered."""
    if re.match(r'^1\.\s', text):
        return [p.strip() for p in re.split(r'\s(?=\d\.\s)', text)], False
    parts = re.split(r'(?<=[.?])\s+(?=[A-Z\[])', text)
    return [p.strip() for p in parts if p.strip()], True


def style_runs(par, font, size, rgb, bold=False):
    for r in par.runs:
        r.font.name = font
        r.font.size = Pt(size)
        r.font.bold = bold
        r.font.color.rgb = rgb


def no_bullet(par):
    ppr = par._p.get_or_add_pPr()
    ppr.set('marL', '0')
    ppr.set('indent', '0')
    ppr.insert(0, ppr.makeelement(qn('a:buNone'), {}))


def set_theme_fonts(prs):
    """New text the buyer adds uses the house fonts too."""
    theme = prs.slide_master.part.part_related_by(RT.THEME)
    xml = theme.blob.decode('utf-8')
    xml = re.sub(r'(<a:majorFont>\s*<a:latin typeface=")[^"]*', r'\g<1>' + house.HEAD, xml)
    xml = re.sub(r'(<a:minorFont>\s*<a:latin typeface=")[^"]*', r'\g<1>' + house.BODY, xml)
    theme._blob = xml.encode('utf-8')


def add_slide_number(slide, n):
    tb = slide.shapes.add_textbox(W - LEFT - Inches(1), H - Inches(0.7), Inches(1), Inches(0.4))
    tb.name = 'Slide number'
    p = tb.text_frame.paragraphs[0]
    p.alignment = PP_ALIGN.RIGHT
    r = p.add_run()
    r.text = str(n)
    r.font.name = house.BODY
    r.font.size = Pt(12)
    r.font.color.rgb = colour('ink-soft')


def accent_bar(slide, top):
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, LEFT, top, Inches(1.1), Inches(0.09))
    bar.name = 'Decoration'
    bar.fill.solid()
    bar.fill.fore_color.rgb = colour('accent')
    bar.line.fill.background()
    # Mark as decorative so screen readers skip it.
    cnv = bar._element.nvSpPr.cNvPr
    cnv.set('descr', '')
    ext_lst = cnv.makeelement(qn('a:extLst'), {})
    ext = ext_lst.makeelement(qn('a:ext'), {'uri': '{C183D7F6-B498-43B3-948B-1728B52AA6E4}'})
    deco = ext.makeelement('{http://schemas.microsoft.com/office/drawing/2017/decorative}decorative', {'val': '1'})
    ext.append(deco)
    ext_lst.append(ext)
    cnv.append(ext_lst)


def make_slides(body, path):
    prs = Presentation()
    prs.slide_width, prs.slide_height = W, H
    set_theme_fonts(prs)
    prs.core_properties.title = 'Using AI tools at work: staff briefing'
    prs.core_properties.author = 'Groundwork AI Training'
    prs.core_properties.language = 'en-NZ'
    ink, accent = colour('ink'), colour('accent')

    for i, (title, on_slide, notes) in enumerate(slide_rows(body), start=1):
        if i == 1:
            slide = prs.slides.add_slide(prs.slide_layouts[0])
            main, sub = re.match(r'^(.*?\])\.\s*(\[Logo space\])\s*(.*)$', on_slide).group(1, 3)
            t = slide.shapes.title
            t.left, t.top, t.width, t.height = LEFT, Inches(2.6), Inches(8.6), Inches(1.9)
            t.text = main
            t.text_frame.vertical_anchor = MSO_ANCHOR.BOTTOM
            t.text_frame.word_wrap = True
            for p in t.text_frame.paragraphs:
                p.alignment = PP_ALIGN.LEFT
                style_runs(p, house.HEAD, 48, ink, bold=True)
            accent_bar(slide, Inches(4.75))
            s = slide.placeholders[1]
            s.left, s.top, s.width, s.height = LEFT, Inches(5.0), Inches(8.6), Inches(0.8)
            s.text = sub
            for p in s.text_frame.paragraphs:
                p.alignment = PP_ALIGN.LEFT
                style_runs(p, house.BODY, 24, colour('ink-soft'))
            logo = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, W - LEFT - Inches(3), Inches(0.8), Inches(3), Inches(1.5))
            logo.name = 'Logo space'
            logo.fill.background()
            logo.line.color.rgb = colour('ink-soft')
            logo.line.dash_style = MSO_LINE_DASH_STYLE.DASH
            logo.line.width = Pt(1.25)
            logo.text_frame.text = '[Your logo]'
            lp = logo.text_frame.paragraphs[0]
            lp.alignment = PP_ALIGN.CENTER
            style_runs(lp, house.BODY, 18, colour('ink-soft'))
        else:
            slide = prs.slides.add_slide(prs.slide_layouts[1])
            t = slide.shapes.title
            t.left, t.top, t.width, t.height = LEFT, Inches(0.6), WIDTH, Inches(1.2)
            t.text = title
            t.text_frame.vertical_anchor = MSO_ANCHOR.BOTTOM
            for p in t.text_frame.paragraphs:
                p.alignment = PP_ALIGN.LEFT
                style_runs(p, house.HEAD, 40, ink, bold=True)
            accent_bar(slide, Inches(1.95))
            b = slide.placeholders[1]
            b.left, b.top, b.width, b.height = LEFT, Inches(2.4), WIDTH, Inches(4.3)
            items, bulleted = points(on_slide)
            tf = b.text_frame
            tf.word_wrap = True
            for j, item in enumerate(items):
                p = tf.paragraphs[0] if j == 0 else tf.add_paragraph()
                p.text = item
                p.space_after = Pt(14)
                if not bulleted:
                    no_bullet(p)
                style_runs(p, house.BODY, 30, ink)
            add_slide_number(slide, i)
        slide.notes_slide.notes_text_frame.text = notes
    prs.save(path)
    return path
