# Vẽ 7 hình minh hoạ cho thẻ game -> public/img/t_*.png  (chạy: python3 tools/art.py)
import pathlib, random
from playwright.sync_api import sync_playwright
IMG = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'img'
def im(n, x, y, w, rot=0):
    return f'<image href="{(IMG / n).as_uri()}" x="{x}" y="{y}" width="{w}" height="{w}" transform="rotate({rot} {x+w/2} {y+w/2})"/>'
def round_(n, x, y, w):
    return f'<image href="{(IMG / n).as_uri()}" x="{x}" y="{y}" width="{w}" height="{w}" style="clip-path:circle(48%)"/><circle cx="{x+w/2}" cy="{y+w/2}" r="{w*.48}" fill="none" stroke="#8e1420" stroke-width="3"/>'
def card(x, y, rot, face, suit, red):
    c = '#c8102e' if red else '#1d1d1d'
    return (f'<g transform="translate({x} {y}) rotate({rot})"><rect x="-30" y="-44" width="60" height="88" rx="8" fill="#fffdf6" stroke="#8a6a35" stroke-width="2"/>'
            f'<text x="-21" y="-22" font-size="22" font-weight="800" fill="{c}">{face}</text><text x="0" y="24" font-size="38" text-anchor="middle" fill="{c}">{suit}</text></g>')
def ball(x, y, r, n, col):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{col}" stroke="#fff3c4" stroke-width="3"/><circle cx="{x}" cy="{y}" r="{r*.62}" fill="#fffdf6"/><text x="{x}" y="{y+1}" font-size="{r*.72}" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="#8e1420">{n}</text>'
ticket = '<g transform="translate(128 108) rotate(-8)"><rect x="-70" y="-48" width="140" height="92" rx="9" fill="#ffd9a0" stroke="#8e1420" stroke-width="4"/>' + ''.join(
    f'<rect x="{-62+c*25}" y="{-40+r*27}" width="23" height="25" fill="{"#fffdf6" if (r+c)%2==0 else "#e8674a"}"/>' for r in range(3) for c in range(5)) + '<circle cx="-50" cy="-28" r="11" fill="none" stroke="#c8102e" stroke-width="4"/><circle cx="25" cy="-1" r="11" fill="none" stroke="#c8102e" stroke-width="4"/></g>'
def uno(x, rot, col, v):
    return f'<g transform="translate({x} 130) rotate({rot})"><rect x="-32" y="-48" width="64" height="96" rx="10" fill="{col}" stroke="#fff" stroke-width="5"/><ellipse rx="22" ry="34" fill="#fff" transform="rotate(25)"/><text y="2" font-size="36" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="{col}">{v}</text></g>'
ART = {
    'loto': ticket + ball(78, 168, 34, '08', '#c7382f') + ball(150, 182, 30, '26', '#e0ae35') + ball(196, 138, 27, '79', '#2f8f57'),
    'cangua': '<ellipse cx="128" cy="190" rx="78" ry="24" fill="#d6455d" stroke="#fff" stroke-width="5"/>' + im('p0.png', 48, 34, 170) + '<g transform="translate(58 178) rotate(-14)"><rect x="-22" y="-22" width="44" height="44" rx="9" fill="#fffdf6" stroke="#8a6a35" stroke-width="2"/>' + ''.join(f'<circle cx="{a}" cy="{b}" r="5" fill="#c62828"/>' for a, b in [(-10, -10), (10, -10), (0, 0), (-10, 10), (10, 10)]) + '</g>',
    'tienlen': card(72, 140, -30, '10', '♠', False) + card(100, 126, -12, 'J', '♥', True) + card(132, 122, 6, 'Q', '♣', False) + card(164, 130, 24, '2', '♥', True),
    'xidach': '<g transform="translate(128 126) scale(1.35) translate(-128 -126)">' + card(102, 126, -13, 'A', '♠', False) + card(150, 130, 13, 'K', '♦', True) + '</g>' + im('xu.png', 150, 160, 58),
    'baucua': round_('bc/ga.webp', 76, 28, 108) + round_('bc/cua.webp', 34, 118, 100) + round_('bc/ca.webp', 122, 118, 100),
    'mau': uno(82, -20, '#d32f2f', '7') + uno(126, -2, '#1565c0', '+2') + uno(172, 18, '#2e7d32', '⇄'),
    'oanquan': '<path d="M36 100Q36 76 70 76H186Q220 76 220 100V156Q220 182 186 182H70Q36 182 36 156Z" fill="#a9713f" stroke="#ffe29a" stroke-width="4"/>' + ''.join(
        f'<rect x="{66+i*42}" y="{86+j*46}" width="38" height="40" rx="8" fill="#f0d9a8"/>' for i in range(3) for j in range(2)) + ''.join(
        im(f'da{(i*3+j)%5}.png', 70+i*42+k*9, 92+j*46+k*7, 24) for i in range(3) for j in range(2) for k in range(2)) + im('quan0.png', 26, 104, 52) + im('quan1.png', 180, 104, 52),
}
def frame(body):
    petals = ''.join(f'<ellipse cy="-12" rx="9" ry="12" fill="#ffd23f" transform="rotate({72*i})"/>' for i in range(5))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" font-family="DejaVu Sans, sans-serif">'
            '<defs><radialGradient id="m" cx=".45" cy=".35"><stop offset="0" stop-color="#fff8dc"/><stop offset="1" stop-color="#f4c55f"/></radialGradient></defs>'
            '<circle cx="128" cy="128" r="122" fill="#8e1420"/><circle cx="128" cy="128" r="114" fill="url(#m)" stroke="#ffe29a" stroke-width="5"/>'
            '<circle cx="128" cy="128" r="101" fill="none" stroke="#b8862f" stroke-width="2" stroke-dasharray="2 9"/>'
            f'{body}<g transform="translate(40 46)">{petals}<circle r="7" fill="#e8791b"/></g><g transform="translate(218 208) scale(.75)">{petals}<circle r="7" fill="#e8791b"/></g></svg>')
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 256, 'height': 256})
    tmp = IMG / '_art.html'
    for k, body in ART.items():
        tmp.write_text('<meta charset="utf-8"><body style="margin:0">' + frame(body))
        pg.goto(tmp.as_uri()); pg.wait_for_load_state('networkidle')
        pg.screenshot(path=str(IMG / f't_{k}.png'), omit_background=True)
    tmp.unlink(); br.close()
print('OK')
