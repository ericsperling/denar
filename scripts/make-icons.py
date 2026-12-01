# Erzeugt die App-Icons (PNG) für Home-Bildschirm und Manifest.
# Aufruf: python scripts/make-icons.py   (einmalig; Ergebnis liegt in public/)
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = 'node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff'
INK = (10, 10, 11)
GOLD = (200, 173, 127)
S = 1024  # groß zeichnen, dann verkleinern = glatte Kanten


def master(ring_scale: float) -> Image.Image:
    img = Image.new('RGB', (S, S), INK)
    # dezenter Lichtschein in der Mitte
    glow = Image.new('L', (S, S), 0)
    ImageDraw.Draw(glow).ellipse((S * 0.18, S * 0.12, S * 0.82, S * 0.76), fill=38)
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.12))
    img.paste((32, 29, 24), mask=glow)
    d = ImageDraw.Draw(img)
    # feiner Goldring
    r = S * ring_scale / 2
    c = S / 2
    d.ellipse((c - r, c - r, c + r, c + r), outline=GOLD, width=int(S * 0.008))
    # „D" in Cormorant Garamond, optisch zentriert
    font = ImageFont.truetype(FONT, int(S * 0.56 * ring_scale / 0.78))
    l, t, rr, b = d.textbbox((0, 0), 'D', font=font)
    d.text((c - (l + rr) / 2, c - (t + b) / 2 - S * 0.005), 'D', font=font, fill=GOLD)
    return img


normal = master(0.78)  # normales Icon
maskable = master(0.62)  # Android „maskable": Inhalt in der sicheren Mitte
for size, name in [(192, 'icon-192.png'), (512, 'icon-512.png'), (180, 'apple-touch-icon.png')]:
    normal.resize((size, size), Image.LANCZOS).save(f'public/{name}', optimize=True)
maskable.resize((512, 512), Image.LANCZOS).save('public/icon-maskable-512.png', optimize=True)
print('ok')
