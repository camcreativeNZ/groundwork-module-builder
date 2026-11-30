"""Makes static Regular and Bold TrueType copies of the house fonts from the theme's variable fonts.

They go in the toolkit's Fonts folder (with their open licences), so buyers can install them and see
the files as designed, and are used by LibreOffice when it makes the PDFs.
"""
import os
import shutil

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

import house

ABOUT = """About these fonts

The toolkit files use two free fonts: Plus Jakarta Sans (headings) and Source Sans 3 (body text).
If they aren't on your computer, Word and PowerPoint use a similar font instead, and the files still work.

To see the files exactly as designed, install these fonts (double-click each .ttf file on a Mac or in
Windows), or change the fonts to your own house fonts.

Both fonts are shared under the SIL Open Font License. The licence files are in this folder.
"""


def _instance(src, family, weight, style_name):
    font = TTFont(src)
    if 'fvar' in font:
        font = instancer.instantiateVariableFont(font, {'wght': weight})
    name = font['name']
    for rec in list(name.names):
        if rec.nameID in (16, 17, 21, 22, 25):
            name.removeNames(nameID=rec.nameID)
    ps = family.replace(' ', '') + '-' + style_name
    for nid, val in ((1, family), (2, style_name), (3, ps), (4, family + ' ' + style_name), (6, ps)):
        name.setName(val, nid, 3, 1, 0x409)
        name.setName(val, nid, 1, 0, 0)
    bold = style_name == 'Bold'
    font['OS/2'].usWeightClass = weight
    fs = font['OS/2'].fsSelection & ~0b1100001  # clear italic, bold, regular
    font['OS/2'].fsSelection = fs | (0b100000 if bold else 0b1000000)
    font['head'].macStyle = 1 if bold else 0
    font.flavor = None
    return font


def make_fonts(outdir, *install_dirs):
    os.makedirs(outdir, exist_ok=True)
    fonts = house.THEME['fonts']
    made = []
    for role in ('heading', 'body'):
        f = fonts[role]
        src = os.path.join(house.THEME_DIR, f['file'])
        for weight, style in ((400, 'Regular'), (700, 'Bold')):
            path = os.path.join(outdir, f['family'].replace(' ', '') + '-' + style + '.ttf')
            _instance(src, f['family'], weight, style).save(path)
            made.append(path)
    for lic in fonts['licences']:
        shutil.copy(os.path.join(house.THEME_DIR, lic), outdir)
    with open(os.path.join(outdir, 'About these fonts.txt'), 'w', encoding='utf-8') as fh:
        fh.write(ABOUT)
    for d in install_dirs:
        os.makedirs(d, exist_ok=True)
        for p in made:
            shutil.copy(p, d)
    return made
