#!/usr/bin/env python3
"""Antes de publicar: web/ no debe llamar a servidores externos ni contener secretos."""
import re, sys, pathlib
web = pathlib.Path(__file__).resolve().parent.parent / 'web'
mal = []
for f in web.rglob('*'):
    if not f.is_file() or f.suffix in ('.woff2', '.png', '.txt', '.mp4'): continue
    t = f.read_text(encoding='utf-8', errors='ignore')
    for u in re.findall(r'https?://[^\s"\'<>)]+', t):
        if 'w3.org' in u or '%{' in u: continue
        # el servidor (PHP, no el navegador) habla con Google para leer y escribir la hoja
        if f.name == 'ia.php' and u.startswith('https://api.anthropic.com/v1/messages'): continue
        if f.name == 'google.php' and re.match(r'https://(www\.googleapis\.com/auth/spreadsheets|oauth2\.googleapis\.com/token|sheets\.googleapis\.com/v4/spreadsheets/)', u): continue
        if f.name == 'admin.php' and u.startswith('https://docs.google.com/spreadsheets/d/'): continue
        if f.name == 'index.html' and u == 'https://acercate.pro/apps/': continue   # enlace de autoría (el usuario lo pulsa; la app no carga nada de ahí)
        mal.append(f'{f.relative_to(web)}: enlace externo {u}')
    if re.search(r'(password|clave|secret|token)\s*[=:]\s*["\'][^"\']{6,}', t, re.I) and f.suffix not in ('.txt',):
        mal.append(f'{f.relative_to(web)}: parece contener un secreto')
if mal:
    print('\n'.join(mal)); sys.exit(1)
print('web/ limpia: sin enlaces externos ni secretos')
