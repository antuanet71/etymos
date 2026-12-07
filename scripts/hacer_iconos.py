"""Genera los iconos de instalación de étymos a partir de la marca: cuadrado redondeado crema y barra roja que sobresale."""
from PIL import Image, ImageDraw
import os
SALIDA = os.path.join(os.path.dirname(__file__), '..', 'web', 'iconos')
CREMA, ROJO, FONDO = (247, 239, 220, 255), (163, 62, 36, 255), (239, 228, 198, 255)
# Medidas de la marca (en unidades del logo): cuadrado 460x460, barra de 550 de alto que sobresale por arriba y abajo
CUA, RAD = 460, 85
BARRA = [(280, 41), (398, 41), (175, 591), (58, 591)]   # relativo al logo; el cuadrado va de y=87 a y=547
def marca(S, alto, fondo=None):
    sc = 4; W = S * sc
    im = Image.new('RGBA', (W, W), fondo or (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    k = alto * sc / 550.0                      # escala: la barra mide `alto` px
    ox = (W - 460 * k) / 2; oy = (W - 550 * k) / 2 - 41 * k
    d.rounded_rectangle([ox, oy + 87 * k, ox + 460 * k, oy + 547 * k], radius=RAD * k, fill=CREMA)
    d.polygon([(ox + x * k, oy + y * k) for x, y in BARRA], fill=ROJO)
    return im.resize((S, S), Image.LANCZOS)
def barra_sola(S, alto, fondo):
    sc = 4; W = S * sc
    im = Image.new('RGBA', (W, W), fondo); d = ImageDraw.Draw(im)
    k = alto * sc / 550.0; ox = (W - 340 * k) / 2 - 58 * k; oy = (W - 550 * k) / 2 - 41 * k
    d.polygon([(ox + x * k, oy + y * k) for x, y in BARRA], fill=ROJO)
    return im.resize((S, S), Image.LANCZOS)
def guarda(im, n): im.save(os.path.join(SALIDA, n), optimize=True)
guarda(marca(512, 0.80 * 512), 'icono-512.png')
guarda(marca(192, 0.80 * 192), 'icono-192.png')
guarda(barra_sola(512, 0.56 * 512, CREMA), 'icono-512-maskable.png')          # a sangre: el sistema lo recorta; la barra queda en la zona segura
guarda(marca(180, 0.80 * 180, FONDO), 'apple-touch-icon.png')                 # iOS no admite transparencia
guarda(marca(32, 0.92 * 32), 'favicon-32.png')
