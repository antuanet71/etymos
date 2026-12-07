/* étymos · panel del profe. Todo lo que se escribe aquí (nombres) se queda en este navegador.
   El servidor solo recibe el centro, la localidad, el nombre de la clase, el curso y cuántas fichas hacen falta. */
(function () {
  'use strict';
  var APP = document.getElementById('app');
  var API = '../api/?a=';
  var KG = 'etymos-profe-clases';           // clases recordadas en este navegador (opcional)
  var KN = 'etymos-profe-nombres';          // nombres por alias (opcional, solo en este navegador)
  var token = null, nombresMem = {}, panel = null, selClase = 0;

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
    if (navigator.share) { navigator.share({ title: 'étymos · mi código de profe', text: 'Mi código de profe en étymos: ' + fmt(token) + ' (es privado: no lo compartas con el alumnado)', url: u }).catch(function () {}); }
    else if (navigator.clipboard) { navigator.clipboard.writeText(u).then(function () { ev.target.textContent = 'Copiado'; }); }
  }
  var COMPARTE = navigator.share ? 'Compartir mi código' : 'Copiar enlace';
  function fmt(c) { return String(c).replace(/(.{3})(?=.)/g, '$1-'); }
  function soloCod(v, n) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, n); }
  function esCodProfe(v) { return /^[A-HJ-NP-Z2-9]{9}$/.test(soloCod(v, 12)); }
  /* campo de código: mayúsculas, solo letras y números y guion automático cada tres */
  function campoCodigo(id, n) {
    var inp = h('input', { type: 'text', id: id, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', inputmode: 'text', maxlength: String(n + Math.floor((n - 1) / 3)), placeholder: n === 9 ? 'K7M-2PQ-H4X' : 'K7M-2PQ' });
    inp.addEventListener('input', function (ev) {
      var borra = ev && ev.inputType && ev.inputType.indexOf('delete') === 0, l = soloCod(inp.value, n), o = fmt(l);
      if (!borra && l.length % 3 === 0 && l.length > 0 && l.length < n) o += '-';
      inp.value = o;
    });
    return inp;
  }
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
  function enlace() { return location.origin + location.pathname + '#' + fmt(token); }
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
        h('div', { class: 'cod' }, fmt(t.codigo)),
        h('div', { class: 'gu' }, 'Guárdalo bien o apúntalo en tu agenda')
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

  /* ---------- pantalla: entrar o crear ---------- */
  function datosClase(titulo, boton, alCrear, conCentro, salida0) {
    var centro = conCentro ? h('input', { type: 'text', id: 'cCen', maxlength: '60', placeholder: 'Por ejemplo: Escolapias' }) : null;
    var loc = conCentro ? h('input', { type: 'text', id: 'cLoc', maxlength: '60', placeholder: 'Por ejemplo: Astorga' }) : null;
    var nom = h('input', { type: 'text', id: 'cNom', maxlength: '40', placeholder: 'Por ejemplo: 1º ESO A Biología' });
    var cur = h('select', { id: 'cCur' }, [1, 2, 3, 4, 5, 6, 0].map(function (c) { return h('option', { value: c }, cursoTxt(c)); }));
    var nombres = h('textarea', { id: 'cNombres', placeholder: 'Ana García\nLuis Pérez\n…' });
    var cuantos = h('input', { type: 'number', id: 'cN', min: '1', max: '80', value: '25' });
    var guarN = h('input', { type: 'checkbox', id: 'cGN', checked: true });
    var salida = h('p', { class: 'pf-mal', role: 'alert' }, salida0 || '');
    var crear = btn(boton, function () {
      var lineas = nombres.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
      var n = lineas.length || parseInt(cuantos.value, 10);
      if (!nom.value.trim()) { salida.textContent = 'Ponle un nombre a la clase.'; nom.focus(); return; }
      if (!(n >= 1 && n <= 80)) { salida.textContent = 'Indica entre 1 y 80 alumnos.'; return; }
      crear.disabled = true; salida.textContent = 'Creando…'; salida.className = 'pf-nota';
      var cuerpo = { nombre: nom.value.trim(), curso: parseInt(cur.value, 10), n: n };
      if (conCentro) { cuerpo.centro = centro.value.trim(); cuerpo.localidad = loc.value.trim(); } else cuerpo.token = token;
      api('clase_crear', cuerpo).then(function (r) {
        var nuevo = !token; token = r.token;
        var tarjetas = r.tarjetas.map(function (t, i) { return { id: t.id, alias: t.alias, codigo: t.codigo, nombre: lineas[i] || '' }; });
        if (guarN.checked && lineas.length) { var m = lee(KN, {}); m[token] = Object.assign(m[token] || {}, tarjetas.reduce(function (a, t) { if (t.nombre) a[t.id] = t.nombre; return a; }, {})); pon(KN, m); }
        alCrear(r, tarjetas, nuevo, centro ? centro.value.trim() : '');
      }).catch(function (e) { crear.disabled = false; salida.className = 'pf-mal'; salida.textContent = e.message; });
    }, 'prim');
    var caja = h('section', { class: 'pf-caja' }, [
      h('h2', null, titulo),
      h('p', null, 'Cada alumno recibe una ficha con un código personal de 6 letras y números. Al entrar elige su alias entre las piezas de étymos (como cardio o aero). En el servidor no se guarda ningún nombre ni correo: solo el alias y su progreso.')
    ].concat(conCentro ? [
      h('label', { for: 'cCen' }, 'Centro (opcional)'), centro,
      h('label', { for: 'cLoc' }, 'Localidad (opcional)'), loc
    ] : []).concat([
      h('label', { for: 'cNom' }, 'Nombre de la clase'), nom,
      h('label', { for: 'cCur' }, 'Curso'), cur,
      h('label', { for: 'cNombres' }, 'Nombres del alumnado (opcional, uno por línea)'), nombres,
      h('p', { class: 'pf-nota' }, 'Pega aquí la lista de tu clase para que cada ficha lleve su nombre. Los nombres se quedan en este navegador: no se envían a ningún sitio. Si no los pones, saldrán fichas en blanco para repartir.'),
      h('label', { for: 'cN' }, 'Si no pones nombres: ¿cuántas fichas?'), cuantos,
      h('div', { class: 'pf-fila' }, [guarN, h('label', { for: 'cGN', style: 'margin:0;font-weight:400' }, 'Recordar los nombres en este navegador para verlos junto a cada alias en el panel')]),
      h('div', { class: 'pf-fila' }, [crear]), salida
    ]));
    return caja;
  }
  function vistaCrear(msg) {
    document.title = 'étymos · panel del profe';
    limpia(); token = null;
    var cod = campoCodigo('pCod', 9);
    var sal = h('p', { class: 'pf-mal', role: 'alert' }, msg || '');
    var entrar = function () {
      if (!esCodProfe(cod.value)) { sal.textContent = 'El código de profe tiene 9 letras y números.'; cod.focus(); return; }
      location.hash = fmt(soloCod(cod.value, 9));
    };
    cod.addEventListener('keydown', function (e) { if (e.key === 'Enter') entrar(); });
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, '¿Ya tienes tu código de profe?'),
      h('label', { for: 'pCod' }, 'Tu código (9 letras y números)'), cod,
      h('div', { class: 'pf-fila' }, [btn('Entrar a mi panel', entrar, 'prim')]), sal,
      h('p', { class: 'pf-nota' }, 'Es la llave de tus clases: no hay correo ni contraseña que recuperar, así que apúntalo en tu agenda.')
    ]));
    var guardadas = lee(KG, []);
    if (guardadas.length) APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, 'Guardado en este navegador'),
      h('ul', { class: 'pf-lista' }, guardadas.map(function (c) { return h('li', null, [h('a', { href: '#' + fmt(c.token) }, c.nombre || fmt(c.token))]); })),
      h('div', { class: 'pf-fila' }, [btn('Olvidar', function () { localStorage.removeItem(KG); vistaCrear(); })])
    ]));
    APP.appendChild(datosClase('Crear mi primera clase', 'Crear clase y fichas', vistaLlave, true));
  }

  /* ---------- pantalla: código de profe + fichas recién creadas ---------- */
  function vistaLlave(r, tarjetas, nuevo, centro) {
    document.title = 'étymos · ' + r.clase.nombre;
    limpia();
    var rec = h('input', { type: 'checkbox', id: 'cRec' });
    if (nuevo) {
      rec.addEventListener('change', function () {
        var g = lee(KG, []).filter(function (c) { return c.token !== token; });
        if (rec.checked) g.push({ nombre: centro || 'Mi espacio de profe', token: token }); pon(KG, g);
      });
      APP.appendChild(h('section', { class: 'pf-caja pf-noprint' }, [
        h('h2', null, 'Clase «' + r.clase.nombre + '» creada'),
        h('p', { class: 'pf-mal' }, 'Este es tu código de profe. Apúntalo en tu agenda: es la única llave de tus clases.'),
        h('div', { class: 'pf-llave pf-cod-profe' }, fmt(token)),
        h('p', { class: 'pf-nota' }, 'Para volver a entrar: ' + sinProto(location.origin + location.pathname) + ' y escribe el código (o abre ' + sinProto(enlace()) + '). Puedes crear más clases desde el panel. Cualquiera que tenga el código puede ver el panel, así que no lo compartas con el alumnado. Si lo pierdes no se puede recuperar. Tus clases se borran solas el ' + fechaEs(r.caduca) + '.'),
        h('div', { class: 'pf-fila' }, [btn(COMPARTE, compartir, 'prim'), btn('Ir al panel', function () { selClase = r.clase.id; cargaPanel(); })]),
        h('div', { class: 'pf-fila' }, [rec, h('label', { for: 'cRec', style: 'margin:0;font-weight:400' }, 'Recordar mi código en este navegador (no lo marques en un ordenador compartido)')])
      ]));
    } else {
      APP.appendChild(h('section', { class: 'pf-caja pf-noprint' }, [
        h('h2', null, 'Clase «' + r.clase.nombre + '» creada'),
        h('div', { class: 'pf-fila' }, [btn('Ir al panel', function () { selClase = r.clase.id; cargaPanel(); }, 'prim')])
      ]));
    }
    location.hash = fmt(token);
    APP.appendChild(bloqueFichas('Fichas del alumnado', tarjetas, r.clase.nombre));
  }
  function vistaNuevaClase() {
    limpia();
    APP.appendChild(h('div', { class: 'pf-fila pf-noprint' }, [btn('← Volver al panel', function () { cargaPanel(); })]));
    APP.appendChild(datosClase('Nueva clase', 'Crear clase y fichas', vistaLlave, false));
  }

  /* ---------- pantalla: panel ---------- */
  function cargaPanel(msg) {
    document.title = 'étymos · panel del profe';
    limpia(); APP.appendChild(h('p', null, 'Cargando el panel…'));
    api('panel', { token: token, clase_id: selClase }).then(function (p) { panel = p; selClase = p.sel; nombresMem = (lee(KN, {})[token]) || {}; vistaPanel(msg); })
      .catch(function (e) {
        if (e.estado === 401) { history.replaceState(null, '', location.pathname); vistaCrear('Ese código no es válido o ya no existe.'); }
        else if (e.estado === 404) { selClase = 0; cargaPanel(); }
        else { limpia(); APP.appendChild(h('section', { class: 'pf-caja' }, [h('p', { class: 'pf-mal' }, e.message), btn('Reintentar', function () { cargaPanel(); })])); }
      });
  }
  function nombreDe(x) { return nombresMem[x.id] ? nombresMem[x.id] + ' (' + x.alias + ')' : x.alias; }
  function pct(a, b) { return b ? Math.round(100 * a / b) + ' %' : '–'; }
  var ESTADO = { activo: 'activo', flojo: 'flojo', inactivo: 'inactivo', sinentrar: 'sin entrar' };
  function claseDe(id) { return panel.clases.filter(function (c) { return c.id === id; })[0]; }
  function etqClase(c) { return c.nombre + ' · ' + cursoTxt(c.curso); }

  function vistaPanel(msg) {
    limpia();
    var al = panel.alumnos, hoy = al.filter(function (x) { return x.hoy; }).length, sem = al.filter(function (x) { return x.dias7 > 0; }).length;
    var max = Math.max.apply(null, panel.actividad.map(function (d) { return d.e; }).concat([1]));
    var varias = panel.clases.length > 1, actual = panel.sel ? claseDe(panel.sel) : null;
    var lugar = [panel.espacio.centro, panel.espacio.localidad].filter(Boolean).join(' · ');
    if (msg) APP.appendChild(h('p', { class: 'pf-bien', role: 'status' }, msg));
    var filtro = h('div', { class: 'pf-clases pf-noprint', role: 'group', 'aria-label': 'Filtrar por clase' },
      (varias ? [h('button', { type: 'button', class: 'pf-chip', 'aria-pressed': String(!panel.sel), onclick: function () { selClase = 0; cargaPanel(); } }, 'Todas (' + panel.clases.reduce(function (a, c) { return a + c.alumnos; }, 0) + ')')] : [])
        .concat(panel.clases.map(function (c) { return h('button', { type: 'button', class: 'pf-chip', 'aria-pressed': String(panel.sel === c.id), onclick: function () { selClase = c.id; cargaPanel(); } }, c.nombre + ' (' + c.alumnos + ')'); }))
        .concat([h('button', { type: 'button', class: 'pf-chip nueva', onclick: vistaNuevaClase }, '+ Nueva clase')]));
    var unica = actual || (panel.clases.length === 1 ? panel.clases[0] : null);
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, actual ? etqClase(actual) : varias ? 'Todas mis clases' : etqClase(panel.clases[0])),
      lugar ? h('p', { class: 'pf-nota', style: 'margin-top:-.4rem' }, lugar) : null,
      filtro,
      h('div', { class: 'pf-res' }, [
        h('div', null, [h('b', null, al.length), 'alumnos']),
        h('div', null, [h('b', null, hoy), 'han jugado hoy']),
        h('div', null, [h('b', null, sem), 'esta semana']),
        h('div', null, [h('b', null, al.filter(function (x) { return x.estado === 'inactivo' || x.estado === 'sinentrar'; }).length), 'sin actividad reciente'])
      ]),
      h('p', { class: 'pf-nota' }, 'Tus clases se borran solas el ' + fechaEs(panel.espacio.caduca) + '.'),
      h('div', { class: 'pf-fila pf-noprint' }, [
        btn('Actualizar', function () { cargaPanel(); }),
        unica ? btn('Añadir alumnos', function () { anadir(unica); }) : null,
        btn('Descargar resultados (CSV)', csvPanel),
        btn('Imprimir', function () { window.print(); })
      ])
    ]));
    var filas = al.map(function (x) {
      return h('tr', null, [
        h('td', { class: 'pf-al' }, (nombresMem[x.id] ? [nombresMem[x.id], h('small', null, x.alias)] : [x.alias]).concat(!panel.sel && varias ? [h('small', null, claseDe(x.clase_id).nombre)] : [])),
        h('td', null, h('span', { class: 'pf-est ' + x.estado }, ESTADO[x.estado])),
        h('td', { class: 'n' }, x.puntos), h('td', { class: 'n' }, x.racha), h('td', { class: 'n' }, x.dias7 + '/7'),
        h('td', { class: 'n' }, x.guardadas), h('td', { class: 'n' }, pct(x.quizOk, x.quizN)), h('td', { class: 'n' }, pct(x.cortaL, x.cortaN)),
        h('td', { class: 'pf-noprint pf-acc' }, [
          btn('código nuevo', function () { nuevoCodigo(x); }, 'mini'),
          ' ', btn('quitar', function () { if (confirm('¿Quitar a ' + nombreDe(x) + ' de la clase? Se borra su progreso.')) quitar(x); }, 'mini')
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
      h('div', { class: 'pf-barras', role: 'img', 'aria-label': 'Actividad diaria' }, panel.actividad.map(function (d) { return h('span', { style: 'height:' + Math.round(100 * d.e / max) + '%', title: d.dia + ': ' + d.e + ' acciones, ' + d.a + ' alumnos' }); })),
      h('p', { class: 'pf-nota' }, 'Cada barra es un día; la última es hoy.')
    ]));
    APP.appendChild(h('section', { class: 'pf-caja' }, [
      h('h2', null, 'Palabras que más cuestan'),
      panel.fallos.length ? h('ol', { class: 'pf-lista' }, panel.fallos.map(function (f) { return h('li', null, f.palabra + ' — ' + f.pct + ' % de fallos (' + f.fallos + ' de ' + f.intentos + ', ' + f.alumnos + ' alumnos)'); })) : h('p', null, 'Todavía no hay suficientes respuestas (se necesitan al menos 5 por palabra).'),
      h('h2', { style: 'margin-top:1rem' }, 'Palabras más guardadas'),
      panel.masGuardadas.length ? h('ol', { class: 'pf-lista' }, panel.masGuardadas.map(function (f) { return h('li', null, f.palabra + ' (' + f.n + ')'); })) : h('p', null, 'Aún no hay palabras guardadas.')
    ]));
    APP.appendChild(h('section', { class: 'pf-caja pf-noprint' }, [
      h('h2', null, 'Tu código de profe'),
      h('div', { class: 'pf-llave pf-cod-profe' }, fmt(token)),
      h('div', { class: 'pf-fila' }, [
        btn(COMPARTE, compartir),
        btn('Cerrar el panel', function () { history.replaceState(null, '', location.pathname); selClase = 0; vistaCrear(); }),
        unica ? btn('Borrar la clase…', function () { borrar(unica); }, 'peligro') : null
      ]),
      varias && !unica ? h('p', { class: 'pf-nota' }, 'Para añadir alumnos o borrar una clase, elige antes esa clase arriba.') : null
    ]));
  }

  function csvPanel() {
    var cab = ['Clase', 'Alumno', 'Alias', 'Estado', 'Puntos', 'Racha', 'Mejor racha', 'Días activos (7)', 'Palabras guardadas', 'Quiz intentos', 'Quiz aciertos', 'Corta intentos', 'Corta limpias', 'Último día'];
    var f = panel.alumnos.map(function (x) { return [claseDe(x.clase_id).nombre, nombresMem[x.id] || '', x.alias, ESTADO[x.estado], x.puntos, x.racha, x.mejor, x.dias7, x.guardadas, x.quizN, x.quizOk, x.cortaN, x.cortaL, x.ultimo]; });
    var etq = panel.sel ? claseDe(panel.sel).nombre : 'todas las clases';
    descarga('resultados ' + etq.replace(/[^\wáéíóúñü ]/gi, '') + '.csv', '﻿' + [cab].concat(f).map(function (r) { return r.map(csvCelda).join(';'); }).join('\r\n'), 'text/csv;charset=utf-8');
  }
  function volver() { return h('div', { class: 'pf-fila pf-noprint' }, [btn('Volver al panel', function () { cargaPanel(); }, 'prim')]); }
  function anadir(c) {
    var n = parseInt(prompt('¿Cuántas fichas nuevas quieres añadir a ' + c.nombre + '? (1 a 80)', '1'), 10);
    if (!(n >= 1 && n <= 80)) return;
    api('mas_tarjetas', { token: token, clase_id: c.id, n: n }).then(function (r) {
      limpia(); APP.appendChild(bloqueFichas('Fichas nuevas', r.tarjetas.map(function (t) { return { alias: t.alias, codigo: t.codigo, nombre: '' }; }), c.nombre));
      APP.appendChild(volver());
    }).catch(function (e) { alert(e.message); });
  }
  function nuevoCodigo(x) {
    if (!confirm('Se generará un código nuevo para ' + nombreDe(x) + ' y el anterior dejará de valer. ¿Seguir?')) return;
    api('nuevo_codigo', { token: token, id: x.id }).then(function (r) {
      limpia(); APP.appendChild(bloqueFichas('Código nuevo', [{ id: r.id, alias: r.alias, codigo: r.codigo, nombre: nombresMem[r.id] || '' }], claseDe(x.clase_id).nombre));
      APP.appendChild(volver());
    }).catch(function (e) { alert(e.message); });
  }
  function quitar(x) { api('quitar', { token: token, id: x.id }).then(function () { cargaPanel('Alumno quitado.'); }).catch(function (e) { alert(e.message); }); }
  function borrar(c) {
    var t = prompt('Vas a borrar la clase y todo su progreso. No se puede deshacer.\nPara confirmar, escribe el nombre exacto de la clase:\n' + c.nombre);
    if (t == null) return;
    api('clase_borrar', { token: token, clase_id: c.id, confirmo: t }).then(function (r) {
      selClase = 0;
      if (!r.quedan) {
        var g = lee(KG, []).filter(function (x) { return x.token !== token; }); pon(KG, g);
        var m = lee(KN, {}); delete m[token]; pon(KN, m);
        history.replaceState(null, '', location.pathname); vistaCrear('La clase se ha borrado.');
      } else cargaPanel('La clase se ha borrado.');
    }).catch(function (e) { alert(e.message); });
  }

  /* ---------- arranque ---------- */
  function arranca() {
    var t = location.hash.replace(/^#/, '');
    if (esCodProfe(t)) { token = soloCod(t, 9); selClase = 0; cargaPanel(); }
    else if (/^[A-Za-z0-9_-]{20,80}$/.test(t)) { history.replaceState(null, '', location.pathname); vistaCrear('Ese enlace es de una versión anterior. Crea tu clase de nuevo para obtener un código de profe de 9 letras.'); }
    else { token = null; vistaCrear(); }
  }
  window.addEventListener('hashchange', function () { if (soloCod(location.hash, 9) !== token) arranca(); });
  arranca();
})();
