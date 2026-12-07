#!/usr/bin/env python3
"""Construye web/ (lo que se publica) a partir del diseño de la app (fuente/index.html).
Uso:  python3 scripts/build_publica.py
Genera web/index.html, web/estilos.css y web/app.js (sin scripts ni estilos en línea → CSP estricta)."""
import re, sys, pathlib
raiz = pathlib.Path(__file__).resolve().parent.parent
src = (raiz / 'fuente' / 'index.html').read_text(encoding='utf-8')
s = src

def una(patron, nuevo, flags=re.S):
    global s
    s, n = re.subn(patron, lambda m: nuevo, s, count=1, flags=flags)
    assert n == 1, 'no encuentro: ' + patron[:60]

# 1) sin Google Fonts: las fuentes van en el propio servidor
una(r'<link rel="preconnect" href="https://fonts.googleapis.com">\s*<link rel="preconnect"[^>]*>\s*<link href="https://fonts.googleapis.com[^>]*>',
    '<link rel="stylesheet" href="fuentes.css">\n<link rel="stylesheet" href="estilos.css">')
# 2) estilos a un archivo
m = re.search(r'<style>(.*?)</style>', s, re.S)
css = m.group(1)
s = s.replace(m.group(0), '')
# 3) datos desde datos/palabras.json (en lugar de llevarlos dentro del código)
una(r"\nconst RAW=\[.*?\n\];\n", "\nconst RAW=DATOS.palabras.map(w=>[w.guion,w.p,w.lit,w.uso,w.curso,w.ejemplo]);\n")
una(r"const TABLA=`.*?`;", "const TABLA=DATOS.elementos.map(e=>[e.clave,e.forma,e.tipo,e.o,e.s,''].join('|')).join('\\n');")
# 4) el script pasa a ser una función que recibe los datos
m = re.search(r'<script>\n\(function\(\)\{(.*)\n\}\)\(\);\n</script>', s, re.S)
assert m, 'no encuentro el script principal'
js = 'window.arranca=function(DATOS){' + m.group(1) + '\n};\n'
js += """
(function(){
  function fallo(e){
    var d=document.createElement('div');d.setAttribute('role','alert');d.style.cssText='max-width:30rem;margin:3rem auto;padding:1rem;text-align:center;font:1.1rem sans-serif';
    d.textContent='No se han podido cargar las palabras. Comprueba la conexión y recarga la página.';document.body.appendChild(d);
  }
  function pide(u){return fetch(u,{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()})}
  /* primero las palabras publicadas desde la hoja; si el servidor no responde, la copia incluida en la web */
  pide('api/?a=datos').catch(function(){return pide('datos/palabras.json')}).then(window.arranca).catch(fallo);
  if('serviceWorker' in navigator)window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){})});
  // pide al navegador que no borre el progreso guardado en este dispositivo cuando le falte espacio
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persisted().then(function(p){if(!p)navigator.storage.persist()}).catch(function(){})}catch(e){}
})();
"""
s = s.replace(m.group(0), '<script src="app.js"></script>')
# 5) la versión pública oculta el aviso de «muestra de diseño»
css += "\n.aviso{display:none!important}\n"
# 6) metadatos de la app instalable
una(r'<title>etymos</title>', '<title>étymos · las palabras de la ciencia</title>\n<meta name="description" content="Aprende las palabras de la ciencia partiéndolas en sus raíces griegas y latinas.">\n<meta name="theme-color" content="#efe4c6">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" type="image/png" sizes="32x32" href="iconos/favicon-32.png?v=4">\n<link rel="apple-touch-icon" href="iconos/apple-touch-icon.png?v=4">\n<meta name="referrer" content="no-referrer">')
web = raiz / 'web'
(web / 'index.html').write_text(s, encoding='utf-8')
(web / 'estilos.css').write_text(css, encoding='utf-8')
(web / 'app.js').write_text(js, encoding='utf-8')
print('ok', {n: (web / n).stat().st_size for n in ('index.html', 'estilos.css', 'app.js')})
