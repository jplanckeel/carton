"""Produit le logo Carton dans tous ses formats.

    pip install fonttools pillow playwright
    python3 brand/generer.py            # utilise Chrome pour les PNG
"""
import pathlib, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONT = ROOT / 'api/src/share/fonts/Gabarito-800.ttf'
VIOLET, JAUNE, ENCRE, BLANC = '#35246B', '#FFC93C', '#1C1433', '#FFFFFF'

PAWN = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H3.7c1-6.9 2.6-11.4 5.6-13.1A4.2 4.2 0 0 1 12 1.5z'
HALF = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H12z'

def mark(pawn=BLANC):
    """Un pion qui sort d'un carton ouvert, dans un carré de 512."""
    return f'''<path d="M70 214L150 176 256 214 176 256z" fill="#E2A81C"/><path d="M442 214L362 176 256 214 336 256z" fill="#E2A81C"/>
<g transform="translate(148 52) scale(9)"><path d="{PAWN}" fill="{pawn}"/><path d="{HALF}" fill="#1C0E3B" opacity=".13"/></g>
<path d="M104 250H408V430a22 22 0 0 1-22 22H126a22 22 0 0 1-22-22z" fill="{JAUNE}"/><path d="M256 250H408V430a22 22 0 0 1-22 22H256z" fill="#1C0E3B" opacity=".12"/>
<path d="M104 250L52 306H208L256 250z" fill="#FFDB7A"/><path d="M408 250L460 306H304L256 250z" fill="#F2BC2E"/>'''

def square(radius=0, scale=1.0, bg=VIOLET):
    off = 256 * (1 - scale)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Carton</title>'
            f'<rect width="512" height="512" rx="{radius}" fill="{bg}"/><g transform="translate({off} {off}) scale({scale})">{mark()}</g></svg>')

def word(text, size, x, y, fill):
    font = TTFont(FONT); cmap = font.getBestCmap(); glyphs = font.getGlyphSet(); k = size / font['head'].unitsPerEm
    out, pen_x = [], 0
    for ch in text:
        name = cmap[ord(ch)]; pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.0f}'); glyphs[name].draw(pen)
        out.append(f'<path transform="translate({pen_x} 0)" d="{pen.getCommands()}"/>'); pen_x += glyphs[name].width - 14
    return f'<g transform="translate({x} {y}) scale({k:.4f} -{k:.4f})" fill="{fill}">{"".join(out)}</g>', pen_x * k

def lockup(fill, pawn):
    w, width = word('Carton', 290, 496, 420, fill)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 40 {470 + width:.0f} 424"><title>Carton</title>{mark(pawn)}{w}</svg>'

def main():
    pub, brand = ROOT / 'web/public', ROOT / 'brand'
    (pub / 'icons').mkdir(parents=True, exist_ok=True)
    (brand / 'carton-icone.svg').write_text(square(116))
    (brand / 'carton-logo.svg').write_text(lockup(VIOLET, VIOLET))
    (brand / 'carton-logo-nuit.svg').write_text(lockup(BLANC, BLANC))
    (pub / 'favicon.svg').write_text(square(116, 1.08))
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=sys.argv[1] if len(sys.argv) > 1 else None, channel=None if len(sys.argv) > 1 else 'chrome')
        def png(svg, w, h, path, clear=False):
            page = b.new_page(viewport={'width': w, 'height': h})
            page.set_content(f'<style>body{{margin:0}}svg{{display:block;width:{w}px;height:{h}px}}</style>{svg}')
            page.screenshot(path=str(path), omit_background=clear); page.close()
        png(square(), 180, 180, pub / 'icons/apple-touch-icon.png')
        png(square(116), 192, 192, pub / 'icons/icon-192.png', True)
        png(square(116), 512, 512, pub / 'icons/icon-512.png', True)
        png(square(0, .74), 512, 512, pub / 'icons/maskable-512.png')
        w, width = word('Carton', 196, 566, 300, BLANC)
        s1, _ = word('Qui vient, à quoi on joue', 50, 572, 392, '#D8D0EC'); s2, _ = word('et qui ramène quoi', 50, 572, 454, '#D8D0EC')
        png(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="{VIOLET}"/><g transform="translate(44 60)">{mark()}</g>{w}{s1}{s2}</svg>', 1200, 630, pub / 'icons/apercu.png')
        b.close()

if __name__ == '__main__':
    main()
