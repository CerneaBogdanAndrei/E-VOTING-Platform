"""Desenează iconițele aplicației: urna de vot cu buletinul bifat, pe albastrul aplicației.

Rulare (din apps/mobile, cu Python 3 și Pillow):  python scripts/iconite.py
Scrie în assets/: icon.png (iconița completă), android-icon-*.png (iconița adaptivă de Android:
fundal, desen, varianta monocromă pentru temele Android 13+), logo.png (în aplicație), splash-icon.png
și favicon.png. Totul se desenează de 4 ori mai mare și se micșorează, ca marginile să fie netede.
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ASSETS = Path(__file__).resolve().parent.parent / "assets"
SS = 4  # supraeșantionare

BLUE_TOP = (61, 111, 245)  # colțul din stânga-sus al fundalului
BLUE_BOTTOM = (31, 64, 184)  # colțul din dreapta-jos
ACCENT = (43, 89, 232)  # colors.accent din aplicație
SLOT = (20, 42, 128)
WHITE = (255, 255, 255)


def gradient(size: int) -> Image.Image:
    """Fundalul: albastru în diagonală, de la stânga-sus la dreapta-jos."""
    small = Image.new("RGB", (256, 256))
    px = small.load()
    for y in range(256):
        for x in range(256):
            t = (x + y) / 510
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(BLUE_TOP, BLUE_BOTTOM))
    return small.resize((size, size), Image.BICUBIC)


def glyph_masks(size: int, scale: float, dy: float = 0.0):
    """
    Măștile desenului, într-un pătrat de latură `scale * size`, centrat (`dy`: deplasare în jos).
    Urna: un dreptunghi rotunjit lat; fanta: o bandă închisă pe muchia de sus; buletinul iese din fantă,
    cu bifa pe el. Întoarce (urna, buletinul, fanta de sus, fanta de jos, bifa).
    """
    g = scale * size
    ox = (size - g) / 2
    oy = (size - g) / 2 + dy * size

    def box(x0, y0, x1, y1):
        return [ox + x0 * g, oy + y0 * g, ox + x1 * g, oy + y1 * g]

    def mask():
        return Image.new("L", (size, size), 0)

    urn, paper, slot_top, slot_bottom, check = mask(), mask(), mask(), mask(), mask()
    ImageDraw.Draw(urn).rounded_rectangle(box(0.0, 0.56, 1.0, 1.0), radius=0.09 * g, fill=255)
    ImageDraw.Draw(paper).rounded_rectangle(box(0.25, 0.0, 0.75, 0.665), radius=0.05 * g, fill=255)
    # în jurul buletinului, urna se decupează puțin: buletinul se vede separat de capac
    gap = Image.new("L", (size, size), 0)
    ImageDraw.Draw(gap).rounded_rectangle(box(0.25 - 0.035, -0.1, 0.75 + 0.035, 0.70), radius=0.04 * g, fill=255)
    urn.paste(0, mask=gap)
    slot = box(0.13, 0.63, 0.87, 0.70)
    ImageDraw.Draw(slot_top).rounded_rectangle(slot, radius=0.035 * g, fill=255)
    ImageDraw.Draw(slot_bottom).rounded_rectangle(slot, radius=0.035 * g, fill=255)
    # peste buletin se desenează doar jumătatea de jos a fantei: buletinul intră în ea
    ImageDraw.Draw(slot_bottom).rectangle([0, 0, size, oy + 0.665 * g], fill=0)
    pts = [(0.37, 0.34), (0.47, 0.44), (0.645, 0.225)]
    w = round(0.078 * g)
    d = ImageDraw.Draw(check)
    d.line([(ox + x * g, oy + y * g) for x, y in pts], fill=255, width=w, joint="curve")
    for x, y in (pts[0], pts[-1]):
        cx, cy = ox + x * g, oy + y * g
        d.ellipse([cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2], fill=255)
    return urn, paper, slot_top, slot_bottom, check


def draw_glyph(base: Image.Image, scale: float, shadow: bool = True, dy: float = 0.0) -> Image.Image:
    size = base.size[0]
    urn, paper, slot_top, slot_bottom, check = glyph_masks(size, scale, dy)
    out = base.convert("RGBA")
    if shadow:
        silhouette = ImageChops.lighter(urn, paper)
        offset = Image.new("L", (size, size), 0)
        offset.paste(silhouette, (0, round(0.012 * size)))
        blur = offset.filter(ImageFilter.GaussianBlur(0.018 * size))
        shade = Image.new("RGBA", (size, size), (10, 20, 70, 0))
        shade.putalpha(blur.point(lambda a: round(a * 0.35)))
        out = Image.alpha_composite(out, shade)
    for m, color in ((urn, WHITE), (slot_top, SLOT), (paper, WHITE), (slot_bottom, SLOT), (check, ACCENT)):
        layer = Image.new("RGBA", (size, size), color + (255,))
        layer.putalpha(m)
        out = Image.alpha_composite(out, layer)
    return out


def monochrome(size: int, scale: float) -> Image.Image:
    """Varianta pentru temele Android: doar forma (alb pe transparent), cu fanta și bifa decupate."""
    urn, paper, slot, _, check = glyph_masks(size, scale)
    # fanta se decupează din urnă; buletinul stă în ea, întreg, cu bifa decupată
    shape = ImageChops.lighter(ImageChops.subtract(urn, slot), paper)
    shape = ImageChops.subtract(shape, check)
    out = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    out.putalpha(shape)
    return out


def rounded(img: Image.Image, radius: float) -> Image.Image:
    """Colțuri rotunjite (pătratul cu iconița, pentru logo, favicon și ecranul de pornire)."""
    size = img.size[0]
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius * size, fill=255)
    out = img.convert("RGBA")
    out.putalpha(ImageChops.multiply(out.getchannel("A"), m))
    return out


def save(img: Image.Image, name: str, size: int, mode: str = "RGBA") -> None:
    img.resize((size, size), Image.LANCZOS).convert(mode).save(ASSETS / name, optimize=True)
    print(f"{name}: {size}x{size}")


def main() -> None:
    big = 1024 * SS
    full = draw_glyph(gradient(big), scale=0.60, dy=0.005)
    save(full, "icon.png", 1024, "RGB")
    # iconița adaptivă: Android decupează un cerc sau un pătrat rotunjit din 108 dp; zona sigură e cercul
    # din mijloc, de 66 dp, deci desenul ocupă mai puțin decât în icon.png
    save(gradient(big), "android-icon-background.png", 1024, "RGB")
    save(draw_glyph(Image.new("RGBA", (big, big), (0, 0, 0, 0)), scale=0.44), "android-icon-foreground.png", 1024)
    save(monochrome(big, scale=0.44), "android-icon-monochrome.png", 1024)
    tile = rounded(full, 0.225)
    save(tile, "logo.png", 512)
    save(tile, "splash-icon.png", 1024)
    save(tile, "favicon.png", 48)


if __name__ == "__main__":
    main()
