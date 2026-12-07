/* étymos · panel del profe. Todo lo que se escribe aquí (nombres) se queda en este navegador.
   El servidor solo recibe el nombre de la clase, el curso y cuántas fichas hacen falta. */
(function () {
  'use strict';
  var APP = document.getElementById('app');
  var API = '../api/?a=';
  var KG = 'etymos-profe-clases';           // clases recordadas en este navegador (opcional)
  var KN = 'etymos-profe-nombres';          // nombres por alias (opcional, solo en este navegador)
  var token = null, nombresMem = {}, panel = null;

  /* ---------- utilidades ---------- */
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') e.className = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids == null ? [] : [].concat(kids)).forEach(function (c) { if (c != null && c !== false) e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return e;
  }
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function fechaEs(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? (+m[3]) + ' de ' + MESES[+m[2] - 1] + ' de ' + m[1] : String(iso || ''); }
  var SIGN = {};   // significado de cada pieza (para las fichas), de los datos públicos del juego
  fetch('../datos/palabras.json').then(function (r) { return r.json(); }).then(function (d) { (d.elementos || []).forEach(function (e) { SIGN[e.clave] = e.s; }); }).catch(function () {});
  function sinProto(u) { return String(u).replace(/^https?:\/\//, ''); }
  function compartir(ev) {
    var u = enlace();
    if (navigator.share) { navigator.share({ title: 'étymos · enlace privado de mi clase', text: 'Enlace privado de mi clase en étymos (no lo compartas con nadie más):', url: u }).catch(function () {}); }
    else if (navigator.clipboard) { navigator.clipboard.writeText(u).then(function () { ev.target.textContent = 'Copiado'; }); }
  }
  var COMPARTE = navigator.share ? 'Compartir enlace' : 'Copiar enlace';
  function fmt(c) { return String(c).replace(/^(.{3})(.+)$/, '$1-$2'); }
  function limpia() { while (APP.firstChild) APP.removeChild(APP.firstChild); }
  function lee(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function pon(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function btn(txt, f, cls) { return h('button', { type: 'button', class: 'pf-b ' + (cls || ''), onclick: f }, txt); }

  function api(a, cuerpo) {
    return fetch(API + a, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Etymos': '1' }, body: JSON.stringify(cuerpo || {}) })
      .catch(function () { var e = new Error('No hay conexión con el servidor.'); e.red = true; throw e; })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'No se ha podido completar.'); e.estado = r.status; throw e; }
        return j; }); });
  }
  function enlace() { return location.origin + location.pathname + '#' + token; }
  function descarga(nombre, texto, tipo) {
    var a = h('a', { href: URL.createObjectURL(new Blob([texto], { type: tipo })), download: nombre });
    document.body.appendChild(a); a.click(); a.remove();
  }
  function csvCelda(v) {
    v = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;           // evita fórmulas al abrir en Excel
    return '"' + v.replace(/"/g, '""') + '"';
  }
  function cursoTxt(c) { return ['', '1º ESO', '2º ESO', '3º ESO', '4º ESO', '1º Bachillerato', '2º Bachillerato'][c] || 'sin curso'; }

  /* ---------- fichas (nombre + alias + código) ---------- */
  function fichasDom(lista) {
    return h('div', { class: 'pf-fichas' }, lista.map(function (t) {
      return h('div', { class: 'pf-ficha' }, [
        h('div', { class: 'nom' }, t.nombre || ' '),
        h('div', { class: 'txt' }, 'ya puedes jugar en étymos, tu alias es'),
        h('div', { class: 'ali' }, [h('b', null, t.alias + (SIGN[t.alias] ? ':' : '')), SIGN[t.alias] ? ' ' + SIGN[t.alias] : '']),
        h('div', { class: 'url' }, ['podrás elegir otro alias en étymos', h('br'), sinProto(location.origin + location.pathname.replace(/profe\/?$/, ''))]),
        h('div', { class: 'cod' }, fmt(t.codigo))
      ]);
    }));
  }
  function bloqueFichas(titulo, lista, nombreClase) {
    var csv = function () {
      var filas = [['Nombre', 'Código', 'Pieza inicial']].concat(lista.map(function (t) { return [t.nombre || '', fmt(t.codigo), t.alias]; }));
      descarga('fichas ' + nombreClase.replace(/[^\wáéíóúñü ]/gi, '') + '.csv', '﻿' + filas.map(function (f) { return f.map(csvCelda).join(';'); }).join('\r\n'), 'text/csv;charset=utf-8');
    };
    return h('section', { class: 'pf-caja' }, [
      h('h2', null, titulo),
      h('p', { class: 'pf-mal' }, 'Descárgalas o imprímelas ahora: los códigos no se pueden volver a ver. Si alguien pierde su ficha, puedes darle un código nuevo desde el panel.'),
      h('div', { class: 'pf-fila pf-noprint' }, [btn('Descargar lista (CSV)', csv, 'prim'), btn('Imprimir fichas', function () { window.print(); })]),
      fichasDom(lista)
    ]);
  }

  /* ---------- pantalla: crear clase ---------- */
  function vistaCrear(msg) {
    document.title = 'étymos · crear una clase';
    limpia();
    var nom = h('input', { type: 'text', id: 'cNom', maxlength: '40', placeholder: 'Por ejemplo: 1º ESO A Biología' });
    var cur = h('select', { id: 'cCur' }, [1, 2, 3, 4, 5, 6, 0].map(function (c) { return h('option', { value: c }, cursoTxt(c)); }));
    var nombres = h('textarea', { id: 'cNombres', placeholder: 'Ana García\nLuis Pérez\n…' });
    var cuantos = h('input', { type: 'number', id: 'cN', min: '1', max: '80', value: '25' });
    var rec = h('input', { type: 'checkbox', id: 'cRec' });
    var guarN = h('input', { type: 'checkbox', id: 'cGN', checked: true });
    var salida = h('p', { class: 'pf-mal', role: 'alert' }, msg || '');
    var crear = btn('Crear clase y fichas', function () {
      var lineas = nombres.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
      var n = lineas.length || parseInt(cuantos.value, 10);
      if (!nom.value.trim()) { salida.textContent = 'Ponle un nombre a la clase.'; nom.focus(); return; }
      if (!(n >= 1 && n <= 80)) { salida.textContent = 'Indica entre 1 y 80 alumnos.'; return; }
      crear.disabled = true; salida.textContent = 'Creando…'; salida.className = 'pf-nota';
      api('clase_crear', { nombre: nom.value.trim(), curso: parseInt(cur.value, 10), n: n }).then(function (r) {
        token = r.token;
        var tarjetas = r.tarjetas.map(function (t, i) { return { id: t.id, alias: t.alias, codigo: t.codigo, nombre: lineas[i] || '' }; });
        if (guarN.checked && lineas.length) { var m = lee(KN, {}); m[token.slice(0, 12)] = tarjetas.reduce(function (a, t) { a[t.id] = t.nombre; return a; }, {}); pon(KN, m); }
        if (rec.checked) { var g = lee(KG, []); g.push({ nombre: nom.value.trim(), token: token }); pon(KG, g); }
        location.hash = token;
        vistaLlave(nom.value.trim(), r.caduca, tarjetas);
      }).catch(function (e) { crear.disabled = false; salida.className = 'pf-mal'; salida.textContent = e.message; });
    }, 'prim');
    var guardadas = lee(KG, []);
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, 'Crear una clase'),
      h('p', null, 'Cada alumno recibe una ficha con un código personal de 6 letras y números. Al entrar elige su «pieza» (una raíz de palabra, como cardio o aero), que es el alias que ves en el panel. En el servidor no se guarda ningún nombre ni correo: solo el alias y su progreso.'),
      h('label', { for: 'cNom' }, 'Nombre de la clase'), nom,
      h('label', { for: 'cCur' }, 'Curso'), cur,
      h('label', { for: 'cNombres' }, 'Nombres del alumnado (opcional, uno por línea)'), nombres,
      h('p', { class: 'pf-nota' }, 'Pega aquí la lista de tu clase para que cada ficha lleve su nombre. Los nombres se quedan en este navegador: no se envían a ningún sitio. Si no los pones, saldrán fichas en blanco para repartir.'),
      h('label', { for: 'cN' }, 'Si no pones nombres: ¿cuántas fichas?'), cuantos,
      h('div', { class: 'pf-fila' }, [guarN, h('label', { for: 'cGN', style: 'margin:0;font-weight:400' }, 'Recordar los nombres en este navegador para verlos junto a cada alias en el panel')]),
      h('div', { class: 'pf-fila' }, [rec, h('label', { for: 'cRec', style: 'margin:0;font-weight:400' }, 'Recordar esta clase en este navegador (no lo marques en un ordenador compartido)')]),
      h('div', { class: 'pf-fila' }, [crear]), salida
    ]));
    if (guardadas.length) APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, 'Mis clases en este navegador'),
      h('ul', { class: 'pf-lista' }, guardadas.map(function (c) { return h('li', null, [h('a', { href: '#' + c.token }, c.nombre)]); })),
      h('div', { class: 'pf-fila' }, [btn('Olvidar estas clases', function () { localStorage.removeItem(KG); vistaCrear(); })])
    ]));
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, '¿Ya tienes una clase?'),
      h('p', null, 'Abre el enlace privado que te dimos al crearla. Es la llave de tu clase: no hay correo ni contraseña que recuperar, así que guárdalo bien.')
    ]));
  }

  /* ---------- pantalla: enlace privado + fichas recién creadas ---------- */
  function vistaLlave(nombre, caduca, tarjetas) {
    document.title = 'étymos · ' + nombre;
    limpia();
    APP.appendChild(h('section', { class: 'pf-caja pf-noprint' }, [
      h('h2', null, 'Clase «' + nombre + '» creada'),
      h('p', { class: 'pf-mal' }, 'Guarda este enlace privado: es la única llave de tu clase.'),
      h('div', { class: 'pf-llave' }, sinProto(enlace())),
      h('p', { class: 'pf-nota' }, 'Cualquiera que tenga este enlace puede ver el panel de la clase, así que no lo compartas. Si lo pierdes no se puede recuperar. La clase se borra sola el ' + fechaEs(caduca) + '.'),
      h('div', { class: 'pf-fila' }, [
        btn(COMPARTE, compartir, 'prim'),
        btn('Ir al panel', function () { cargaPanel(); })
      ])
    ]));
    APP.appendChild(bloqueFichas('Fichas del alumnado', tarjetas, nombre));
  }

  /* ---------- pantalla: panel ---------- */
  function cargaPanel(msg) {
    document.title = 'étymos · panel de la clase';
    limpia(); APP.appendChild(h('p', null, 'Cargando el panel…'));
    api('panel', { token: token }).then(function (p) { panel = p; nombresMem = (lee(KN, {})[token.slice(0, 12)]) || {}; vistaPanel(msg); })
      .catch(function (e) {
        if (e.estado === 401) { vistaCrear('Ese enlace no es válido o la clase ya no existe.'); history.replaceState(null, '', location.pathname); token = null; }
        else { limpia(); APP.appendChild(h('section', { class: 'pf-caja' }, [h('p', { class: 'pf-mal' }, e.message), btn('Reintentar', function () { cargaPanel(); })])); }
      });
  }
  function nombreDe(x) { return nombresMem[x.id] ? nombresMem[x.id] + ' (' + x.alias + ')' : x.alias; }
  function pct(a, b) { return b ? Math.round(100 * a / b) + ' %' : '–'; }
  var ESTADO = { activo: 'activo', flojo: 'flojo', inactivo: 'inactivo', sinentrar: 'sin entrar' };

  function vistaPanel(msg) {
    limpia();
    var al = panel.alumnos, hoy = al.filter(function (x) { return x.hoy; }).length, sem = al.filter(function (x) { return x.dias7 > 0; }).length;
    var max = Math.max.apply(null, panel.actividad.map(function (d) { return d.e; }).concat([1]));
    if (msg) APP.appendChild(h('p', { class: 'pf-bien', role: 'status' }, msg));
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, panel.clase.nombre + ' · ' + cursoTxt(panel.clase.curso)),
      h('div', { class: 'pf-res' }, [
        h('div', null, [h('b', null, al.length), 'alumnos']),
        h('div', null, [h('b', null, hoy), 'han jugado hoy']),
        h('div', null, [h('b', null, sem), 'esta semana']),
        h('div', null, [h('b', null, al.filter(function (x) { return x.estado === 'inactivo' || x.estado === 'sinentrar'; }).length), 'sin actividad reciente'])
      ]),
      h('p', { class: 'pf-nota' }, 'La clase se borra sola el ' + fechaEs(panel.clase.caduca) + '.'),
      h('div', { class: 'pf-fila pf-noprint' }, [
        btn('Actualizar', function () { cargaPanel(); }),
        btn('Añadir alumnos', anadir),
        btn('Descargar resultados (CSV)', csvPanel),
        btn('Imprimir', function () { window.print(); })
      ])
    ]));
    var filas = al.map(function (x) {
      return h('tr', null, [
        h('td', { class: 'pf-al' }, nombresMem[x.id] ? [nombresMem[x.id], h('small', null, x.alias)] : x.alias),
        h('td', null, h('span', { class: 'pf-est ' + x.estado }, ESTADO[x.estado])),
        h('td', { class: 'n' }, x.puntos), h('td', { class: 'n' }, x.racha), h('td', { class: 'n' }, x.dias7 + '/7'),
        h('td', { class: 'n' }, x.guardadas), h('td', { class: 'n' }, pct(x.quizOk, x.quizN)), h('td', { class: 'n' }, pct(x.cortaL, x.cortaN)),
        h('td', { class: 'pf-noprint pf-acc' }, [
          btn('código nuevo', function () { nuevoCodigo(x); }, 'mini'),
          ' ', btn('quitar', function () { if (confirm('¿Quitar a ' + nombreDe(x) + ' de la clase? Se borra su progreso.')) quitar(x.alias); }, 'mini')
        ])
      ]);
    });
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, 'Alumnado'),
      h('div', { class: 'pf-tabla-c' }, h('table', { class: 'pf-tabla' }, [
        h('thead', null, h('tr', null, ['Alumno', 'Estado', 'Puntos', 'Racha', 'Días', 'Guardadas', 'Quiz', 'Corta', ''].map(function (t, i) { return h('th', { class: i >= 2 && i <= 7 ? 'n' : '' }, t); }))),
        h('tbody', null, filas)
      ])),
      h('p', { class: 'pf-nota' }, 'Quiz y Corta muestran el porcentaje de aciertos. «Días» son los días con actividad en la última semana.')
    ]));
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, 'Actividad de los últimos 14 días'),
      h('div', { class: 'pf-barras', role: 'img', 'aria-label': 'Actividad diaria de la clase' }, panel.actividad.map(function (d) { return h('span', { style: 'height:' + Math.round(100 * d.e / max) + '%', title: d.dia + ': ' + d.e + ' acciones, ' + d.a + ' alumnos' }); })),
      h('p', { class: 'pf-nota' }, 'Cada barra es un día; la última es hoy.')
    ]));
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, 'Palabras que más cuestan'),
      panel.fallos.length ? h('ol', { class: 'pf-lista' }, panel.fallos.map(function (f) { return h('li', null, f.palabra + ' — ' + f.pct + ' % de fallos (' + f.fallos + ' de ' + f.intentos + ', ' + f.alumnos + ' alumnos)'); })) : h('p', null, 'Todavía no hay suficientes respuestas (se necesitan al menos 5 por palabra).'),
      h('h2', { style: 'margin-top:1rem' }, 'Palabras más guardadas'),
      panel.masGuardadas.length ? h('ol', { class: 'pf-lista' }, panel.masGuardadas.map(function (f) { return h('li', null, f.palabra + ' (' + f.n + ')'); })) : h('p', null, 'Aún no hay palabras guardadas.')
    ]));
    APP.appendChild(h('section', { class: 'pf-caja pf-noprint' }, [
      h('h2', null, 'Tu enlace privado'),
      h('div', { class: 'pf-llave' }, sinProto(enlace())),
      h('div', { class: 'pf-fila' }, [
        btn(COMPARTE, compartir),
        btn('Cerrar el panel', function () { token = null; history.replaceState(null, '', location.pathname); vistaCrear(); }),
        btn('Borrar la clase…', borrar, 'peligro')
      ])
    ]));
  }

  function csvPanel() {
    var cab = ['Alumno', 'Alias', 'Estado', 'Puntos', 'Racha', 'Mejor racha', 'Días activos (7)', 'Palabras guardadas', 'Quiz intentos', 'Quiz aciertos', 'Corta intentos', 'Corta limpias', 'Último día'];
    var f = panel.alumnos.map(function (x) { return [nombresMem[x.id] || '', x.alias, ESTADO[x.estado], x.puntos, x.racha, x.mejor, x.dias7, x.guardadas, x.quizN, x.quizOk, x.cortaN, x.cortaL, x.ultimo]; });
    descarga('resultados ' + panel.clase.nombre.replace(/[^\wáéíóúñü ]/gi, '') + '.csv', '﻿' + [cab].concat(f).map(function (r) { return r.map(csvCelda).join(';'); }).join('\r\n'), 'text/csv;charset=utf-8');
  }
  function anadir() {
    var n = parseInt(prompt('¿Cuántas fichas nuevas quieres añadir? (1 a 80)', '1'), 10);
    if (!(n >= 1 && n <= 80)) return;
    api('mas_tarjetas', { token: token, n: n }).then(function (r) {
      limpia(); APP.appendChild(bloqueFichas('Fichas nuevas', r.tarjetas.map(function (t) { return { alias: t.alias, codigo: t.codigo, nombre: '' }; }), panel.clase.nombre));
      APP.appendChild(h('div', { class: 'pf-fila pf-noprint' }, [btn('Volver al panel', function () { cargaPanel(); }, 'prim')]));
    }).catch(function (e) { alert(e.message); });
  }
  function nuevoCodigo(x) {
    if (!confirm('Se generará un código nuevo para ' + nombreDe(x) + ' y el anterior dejará de valer. ¿Seguir?')) return;
    api('nuevo_codigo', { token: token, alias: x.alias }).then(function (r) {
      limpia(); APP.appendChild(bloqueFichas('Código nuevo', [{ id: r.id, alias: r.alias, codigo: r.codigo, nombre: nombresMem[r.id] || '' }], panel.clase.nombre));
      APP.appendChild(h('div', { class: 'pf-fila pf-noprint' }, [btn('Volver al panel', function () { cargaPanel(); }, 'prim')]));
    }).catch(function (e) { alert(e.message); });
  }
  function quitar(alias) { api('quitar', { token: token, alias: alias }).then(function () { cargaPanel('Alumno quitado.'); }).catch(function (e) { alert(e.message); }); }
  function borrar() {
    var t = prompt('Vas a borrar la clase y todo su progreso. No se puede deshacer.\nPara confirmar, escribe el nombre exacto de la clase:\n' + panel.clase.nombre);
    if (t == null) return;
    api('clase_borrar', { token: token, confirmo: t }).then(function () {
      var g = lee(KG, []).filter(function (c) { return c.token !== token; }); pon(KG, g);
      var m = lee(KN, {}); delete m[token.slice(0, 12)]; pon(KN, m);
      token = null; history.replaceState(null, '', location.pathname); vistaCrear('La clase se ha borrado.');
    }).catch(function (e) { alert(e.message); });
  }

  /* ---------- arranque ---------- */
  function arranca() {
    var t = location.hash.replace(/^#/, '');
    if (/^[A-Za-z0-9_-]{20,80}$/.test(t)) { token = t; cargaPanel(); } else { token = null; vistaCrear(); }
  }
  window.addEventListener('hashchange', function () { if (location.hash.replace(/^#/, '') !== token) arranca(); });
  arranca();
})();
