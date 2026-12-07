#!/usr/bin/env python3
"""Convierte la pestaña «Palabras» de la hoja del revisor en web/datos/palabras.json.
Uso:  python3 scripts/importar_hoja.py valores.json
`valores.json` es la respuesta de «get values» de la hoja (rango Palabras!A1:O…): una lista de filas, o el JSON
que devuelve el conector (con la clave "values").
Reglas (las del Léeme de la hoja): solo las palabras en estado «ok» llegan al juego; «Curso» fija el curso;
«Ejemplo = sí» las deja solo para Prefijos y sufijos. Las partes conservan, si ya existían, su escritura griega."""
import json, sys, pathlib, unicodedata, re
raiz = pathlib.Path(__file__).resolve().parent.parent
destino = raiz / 'web' / 'datos' / 'palabras.json'
norm = lambda s: unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower().strip()

def cargar(ruta):
    d = json.load(open(ruta, encoding='utf-8'))
    if isinstance(d, list) and d and isinstance(d[0], dict) and 'text' in d[0]: d = json.loads(d[0]['text'])
    if isinstance(d, dict): d = d['values']
    return d

def curso_num(txt):
    """«1º ESO», «3», «1B», «2º Bachillerato»… → 1-4 ESO, 5-6 Bachillerato; 0 si no hay curso."""
    m = re.match(r'(\d)\D*(eso|bach\w*|b)?', norm(txt))
    if not m: return 0
    n = int(m.group(1))
    return 4 + n if (m.group(2) or '').startswith('b') and n in (1, 2) else (n if 1 <= n <= 4 else 0)
IDIOMAS = {'griego': 'g', 'latin': 'l', 'latín': 'l'}
SI = {'sí', 'si', 'x', 'true', '1', 'verdadero'}

def main(ruta):
    filas = cargar(ruta); cab = [norm(c) for c in filas[0]]
    col = {n: cab.index(n) for n in ('palabra', 'parte 1', 'significado 1', 'idioma 1', 'parte 2', 'significado 2', 'idioma 2',
                                      'significado literal', 'uso', 'tema', 'curso', 'estado')}
    colej = cab.index('ejemplo') if 'ejemplo' in cab else None
    previo = json.load(open(destino, encoding='utf-8'))
    griego = {}
    for w in previo['palabras']:
        for x in w['p']:
            if x.get('r'): griego[(norm(x['t']), x['l'])] = (x['r'], x.get('tr', ''))
    def v(f, c):
        i = col[c] if isinstance(c, str) else c
        return (f[i] if i < len(f) else '').strip()
    palabras, omitidas = [], []
    for f in filas[1:]:
        if not v(f, 'palabra'): continue
        if norm(v(f, 'estado')) != 'ok': omitidas.append((v(f, 'palabra'), v(f, 'estado'))); continue
        partes = []
        for n in ('1', '2'):
            t, s, i = v(f, 'parte ' + n), v(f, 'significado ' + n), norm(v(f, 'idioma ' + n))
            if not (t and s and i in IDIOMAS): partes = None; break
            l = IDIOMAS[i]; r, tr = griego.get((norm(t), l), ('', ''))
            partes.append({'t': t, 's': s, 'l': l, 'r': r, 'tr': tr})
        if not partes or not v(f, 'significado literal'): omitidas.append((v(f, 'palabra'), 'incompleta')); continue
        curso = curso_num(v(f, 'curso'))
        palabras.append({'guion': v(f, 'tema'), 'p': partes, 'lit': v(f, 'significado literal'), 'uso': v(f, 'uso'),
                         'curso': curso, 'ejemplo': colej is not None and norm(v(f, colej)) in SI})
    previo['palabras'] = palabras
    destino.write_text(json.dumps(previo, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    mazo = [w for w in palabras if not w['ejemplo']]
    print(f'{len(palabras)} palabras (ok) · en el mazo: {len(mazo)} · solo ejemplo: {len(palabras) - len(mazo)} · omitidas: {omitidas}')
    por = {}
    for w in mazo: por[w['curso']] = por.get(w['curso'], 0) + 1
    print('mazo por curso:', dict(sorted(por.items())))

if __name__ == '__main__':
    main(sys.argv[1])
