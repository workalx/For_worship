"""Генерує іконки PWA і розширення зі скляної 3D-іконки (scripts/icon-source.png).

icon-source.png — вже вирізана іконка на прозорому фоні.
  * icon-192 / icon-512 / extension: лише іконка, прозорий фон (так її показують
    Windows/macOS/Chrome після встановлення).
  * icon-maskable-512 / apple-touch-icon: Android обрізає maskable під свою форму,
    а iOS не підтримує прозорість, тому тут іконка лежить на світло-сірому фоні.

Запуск:  python scripts/make-icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = Image.open(ROOT / 'scripts' / 'icon-source.png').convert('RGBA')
BG_TOP, BG_BOTTOM = (200, 203, 210), (178, 182, 190)


def fit(size, fill):
    """Іконка, вписана в квадрат size так, що займає частку fill по ширині/висоті."""
    w, h = SRC.size
    k = size * fill / max(w, h)
    return SRC.resize((round(w * k), round(h * k)), Image.LANCZOS)


def transparent(size, fill=0.96):
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ic = fit(size, fill)
    canvas.alpha_composite(ic, ((size - ic.width) // 2, (size - ic.height) // 2))
    return canvas


def on_background(size, fill):
    canvas = Image.new('RGBA', (size, size))
    d = ImageDraw.Draw(canvas)
    for y in range(size):
        t = y / (size - 1)
        d.line([(0, y), (size, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(BG_TOP, BG_BOTTOM)))
    ic = fit(size, fill)
    pos = ((size - ic.width) // 2, (size - ic.height) // 2)
    # м'яка тінь під склом, як на студійному фото
    shadow = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    a = ic.getchannel('A').point(lambda v: v * 0.35)
    shadow.paste((40, 44, 60, 255), (pos[0], pos[1] + size // 40), a)
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(size / 40)))
    canvas.alpha_composite(ic, pos)
    return canvas.convert('RGB')


pub = ROOT / 'public' / 'icons'
# Кожен розмір окремо з джерела: Chrome на Windows збирає ярлик (.ico) з 16/32/48/256,
# і без готових файлів сам зменшує 192/512, через що дрібні розміри розмиваються.
for s in (16, 32, 48, 64, 96, 128, 192, 256, 512):
    transparent(s).save(pub / f'icon-{s}.png', optimize=True)
ico = [transparent(s) for s in (16, 32, 48, 64, 128, 256)]
ico[-1].save(ROOT / 'public' / 'favicon.ico', sizes=[i.size for i in ico], append_images=ico[:-1])
# safe zone maskable — коло 80% від розміру, тому іконку зменшено
on_background(512, 0.70).save(pub / 'icon-maskable-512.png', optimize=True)
on_background(180, 0.84).save(pub / 'apple-touch-icon.png', optimize=True)
transparent(128).save(ROOT / 'extension' / 'icons' / 'icon-128.png', optimize=True)
transparent(48).save(ROOT / 'extension' / 'icons' / 'icon-48.png', optimize=True)
print('ok')
