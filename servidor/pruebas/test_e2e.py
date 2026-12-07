"""Prueba de extremo a extremo: profe crea clase -> alumno entra con su código y juega -> el profe lo ve en el panel.
Usa el servidor PHP integrado con SQLite (no toca ninguna base real).  Uso: python3 -I servidor/pruebas/test_e2e.py"""
import os, subprocess, sys, time, tempfile, json, re
from playwright.sync_api import sync_playwright
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
tmp = tempfile.mkdtemp(); bd = tmp + '/t.sqlite'; cfg = tmp + '/cfg.php'
open(cfg, 'w').write("<?php return ['dsn'=>'sqlite:%s','pepper'=>'%s','zona'=>'Europe/Madrid'];" % (bd, 'p' * 40))
env = dict(os.environ, ETYMOS_CONFIG=cfg)
subprocess.run(['php', '-r', "define('ETYMOS',1);require '%s/web/api/nucleo.php';foreach(esquema('sqlite') as $s)bd()->exec($s);" % RAIZ], env=env, check=True)
srv = subprocess.Popen(['php', '-S', '127.0.0.1:8777', '-t', RAIZ + '/web'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2)
B = 'http://127.0.0.1:8777/'; fallos = []
def ok(c, m):
    print(('ok   ' if c else 'FALLA ') + m)
    if not c: fallos.append(m)
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(); ctx = nav.new_context(viewport={'width': 900, 'height': 900}); ctx.add_init_script("try{localStorage.setItem('etymos-intro','1')}catch(e){}")
        errores = []
        prof = ctx.new_page(); prof.on('pageerror', lambda e: errores.append(str(e))); prof.on('dialog', lambda d: d.accept(d.default_value or ''))
        prof.goto(B + 'profe/'); prof.fill('#cCen', 'Escolapias'); prof.fill('#cLoc', 'Astorga'); prof.fill('#cNom', '1º ESO A'); prof.fill('#cNombres', 'Ana García\nLuis <b>Pérez</b>\n=cmd|x')
        prof.click('text=Crear clase y fichas'); prof.wait_for_selector('.pf-ficha', timeout=8000)
        token = prof.url.split('#')[1]; ok(re.fullmatch(r'[A-Z0-9]{3}-[A-Z0-9]{3}-[A-Z0-9]{3}', token) is not None, 'el código de profe (9, de 3 en 3) queda en la barra de direcciones: ' + token)
        ok(prof.locator('.pf-cod-profe').first.text_content() == token, 'el código de profe se enseña grande')
        fich = prof.eval_on_selector_all('.pf-ficha', "els=>els.map(e=>({n:e.querySelector('.nom').textContent,a:e.querySelector('.ali b').textContent.replace(':',''),c:e.querySelector('.cod').textContent}))")
        ok(len(fich) == 3 and fich[1]['n'] == 'Luis <b>Pérez</b>', 'tres fichas con los nombres (texto escapado, sin HTML)')
        ok(prof.locator('.pf-nota').first.text_content().find('de agosto de 20') > 0, 'la caducidad sale con fecha europea: ' + prof.locator('.pf-nota').first.text_content()[-30:])
        ok('https://' not in prof.locator('.pf-nota').first.text_content(), 'el enlace se muestra sin https://')
        ok(len(prof.locator('.pf-ficha .ali').first.text_content().strip()) > len(prof.locator('.pf-ficha .ali b').first.text_content().strip()) + 2, 'la ficha trae el significado de la pieza')
        ok(prof.locator('.pf-ficha .nom b').count() == 0, 'el nombre con etiquetas no se interpreta como HTML')
        ok(all(re.match(r'^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}$', f['c']) for f in fich), 'códigos con el formato esperado')
        # el servidor no tiene nombres
        con = subprocess.run(['php', '-r', "define('ETYMOS',1);require '%s/web/api/nucleo.php';echo json_encode(filas('SELECT * FROM alumnos')).json_encode(filas('SELECT * FROM clases'));" % RAIZ], env=env, capture_output=True, text=True).stdout
        ok('Ana' not in con and 'Pérez' not in con and token not in con, 'en la base de datos no hay nombres ni la clave en claro')
        # alumno
        al = ctx.new_page(); al.on('pageerror', lambda e: errores.append(str(e))); al.goto(B)
        al.wait_for_selector('.ladrillo[data-i]'); al.click('#btnClase'); al.type('#clCod', fich[0]['c'].lower().replace('-', '')); ok(al.input_value('#clCod') == fich[0]['c'], 'el código se pasa a mayúsculas al escribir'); al.click('#frmClase button[type=submit]')
        al.wait_for_selector('.cl-pz', timeout=8000); ok(al.locator('.cl-pz').count() == 7, 'se ofrecen siete piezas, no todas')
        ok(al.locator('.cl-pz small').count() == 7, 'cada pieza muestra su significado')
        al.locator('.cl-pz').first.dispatch_event('contextmenu'); al.wait_for_selector('#dlgPieza[open]', timeout=4000); ok(al.locator('#dlgPieza .rz-ej li').count() > 0 or 'Todavía no hay' in al.inner_text('#dlgPieza'), 'al mantener pulsada se ven ejemplos'); al.click('#pzCerrar')
        antes = al.eval_on_selector_all('.cl-pz', "els=>els.map(e=>e.dataset.a)"); al.click('#clOtras'); al.wait_for_timeout(600)
        desp = al.eval_on_selector_all('.cl-pz', "els=>els.map(e=>e.dataset.a)"); ok(len(desp) == 7 and not set(antes) & set(desp), 'Ver otras 7 trae siete distintas')
        nueva = al.eval_on_selector_all('.cl-pz', "els=>els.map(e=>e.dataset.a)")[3]; al.click('.cl-pz[data-a="%s"]' % nueva); al.wait_for_timeout(500); fich[0]['nueva'] = nueva
        al.wait_for_selector('#btnClase:has-text("pts")', timeout=8000)
        ok('pts' in al.inner_text('#btnClase'), 'el alumno entra y ve sus puntos en el botón')
        ok(al.evaluate("document.body.classList.contains('clase')"), 'se activa el modo clase')
        al.click('.ladrillo[data-i]'); al.click('#mzSi'); al.wait_for_timeout(300)
        al.click('.ladrillo[data-i]'); al.click('#mzSi'); al.wait_for_timeout(3500)
        al.click('#btnClase'); txt = al.inner_text('#dlgClase')
        ok('2 palabras guardadas' in txt or re.search(r'2\s*palabras guardadas', txt) is not None, 'guarda 2 palabras en el servidor: ' + txt.replace('\n', ' | ')[:120])
        al.keyboard.press('Escape')
        ok(re.search(r'^hola \w+, aprende palabras', al.inner_text('#t-mazo')) is not None and al.locator('#t-mazo strong').count() == 1, 'saludo con el alias en negrita en Aprende')
        al.goto(B + '#corta'); al.wait_for_selector('#corta .titulo-sec'); ok('cortamos palabras' in al.inner_text('#corta .titulo-sec'), 'saludo en Corta')
        al.goto(B + '#preguntas'); al.wait_for_function("(document.querySelector('#quiz .titulo-sec')||{}).textContent&&document.querySelector('#quiz .titulo-sec').textContent.includes('comenzamos')", timeout=8000); ok('comenzamos el quiz' in al.inner_text('#quiz .titulo-sec'), 'saludo en Quiz')
        al.goto(B)
        al.reload(); al.wait_for_selector('.ladrillo[data-i]'); al.wait_for_selector('#btnClase:has-text("pts")')
        al.click('#btnClase'); ok(re.search(r'2\s*palabras guardadas', al.inner_text('#dlgClase')) is not None, 'tras recargar, el progreso viene del servidor')
        # código malo
        cm = nav.new_context(); cm.add_init_script("try{localStorage.setItem('etymos-intro','1')}catch(e){}"); ma = cm.new_page(); ma.goto(B); ma.wait_for_selector('.ladrillo[data-i]'); ma.click('#btnClase'); ma.fill('#clCod', 'ZZZZZZ'); ma.click('#frmClase button[type=submit]'); ma.wait_for_selector('#clMsg.mal')
        ok('código' in ma.inner_text('#clMsg').lower(), 'un código falso da un mensaje claro: ' + ma.inner_text('#clMsg'))
        # panel
        pn = ctx.new_page(); pn.on('pageerror', lambda e: errores.append(str(e))); pn.on('dialog', lambda d: d.accept())
        pn.goto(B + 'profe/#' + token); pn.wait_for_selector('table.pf-tabla', timeout=8000)
        fila = pn.inner_text('table.pf-tabla tbody')
        ok('Ana García\n' + fich[0]['nueva'] in fila, 'el panel enseña el nombre (solo en este navegador) junto al alias: ' + fila.replace('\t', ' ')[:70])
        ok(re.search(r'\b3\b', fila) is not None or re.search(r'\d+', fila) is not None, 'el panel enseña puntos')
        ok('1' in pn.inner_text('.pf-res'), 'resumen de actividad')
        # otro navegador (sin nombres guardados) solo ve alias
        c2 = nav.new_context(); q2 = c2.new_page(); q2.goto(B + 'profe/#' + token); q2.wait_for_selector('table.pf-tabla')
        ok('Ana' not in q2.inner_text('table.pf-tabla'), 'en otro navegador no hay nombres, solo alias')
        # enlace inventado
        q3 = c2.new_page(); q3.goto(B + 'profe/#ZZZ-ZZZ-ZZZ'); q3.wait_for_selector('text=no es válido', timeout=8000); ok(True, 'un enlace falso no abre nada')
        # varias clases: crear otra desde el panel y filtrar
        pn.click('.pf-chip.nueva'); pn.fill('#cNom', '2º ESO B'); pn.fill('#cN', '3'); pn.click('text=Crear clase y fichas'); pn.wait_for_selector('.pf-ficha', timeout=8000)
        ok(pn.locator('.pf-ficha').count() == 3, 'la segunda clase trae sus fichas')
        pn.click('text=Ir al panel'); pn.wait_for_selector('.pf-chip', timeout=8000)
        ok(pn.locator('.pf-chip').count() == 4, 'filtro: Todas + 2 clases + nueva')
        pn.click('.pf-chip:has-text("Todas")'); pn.wait_for_function("document.querySelectorAll('table.pf-tabla tbody tr').length===6")
        ok(len(pn.locator('table.pf-tabla tbody tr').all()) == 6, 'Todas muestra 3 + 3 alumnos: ' + str(len(pn.locator('table.pf-tabla tbody tr').all())))
        pn.click('.pf-chip:has-text("2º ESO B")'); pn.wait_for_function("document.querySelectorAll('table.pf-tabla tbody tr').length===3")
        ok('Escolapias' in pn.inner_text('.pf-caja') and '2º ESO B' in pn.inner_text('.pf-caja h2'), 'cabecera con centro y clase')
        # entrar tecleando el código de profe en minúsculas
        c3 = nav.new_context(); q4 = c3.new_page(); q4.goto(B + 'profe/'); q4.type('#pCod', token.replace('-', '').lower())
        ok(q4.input_value('#pCod') == token, 'el campo de código de profe pone mayúsculas y guiones solo')
        q4.press('#pCod', 'Enter'); q4.wait_for_selector('table.pf-tabla', timeout=8000); ok(True, 'entra al panel con el código')
        # pantalla de inicio de un usuario nuevo: tres caminos
        nu = nav.new_context(); ni = nu.new_page(); ni.goto(B); ni.wait_for_selector('#dlgInicio[open]', timeout=8000)
        ok(ni.locator('#dlgInicio button').count() == 3, 'la pantalla de inicio ofrece tres caminos')
        ni.click('#iniLibre'); ni.wait_for_selector('#dlgIntro[open]'); ni.click('#introOk'); ok(True, 'jugar libre sigue al «cómo funciona»')
        ni.reload(); ni.wait_for_selector('.ladrillo[data-i]'); ni.wait_for_timeout(900); ok(ni.locator('#dlgInicio[open]').count() == 0, 'la pantalla de inicio no vuelve a salir')
        nu2 = nav.new_context(); n2 = nu2.new_page(); n2.goto(B); n2.wait_for_selector('#dlgInicio[open]'); n2.click('#iniCodigo'); n2.wait_for_selector('#clCod')
        n2.type('#clCod', token.replace('-', '').lower()); ok(n2.input_value('#clCod') == token, 'el campo de código acepta también los 9 del profe')
        n2.press('#clCod', 'Enter'); n2.wait_for_url('**/profe/#' + token, timeout=8000); n2.wait_for_selector('table.pf-tabla', timeout=8000); ok(True, 'un código de 9 lleva al panel del profe')
        nu3 = nav.new_context(); n3 = nu3.new_page(); n3.goto(B); n3.wait_for_selector('#dlgInicio[open]'); n3.click('#iniProfe'); n3.wait_for_selector('#cNom', timeout=8000); ok(True, 'soy profe lleva a crear la clase')
        # Piezas: la flecha de un ejemplo abre la ventana con lo que significa, y se cierra volviendo donde estaba
        zp = nav.new_context().new_page(); zp.on('pageerror', lambda e: errores.append(str(e))); zp.goto(B); zp.wait_for_selector('#dlgInicio[open]'); zp.click('#iniLibre')
        zp.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());location.hash='#raices'"); zp.wait_for_selector('#qR', state='visible')
        zp.fill('#qR', 'cito'); zp.locator('#fichasR details summary').first.click(); zp.locator('#fichasR details[open] .rz-def').first.click(); zp.wait_for_selector('#dlgPalabra[open]')
        ok('Hoy:' in zp.inner_text('#dlgPalabra') and 'Literalmente:' in zp.inner_text('#dlgPalabra'), 'la flecha de un ejemplo enseña a qué se refiere')
        zp.click('#plCerrar'); ok(zp.locator('#fichasR details[open]').count() == 1, 'al cerrar sigues en la ficha de la pieza')
        # revisor: tarjetas pendientes, aprobar con curso, eliminar arrastrando, deshacer y publicación automática
        import json as _j
        P = [dict(fila=2, palabra='eritropoyesis', p1='eritro', s1='rojo', o1='griego', p2='poyesis', s2='formación', o2='griego', lit='formación de lo rojo', uso='Glóbulos rojos.', curso='', estado='pendiente', nota='', ejemplo=False),
             dict(fila=3, palabra='bisexual', p1='bi', s1='dos', o1='latín', p2='sexual', s2='sexo', o2='latín', lit='de dos sexos', uso='x', curso='', estado='pendiente', nota='', ejemplo=False),
             dict(fila=4, palabra='binomial', p1='bi', s1='dos', o1='latín', p2='nomial', s2='nombre', o2='latín', lit='', uso='', curso='', estado='ok', nota='', ejemplo=False)]
        llam = []
        def simula(r):
            a = r.request.url.split('a=')[1]; llam.append((a, _j.loads(r.request.post_data or '{}')))
            out = dict(palabras=P, cursos=['1º ESO', '2º ESO', '3º ESO', '4º ESO', '1º Bach', '2º Bach'], hoja='') if a == 'admin_rev_cargar' else (dict(palabras=3) if a == 'admin_publicar' else {})
            r.fulfill(status=200, content_type='application/json', body=_j.dumps(out))
        rv = nav.new_context().new_page(); rv.on('pageerror', lambda e: errores.append(str(e))); rv.route('**/api/?a=*', simula)
        rv.goto(B + 'revisor/'); rv.fill('input[type=password]', 'x' * 20); rv.keyboard.press('Enter'); rv.wait_for_selector('.rv-carta')
        ok(rv.inner_text('.rv-pal') == 'eritropoyesis' and 'Pendientes 2' in rv.inner_text('.rv-tabs'), 'el revisor enseña las pendientes como tarjetas')
        rv.click('.rv-cursos .btn:nth-child(1)'); rv.click('.rv-acciones .bien'); rv.wait_for_timeout(450)
        g = [b for a, b in llam if a == 'admin_rev_guardar']; ok(g and g[0]['estado'] == 'ok' and g[0]['curso'] == '1º ESO', 'aprobar guarda estado y curso en la hoja')
        bx = rv.locator('.rv-carta').bounding_box(); rv.mouse.move(bx['x'] + bx['width'] / 2, bx['y'] + 60); rv.mouse.down(); rv.mouse.move(bx['x'] + bx['width'] / 2 - 160, bx['y'] + 65, steps=6); rv.mouse.up(); rv.wait_for_timeout(500)
        ok([b for a, b in llam if a == 'admin_rev_guardar'][-1]['estado'] == 'descartada', 'arrastrar a la izquierda elimina')
        rv.click('.rv-acciones .atras'); rv.wait_for_timeout(300); ok(rv.inner_text('.rv-pal') == 'bisexual', 'deshacer devuelve la tarjeta')
        rv.click('text=Sin curso'); rv.wait_for_selector('.rv-carta'); rv.click('.rv-acciones .bien'); ok('curso' in rv.inner_text('#rvAviso'), 'sin curso no se aprueba a ciegas')
        rv.wait_for_timeout(6800); ok(any(a == 'admin_publicar' for a, b in llam), 'tras revisar se publica solo')
        # el service worker no toca el API
        ok('/api/' in open(RAIZ + '/web/sw.js').read(), 'el service worker deja pasar /api/')
        ok(not errores, 'sin errores de JavaScript: ' + '; '.join(errores)[:200])
        nav.close()
finally:
    srv.terminate()
print('\nFALLOS:', fallos) if fallos else print('\ntodo bien')
sys.exit(1 if fallos else 0)
