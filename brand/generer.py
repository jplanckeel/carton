"""Produit le logo Sacajou dans tous ses formats.

    pip install fonttools pillow playwright
    python3 brand/generer.py            # utilise Chrome pour les PNG
"""
import pathlib, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONT = ROOT / 'api/src/share/fonts/Gabarito-800.ttf'
VIOLET, JAUNE, ENCRE, BLANC = '#35246B', '#FFC93C', '#1C1433', '#FFFFFF'
CORAIL, TURQUOISE = '#FF8A6B', '#5FD0C5'

PAWN = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H3.7c1-6.9 2.6-11.4 5.6-13.1A4.2 4.2 0 0 1 12 1.5z'
HALF = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H12z'

def pawn(x, y, scale, fill, turn=0):
    """Un pion, posé sur (x, y)."""
    return (f'<g transform="translate({x} {y}) rotate({turn}) scale({scale}) translate(-12 -22)">'
            f'<path d="{PAWN}" fill="{fill}"/><path d="{HALF}" fill="#1C0E3B" opacity=".13"/></g>')

def mark(bag=VIOLET, middle=BLANC):
    """Trois pions qui dépassent d'un sac, dans un carré de 512."""
    return (f'<path d="M150 260V166a106 106 0 0 1 212 0V260" fill="none" stroke="{bag}" stroke-width="28"/>'
            + pawn(172, 306, 8.8, CORAIL, -12) + pawn(340, 306, 8.8, TURQUOISE, 12) + pawn(256, 300, 10.4, middle)
            + f'<path d="M66 246H446L420 428a36 36 0 0 1-36 32H128a36 36 0 0 1-36-32z" fill="{bag}"/>'
            + '<path d="M66 246H446L440 286H72z" fill="#1C0E3B" opacity=".24"/>')

def small(bag=VIOLET, middle=BLANC):
    """La version des toutes petites tailles : un seul pion, plus haut que l'anse."""
    return (f'<path d="M116 260V206a140 126 0 0 1 280 0V260" fill="none" stroke="{bag}" stroke-width="44"/>'
            + pawn(256, 340, 15, middle)
            + f'<path d="M50 236H462L434 426a42 42 0 0 1-42 38H120a42 42 0 0 1-42-38z" fill="{bag}"/>')

def square(radius=0, scale=.84, bg=JAUNE, drawing=None):
    off = 256 * (1 - scale)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Sacajou</title>'
            f'<rect width="512" height="512" rx="{radius}" fill="{bg}"/>'
            f'<g transform="translate({off:.1f} {off:.1f}) scale({scale})">{drawing or mark()}</g></svg>')

def word(text, size, x, y, fill):
    font = TTFont(FONT); cmap = font.getBestCmap(); glyphs = font.getGlyphSet(); k = size / font['head'].unitsPerEm
    out, pen_x = [], 0
    for ch in text:
        name = cmap[ord(ch)]; pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.0f}'); glyphs[name].draw(pen)
        out.append(f'<path transform="translate({pen_x} 0)" d="{pen.getCommands()}"/>'); pen_x += glyphs[name].width - 14
    return f'<g transform="translate({x} {y}) scale({k:.4f} -{k:.4f})" fill="{fill}">{"".join(out)}</g>', pen_x * k

def alone(drawing):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="46 42 420 424"><title>Sacajou</title>{drawing}</svg>'

def moving(drawing):
    """Le sac de l'intro : chaque pion est dans un groupe à part, que web/src/intro.css fait sortir."""
    return alone(drawing.replace('<g transform', '<g class="pawn"><g transform').replace('</g>', '</g></g>')
                 ).replace('<title>Sacajou</title>', '').replace('<svg ', '<svg aria-hidden="true" ')

def lockup(fill, drawing):
    w, width = word('Sacajou', 290, 500, 404, fill)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="46 42 {474 + width:.0f} 448"><title>Sacajou</title>{drawing}{w}</svg>'

def main():
    pub, brand = ROOT / 'web/public', ROOT / 'brand'
    (pub / 'icons').mkdir(parents=True, exist_ok=True)
    day, night = mark(VIOLET, JAUNE), mark(JAUNE, BLANC)
    for name, svg in {
        'icone': square(116), 'icone-petite': square(116, .88, drawing=small()),
        'logo': lockup(VIOLET, day), 'logo-nuit': lockup(BLANC, night),
        'sac': alone(day), 'sac-nuit': alone(night),
    }.items():
        (brand / f'sacajou-{name}.svg').write_text(svg)
    (pub / 'favicon.svg').write_text(square(116, .88, drawing=small()))
    (ROOT / 'web/src/intro.svg').write_text(moving(night))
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
        png(square(0, .72), 512, 512, pub / 'icons/maskable-512.png')
        w, width = word('Sacajou', 172, 560, 300, BLANC)
        s1, _ = word('Qui vient, à quoi on joue', 50, 566, 392, '#D8D0EC'); s2, _ = word('et qui ramène quoi', 50, 566, 454, '#D8D0EC')
        png(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="{VIOLET}"/><g transform="translate(36 54)">{night}</g>{w}{s1}{s2}</svg>', 1200, 630, pub / 'icons/apercu.png')
        b.close()

if __name__ == '__main__':
    main()
