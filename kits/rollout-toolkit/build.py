"""Builds the Groundwork AI Rollout Toolkit: 7 Word files, 1 PowerPoint, a PDF copy of each,
a Read me first PDF, the house fonts, and one zip.

Run from the repository root:  python3 kits/rollout-toolkit/build.py
Needs python-docx, python-pptx, PyYAML, fonttools and brotli, plus LibreOffice (soffice) for the PDFs.

The wording comes from wording.md (the approved Claude Doc, exported as Markdown). To update the
toolkit, change wording.md, bump VERSION below and the footer in house.py, then run this again.
"""
import os
import re
import shutil
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from docx.shared import Cm, Pt  # noqa: E402

import house  # noqa: E402
from policy import make_policy  # noqa: E402
from slides import make_slides  # noqa: E402
from fonts import make_fonts  # noqa: E402

VERSION = '1'
NAME = 'Groundwork AI Rollout Toolkit'
ZIP_NAME = 'Groundwork-AI-Rollout-Toolkit.zip'
BUILD = os.path.join(HERE, 'build')
DIST = os.path.join(HERE, 'dist')

# Piece number -> file name (without extension), in the order the 30-day plan uses them.
FILES = {
    '1': '01 Start here - 30-day AI rollout plan',
    '2': '02 AI use policy template',
    '3': '03 Approved and not-approved uses list',
    '4': '04 Questions for vendors checklist',
    '5': '05 Team agreement template',
    '6': '06 Manager briefing script',
    '7': '07 Staff briefing slides',
    '8': '08 Staff questions and answers',
}
README = '00 Read me first'


def unescape(s):
    return re.sub(r'\\([\[\]\-\*_().!#+])', r'\1', s)


def sections(md):
    """Splits the wording into {key: (heading, [lines])}. Keys are piece numbers, or 'readme'."""
    out = {}
    current = None
    for line in md.split('\n'):
        m = re.match(r'^## (.+)$', line)
        if m:
            heading = m.group(1).strip()
            n = re.match(r'^(\d+)\.\s', heading)
            key = n.group(1) if n else ('readme' if heading.lower().startswith('read me first') else None)
            current = key
            if key:
                out[key] = (heading, [])
            continue
        if current:
            out[current][1].append(line)
    return out


def blocks(lines):
    """Groups lines into blocks separated by blank lines."""
    out, cur = [], []
    for line in lines:
        if line.strip() == '' or line.strip() == '---':
            if cur:
                out.append(cur)
            cur = []
        else:
            cur.append(line)
    if cur:
        out.append(cur)
    return out


def doc_title(heading):
    t = re.sub(r'^\d+\.\s*', '', heading)
    t = re.sub(r'\s*\([^)]*\)\s*$', '', t)
    return unescape(t)


def parse_table(block):
    rows = []
    for line in block:
        cells = [unescape(c.strip()) for c in line.strip().strip('|').split('|')]
        if all(re.match(r'^:?-+:?$', c) for c in cells if c):
            continue
        rows.append(cells)
    return rows[0], rows[1:]


QUOTE_END = re.compile(r'"(\s*\[[^\]]*\])?\s*$')


def say_style(p):
    """Words the manager says out loud: indented, with a calm blue bar on the left."""
    house.para_border(p, ('left',), house.hexcode('accent'), size=18, space=10)
    p.paragraph_format.left_indent = Cm(0.5) if p.paragraph_format.left_indent is None else p.paragraph_format.left_indent + Cm(0.5)



def render(doc, key, body):
    in_quote = False
    widths = {'3': [5.5, 5.6, 5.5], '4': [6.4, 6.0, 4.2]}.get(key)
    for block in blocks(body):
        first = unescape(block[0])
        text = unescape(' '.join(l.strip() for l in block))
        if first.startswith('|'):
            header, rows = parse_table(block)
            groups = [i for i, r in enumerate(rows) if r[0].startswith('**') and not any(r[1:])]
            t = house.table(doc, header, rows, widths=widths, group_rows=groups)
            if key == '4':
                for i, row in enumerate(t.rows[1:]):
                    if i not in groups:
                        row.height = Cm(1.25)
            continue
        if first.startswith('### '):
            doc.add_heading(first[4:].strip(), level=1)
            continue
        if text.startswith('**How to use this'):
            house.how_to_box(doc, text)
            continue
        if text.startswith('**Learn more:**'):
            p = house.add_inline(doc.add_paragraph(), text)
            p.paragraph_format.space_before = Pt(14)
            for r in p.runs:
                r.font.color.rgb = house.rgb('ink-soft')
            continue
        if key == 'readme' and re.fullmatch(r'\*\*[^*]+\*\*', text):
            if text.strip('*') != 'AI Rollout Toolkit':
                doc.add_heading(text.strip('*'), level=1)
            continue
        qa = re.match(r'^\*\*(\d+\.\s.+?)\*\*\s*(.*)$', text)
        if key == '8' and qa:
            doc.add_heading(qa.group(1), level=2)
            doc.add_paragraph(qa.group(2))
            continue
        starts_quote = key == '6' and text.startswith('"')
        quoted = in_quote or starts_quote
        if all(re.match(r'^\s*- ', l) for l in block):
            for l in block:
                item = unescape(re.sub(r'^\s*- ', '', l))
                box = re.match(r'^\[[ xX]\]\s*(.*)$', item)
                if box:
                    p = house.checkbox(doc, box.group(1))
                else:
                    p = house.add_inline(doc.add_paragraph(style='List Bullet'), item)
                if quoted:
                    say_style(p)
        elif all(re.match(r'^\s*\d+\.\s', l) for l in block):
            for l in block:
                m = re.match(r'^\s*(\d+)\.\s(.*)$', l)
                p = house.numbered(doc, int(m.group(1)), unescape(m.group(2)))
                if quoted:
                    say_style(p)
        else:
            p = house.add_inline(doc.add_paragraph(), text)
            if quoted:
                say_style(p)
        if key == '6':
            if starts_quote and not in_quote:
                in_quote = True
            if in_quote and QUOTE_END.search(text) and not (starts_quote and text.count('"') == 1):
                in_quote = False


def build_word(key, heading, body, path, footer=house.FOOTER):
    title = doc_title(heading)
    if key == 'readme':
        title = 'AI Rollout Toolkit: read me first'
    doc = house.new_document(title, footer=footer)
    doc.add_paragraph(title, style='Title')
    render(doc, key, body)
    doc.save(path)
    return path


def to_pdf(paths, outdir):
    env = dict(os.environ, HOME=os.path.join(BUILD, 'lo-profile'))
    for p in paths:
        filt = 'impress_pdf_Export' if p.endswith('.pptx') else 'writer_pdf_Export'
        opts = '{"UseTaggedPDF":{"type":"boolean","value":"true"},"ExportNotes":{"type":"boolean","value":"false"}}'
        subprocess.run(['soffice', '--headless', '--convert-to', 'pdf:' + filt + ':' + opts, '--outdir', outdir, p],
                       check=True, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        pdf = os.path.join(outdir, os.path.splitext(os.path.basename(p))[0] + '.pdf')
        if not os.path.exists(pdf):
            raise SystemExit('PDF not made for ' + p)


def main():
    with open(os.path.join(HERE, 'wording.md'), encoding='utf-8') as fh:
        secs = sections(fh.read())
    missing = [k for k in list(FILES) + ['readme'] if k not in secs]
    if missing:
        raise SystemExit('wording.md is missing pieces: ' + ', '.join(missing))

    shutil.rmtree(BUILD, ignore_errors=True)
    out = os.path.join(BUILD, NAME)
    os.makedirs(out)
    make_fonts(os.path.join(out, 'Fonts'), os.path.join(BUILD, 'lo-profile', '.fonts'))

    made = []
    for key, name in FILES.items():
        heading, body = secs[key]
        if key == '2':
            made.append(make_policy(os.path.join(out, name + '.docx'), footer=house.FOOTER))
        elif key == '7':
            made.append(make_slides(body, os.path.join(out, name + '.pptx')))
        else:
            made.append(build_word(key, heading, body, os.path.join(out, name + '.docx')))
    readme_docx = build_word('readme', *secs['readme'], os.path.join(BUILD, README + '.docx'))

    to_pdf(made + [readme_docx], out)

    os.makedirs(DIST, exist_ok=True)
    zpath = os.path.join(DIST, ZIP_NAME)
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(out):
            for f in sorted(files):
                full = os.path.join(root, f)
                z.write(full, os.path.relpath(full, BUILD))
    print('Built', os.path.relpath(zpath, house.ROOT))
    for f in sorted(os.listdir(out)):
        print('  ' + f)


if __name__ == '__main__':
    main()
