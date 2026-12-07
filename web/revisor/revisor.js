/* étymos · revisor. Valorar las palabras de la hoja como tarjetas: arriba = bien, izquierda = eliminar, derecha = a corregir, abajo = deshacer.
   Todo lo que viene de la hoja se pinta con textContent. Cada gesto se guarda en la hoja y las palabras aprobadas se publican solas. */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var indic = document.getElementById('rvGuardado');
  var clave = '';
  try { clave = sessionStorage.getItem('etymos-admin') || ''; } catch (e) {}
  var D = null;                         // { palabras, cursos, hoja }
  var modo = 'palabras';                // palabras | piezas
  var pestana = 'pendientes';
  var sel = {};                         // fila -> { curso, ejemplo } elegidos en la tarjeta antes de decidir
  var forzada = null;                   // tarjeta que vuelve tras «deshacer»: sale la primera
  var saltadas = [];                    // filas que se han saltado en esta sesión
  var deshacer = [];                    // pila de decisiones para volver atrás
  var fallosIA = {};                    // palabra -> motivo por el que la IA no pudo completarla (se ve hasta que se complete)
  var cola = [], enMarcha = false, errores = 0, temporizador = null, hayCambios = false;
  var CURSOS_ETQ = { '1º ESO': '1', '2º ESO': '2', '3º ESO': '3', '4º ESO': '4', '1º Bach': '1B', '2º Bach': '2B' };

  function el(tag, attrs, hijos) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k]; else if (k === 'class') n.className = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k]);
    });
    (hijos || []).forEach(function (h) { if (h) n.appendChild(typeof h === 'string' ? document.createTextNode(h) : h); });
    return n;
  }
  function api(accion, datos, opciones) {
    var cuerpo = Object.assign({ clave: clave }, datos || {});
    return fetch('../api/?a=' + accion, Object.assign({ method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Etymos': '1' }, body: JSON.stringify(cuerpo) }, opciones || {}))
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'Error'); e.estado = r.status; throw e; } return j; }); });
  }
  function apiPieza(t) { var d = { fila: t.fila, clave_pieza: t.clave_pieza }; if (t.estado !== undefined) d.estado = t.estado; if (t.alias !== undefined) d.alias = t.alias; return api('admin_rev_guardar_pieza', d); }
  /* iconos de trazo simple, del color del texto del botón */
  var ICONOS = {
    eliminar: 'M6 6l12 12M18 6L6 18',
    atras: 'M9 7L5 11l4 4M5 11h8a5 5 0 0 1 0 10h-3',
    revisar: 'M6 3v18M6 4h11l-3 4.5 3 4.5H6',
    bien: 'M4 12.5l5 5L20 6.5',
    mas: 'M12 5v14M5 12h14'
  };
  function icono(k) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '26'); s.setAttribute('height', '26'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', ICONOS[k]); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2.6'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    s.appendChild(p); return s;
  }
  function aviso(t, mal) { var a = document.getElementById('rvAviso'); if (a) { a.textContent = t || ''; a.className = 'rv-aviso' + (mal ? ' mal' : ''); } }
  function estadoGuardado(t, mal) { indic.textContent = t || ''; indic.className = 'rv-guardado' + (mal ? ' mal' : ''); }

  /* ---------- entrar ---------- */
  function entrada(texto) {
    app.textContent = '';
    var inp = el('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Clave de administración', placeholder: 'Clave de administración' });
    var ir = function () { clave = inp.value; if (!clave) return; try { sessionStorage.setItem('etymos-admin', clave); } catch (e) {} cargar(); };
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ir(); });
    app.appendChild(el('div', { class: 'rv-clave' }, [el('h2', { text: 'Entrar' }), el('div', {}, [el('div', { class: 'rv-campo' }, [inp]), el('button', { class: 'btn prim', type: 'button', text: 'entrar', onclick: ir })]), el('p', { class: 'rv-aviso' + (texto ? ' mal' : ''), text: texto || '' })]));
    inp.focus();
  }
  function fallo(e) {
    if (e.estado === 401) { clave = ''; try { sessionStorage.removeItem('etymos-admin'); } catch (x) {} return entrada('Clave incorrecta.'); }
    if (e.estado === 503) return entrada('El revisor está apagado: falta admin_clave en la configuración del servidor.');
    app.textContent = '';
    app.appendChild(el('p', { class: 'rv-aviso mal', text: (e.message || 'No se ha podido cargar') + '. ' }));
    app.appendChild(el('button', { class: 'btn', type: 'button', text: 'reintentar', onclick: cargar }));
  }

  function cargar() {
    app.textContent = ''; app.appendChild(el('p', { class: 'rv-aviso', text: 'Cargando la hoja…' }));
    return api('admin_rev_cargar').then(function (j) {
      D = j; ponModo(modo); sel = {}; saltadas = []; deshacer = [];
      return api('admin_propuestas').then(function (r) { D.propuestas = r.propuestas || []; }, function () { D.propuestas = []; }).then(pintar);
    }).catch(fallo);
  }

  /* ---------- qué tarjetas hay en cada pestaña ---------- */
  function conDatos(w) { return !!(w.p1 && w.p2); }
  var FILTROS_W = {
    pendientes: function (w) { return w.estado === 'pendiente' && conDatos(w); },
    corregir: function (w) { return w.estado === 'revisar'; },
    sincurso: function (w) { return w.estado === 'ok' && !w.curso && !w.ejemplo; }
  };
  var FILTROS_P = {
    propuestas: function (w) { return w.estado === 'propuesta'; },
    sinvalidar: function (w) { return w.estado === 'pendiente'; },
    corregir: function (w) { return w.estado === 'revisar'; }
  };
  var FILTROS = FILTROS_W;
  function items() { return modo === 'piezas' ? (D.piezas || []) : D.palabras; }
  function ponModo(m) { modo = m; FILTROS = m === 'piezas' ? FILTROS_P : FILTROS_W; pestana = m === 'piezas' ? 'propuestas' : 'pendientes'; forzada = null; }
  function lista(p) {
    var l = items().filter(FILTROS[p]);
    var s = l.filter(function (w) { return saltadas.indexOf(w.fila) >= 0; });
    var r = l.filter(function (w) { return saltadas.indexOf(w.fila) < 0; }).concat(s);
    var f = r.filter(function (w) { return w.fila === forzada; })[0];
    return f ? [f].concat(r.filter(function (w) { return w !== f; })) : r;
  }
  function cuenta(p) { return items().filter(FILTROS[p]).length; }
  function porFila(f) { return items().filter(function (w) { return w.fila === f; })[0]; }

  /* ---------- pantalla ---------- */
  function pintar() {
    app.textContent = '';
    var nombres = modo === 'piezas' ? { propuestas: 'Propuestas', sinvalidar: 'Sin validar', corregir: 'Corregir' } : { pendientes: 'Pendientes', corregir: 'Corregir', sincurso: 'Sin curso' };
    app.appendChild(el('div', { class: 'rv-tabs rv-modo', role: 'group', 'aria-label': 'Qué se revisa' }, [['palabras', 'Palabras'], ['piezas', 'Prefijos y sufijos']].map(function (m) {
      return el('button', { class: 'btn', type: 'button', 'aria-pressed': m[0] === modo ? 'true' : 'false', text: m[1], onclick: function () { if (modo !== m[0]) { ponModo(m[0]); pintar(); } } });
    })));
    var tabs = el('div', { class: 'rv-tabs', role: 'group', 'aria-label': 'Qué revisar' }, Object.keys(nombres).map(function (k) {
      return el('button', { class: 'btn', type: 'button', 'aria-pressed': k === pestana ? 'true' : 'false', text: nombres[k] + ' ' + cuenta(k), onclick: function () { pestana = k; pintar(); } });
    }));
    app.appendChild(tabs);
    app.appendChild(el('p', { id: 'rvAviso', class: 'rv-aviso' }));
    var l = lista(pestana), w = l[0];
    var pila = el('div', { class: 'rv-pila' });
    app.appendChild(pila);
    if (!w) {
      pila.appendChild(el('p', { class: 'rv-vacio', text: pestana === 'corregir' ? 'Nada por corregir.' : modo === 'piezas' ? 'No quedan piezas en esta lista.' : pestana === 'pendientes' ? 'No quedan palabras pendientes.' : 'Todas las palabras aprobadas tienen curso o son solo ejemplo.' }));
    } else {
      pila.appendChild(modo === 'piezas' ? cartaPieza(w) : carta(w));
    }
    app.appendChild(acciones(w));
    if (modo === 'palabras') { app.appendChild(buzon()); app.appendChild(nueva()); }
    app.appendChild(pie());
  }

  function parte(clv, sig, idioma) {
    return el('div', { class: 'rv-parte' }, [el('b', { text: clv }), el('span', {}, [el('small', { text: (idioma === 'latín' ? 'lat. ' : idioma === 'griego' ? 'gr. ' : '') }), sig])]);
  }
  function carta(w) {
    var c = el('div', { class: 'rv-carta', tabindex: '0', 'aria-label': 'Tarjeta de ' + w.palabra });
    c.appendChild(el('div', { class: 'rv-pal', text: w.palabra }));
    c.appendChild(el('div', { class: 'rv-partes' }, [parte(w.p1, w.s1, w.o1), el('div', { class: 'rv-barra' }), parte(w.p2, w.s2, w.o2)]));
    if (w.lit) c.appendChild(el('p', { class: 'rv-t' }, [el('em', { text: 'Literalmente: ' }), w.lit]));
    if (w.uso) c.appendChild(el('p', { class: 'rv-t' }, [el('em', { text: 'Hoy: ' }), w.uso]));
    if (w.nota) c.appendChild(el('p', { class: 'rv-nota', text: w.nota }));
    var s = sel[w.fila] || { curso: w.curso, ejemplo: w.ejemplo };
    c.appendChild(chips(w, s, c));
    ['bien', 'eliminar', 'revisar', 'deshacer'].forEach(function (k) { c.appendChild(el('div', { class: 'rv-sello ' + k, 'aria-hidden': 'true', text: k === 'revisar' ? 'corregir' : k })); });
    gestos(c, w);
    return c;
  }
  function cartaPieza(w) {
    var c = el('div', { class: 'rv-carta', tabindex: '0', 'aria-label': 'Tarjeta de ' + w.forma });
    c.appendChild(el('div', { class: 'rv-pal', text: w.forma }));
    c.appendChild(el('p', { class: 'rv-t' }, [el('em', { text: (w.tipo || 'pieza') + (w.idioma ? ' · ' + w.idioma : '') + ': ' }), w.significado]));
    if (w.ejemplos) c.appendChild(el('p', { class: 'rv-t' }, [el('em', { text: 'Ejemplos: ' }), w.ejemplos]));
    if (w.variantes) c.appendChild(el('p', { class: 'rv-t' }, [el('em', { text: 'Variantes: ' }), w.variantes]));
    if (w.nota) c.appendChild(el('p', { class: 'rv-nota', text: w.nota }));
    var al = (sel[w.fila] || { alias: w.alias }).alias;
    var fila = el('div', { class: 'rv-cursos' }, [el('button', { class: 'btn solo', type: 'button', 'aria-pressed': al ? 'true' : 'false', text: 'alias (sale como otra forma)',
      onclick: function (ev) { ev.stopPropagation(); sel[w.fila] = { alias: !al }; pintar(); } })]);
    c.appendChild(fila);
    ['bien', 'eliminar', 'revisar', 'deshacer'].forEach(function (k) { c.appendChild(el('div', { class: 'rv-sello ' + k, 'aria-hidden': 'true', text: k === 'revisar' ? 'corregir' : k })); });
    gestos(c, w);
    return c;
  }
  function chips(w, s) {
    var fila = el('div', { class: 'rv-cursos', role: 'group', 'aria-label': 'Curso' });
    D.cursos.forEach(function (cu) {
      fila.appendChild(el('button', { class: 'btn', type: 'button', 'aria-pressed': s.curso === cu ? 'true' : 'false', text: CURSOS_ETQ[cu] || cu, 'aria-label': cu,
        onclick: function (ev) { ev.stopPropagation(); elegir(w, s.curso === cu ? { curso: '', ejemplo: false } : { curso: cu, ejemplo: false }); } }));
    });
    fila.appendChild(el('button', { class: 'btn solo', type: 'button', 'aria-pressed': s.ejemplo ? 'true' : 'false', text: 'solo ejemplo',
      onclick: function (ev) { ev.stopPropagation(); elegir(w, s.ejemplo ? { curso: '', ejemplo: false } : { curso: '', ejemplo: true }); } }));
    return fila;
  }
  function elegir(w, s) { sel[w.fila] = s; pintar(); }

  function acciones(w) {
    var b = function (cls, simbolo, etq, f) { var x = el('button', { class: 'btn ' + cls, type: 'button', 'aria-label': etq, title: etq, onclick: f }, [icono(cls)]); if (!w && cls !== 'atras') x.disabled = true; return x; };
    var barra = el('div', { class: 'rv-acciones' }, [
      b('eliminar', '', 'eliminar', function () { decidir(w, 'eliminar'); }),
      b('atras', '', 'deshacer', function () { volver(); }),
      b('revisar', '', 'a corregir', function () { decidir(w, 'revisar'); }),
      b('bien', '', 'bien', function () { decidir(w, 'bien'); })]);
    barra.querySelector('.atras').disabled = !deshacer.length;
    return barra;
  }

  /* ---------- gestos: arrastrar, mantener pulsado = solo ejemplo ---------- */
  function gestos(c, w) {
    var x0 = 0, y0 = 0, dx = 0, dy = 0, activo = false, largo = null, movido = false;
    var sellos = { bien: c.querySelector('.bien'), eliminar: c.querySelector('.eliminar'), revisar: c.querySelector('.revisar'), deshacer: c.querySelector('.deshacer') };
    function sellar() {
      var ax = Math.abs(dx), ay = Math.abs(dy), f = Math.min(1, Math.max(ax, ay) / 90);
      Object.keys(sellos).forEach(function (k) { sellos[k].style.opacity = 0; });
      var k = ax > ay ? (dx > 0 ? 'revisar' : 'eliminar') : (dy < 0 ? 'bien' : 'deshacer');
      if (Math.max(ax, ay) > 15) sellos[k].style.opacity = f;
    }
    c.addEventListener('pointerdown', function (ev) {
      if (ev.target.closest('button')) return;
      activo = true; movido = false; x0 = ev.clientX; y0 = ev.clientY; dx = dy = 0; c.classList.remove('vuelta');
      try { c.setPointerCapture(ev.pointerId); } catch (e) {}
      if (modo === 'palabras') largo = setTimeout(function () { if (!movido) { largo = null; activo = false; elegir(w, ((sel[w.fila] || { ejemplo: w.ejemplo }).ejemplo) ? { curso: '', ejemplo: false } : { curso: '', ejemplo: true }); } }, 650);
    });
    c.addEventListener('pointermove', function (ev) {
      if (!activo) return;
      dx = ev.clientX - x0; dy = ev.clientY - y0;
      if (Math.abs(dx) + Math.abs(dy) > 8) { movido = true; if (largo) { clearTimeout(largo); largo = null; } }
      c.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + dx / 25 + 'deg)'; sellar();
    });
    function soltar() {
      if (!activo) return; activo = false; if (largo) { clearTimeout(largo); largo = null; }
      var ax = Math.abs(dx), ay = Math.abs(dy), U = 90;
      if (Math.max(ax, ay) >= U) {
        var k = ax > ay ? (dx > 0 ? 'revisar' : 'eliminar') : (dy < 0 ? 'bien' : 'deshacer');
        if (k === 'deshacer') { vuelta(); volver(); return; }
        decidir(w, k, c, dx, dy);
      } else vuelta();
    }
    function vuelta() { c.classList.add('vuelta'); c.style.transform = ''; Object.keys(sellos).forEach(function (k) { sellos[k].style.opacity = 0; }); }
    c.addEventListener('pointerup', soltar); c.addEventListener('pointercancel', soltar);
    c.addEventListener('keydown', function (ev) {
      var m = { ArrowUp: 'bien', ArrowLeft: 'eliminar', ArrowRight: 'revisar' }[ev.key];
      if (m) { ev.preventDefault(); decidir(w, m); } else if (ev.key === 'ArrowDown') { ev.preventDefault(); volver(); }
    });
  }

  /* ---------- decidir ---------- */
  function decidir(w, que, carta, dx, dy) {
    if (!w) return;
    var s = sel[w.fila] || { curso: w.curso, ejemplo: w.ejemplo };
    var cambios = null;
    if (modo === 'piezas') return decidirPieza(w, que, carta, dx, dy);
    if (que === 'eliminar') cambios = { estado: 'descartada' };
    else if (que === 'revisar') {
      if (pestana === 'corregir') { saltadas.push(w.fila); return fuera(carta, dx, dy); }          // en «Corregir», a la derecha = saltar
      cambios = { estado: 'revisar' };
    } else if (que === 'bien') {
      if (pestana === 'sincurso' && !s.curso && !s.ejemplo) { aviso('Elige un curso o «solo ejemplo» antes de aprobar.', true); vuelta0(carta); return; }
      cambios = { estado: 'ok', curso: s.curso || '', ejemplo: !!s.ejemplo };
    }
    if (forzada === w.fila) forzada = null;
    var previo = { estado: w.estado, curso: w.curso || '', ejemplo: !!w.ejemplo };
    deshacer.push({ fila: w.fila, palabra: w.palabra, previo: previo });
    Object.assign(w, cambios); delete sel[w.fila];
    guardar(w.fila, w.palabra, cambios);
    fuera(carta, dx, dy);
  }
  function decidirPieza(w, que, carta, dx, dy) {
    var al = (sel[w.fila] || { alias: w.alias }).alias, cambios;
    if (que === 'eliminar') cambios = { estado: 'descartada' };
    else if (que === 'revisar') { if (pestana === 'corregir') { saltadas.push(w.fila); return fuera(carta, dx, dy); } cambios = { estado: 'revisar' }; }
    else cambios = { estado: 'ok', alias: !!al };
    if (forzada === w.fila) forzada = null;
    deshacer.push({ modo: 'piezas', fila: w.fila, palabra: w.forma, clave: w.clave, previo: { estado: w.estado, alias: !!w.alias } });
    Object.assign(w, cambios); delete sel[w.fila];
    guardar(w.fila, w.forma, cambios, w.clave);
    fuera(carta, dx, dy);
  }
  function vuelta0(c) { if (c) { c.classList.add('vuelta'); c.style.transform = ''; Array.prototype.forEach.call(c.querySelectorAll('.rv-sello'), function (s) { s.style.opacity = 0; }); } }
  function fuera(c, dx, dy) {
    if (!c) return pintar();
    var ax = Math.abs(dx || 0), ay = Math.abs(dy || 0), mx = ax >= ay ? (dx > 0 ? 1 : -1) * 500 : 0, my = ax >= ay ? 0 : (dy < 0 ? -1 : 1) * 500;
    c.classList.add('vuela'); c.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
    setTimeout(pintar, 200);
  }
  function volver() {
    var u = deshacer.pop(); if (!u) return;
    if ((u.modo || 'palabras') !== modo) ponModo(u.modo || 'palabras');
    var w = porFila(u.fila); if (!w) return;
    Object.assign(w, u.previo);
    var i = saltadas.indexOf(u.fila); if (i >= 0) saltadas.splice(i, 1);
    if (modo === 'piezas') guardar(u.fila, u.palabra, { estado: u.previo.estado, alias: u.previo.alias }, u.clave);
    else guardar(u.fila, u.palabra, { estado: u.previo.estado, curso: u.previo.curso, ejemplo: u.previo.ejemplo });
    // vuelve a la pestaña donde estaba la tarjeta
    pestana = Object.keys(FILTROS).filter(function (k) { return FILTROS[k](w); })[0] || pestana;
    forzada = w.fila; pintar();
  }

  /* ---------- guardar en la hoja (de una en una) y publicar al terminar ---------- */
  function guardar(fila, palabra, cambios, clv) {
    cola.push(Object.assign({ fila: fila, palabra: palabra }, clv ? { clave_pieza: clv } : {}, cambios));
    hayCambios = true; estadoGuardado('guardando…'); procesar();
  }
  function procesar() {
    if (enMarcha) return;
    var t = cola.shift();
    if (!t) { estadoGuardado(errores ? 'hay errores' : 'guardado', !!errores); programaPublicar(); return; }
    enMarcha = true;
    var pieza = t.clave_pieza !== undefined;
    (pieza ? apiPieza(t) : api('admin_rev_guardar', t)).then(function () { enMarcha = false; procesar(); }).catch(function (e) {
      enMarcha = false; errores++;
      if (e.estado === 401) return fallo(e);
      var msg = e.estado === 409 ? 'La hoja ha cambiado mientras revisabas. Recargo las tarjetas.' : 'No se ha podido guardar «' + t.palabra + '»: ' + (e.message || '');
      estadoGuardado('error', true); aviso(msg, true);
      if (e.estado === 409) { cola = []; errores = 0; setTimeout(cargar, 1500); } else { procesar(); }
    });
  }
  function programaPublicar() {
    if (!hayCambios || errores) return;
    clearTimeout(temporizador);
    temporizador = setTimeout(publicar, 6000);
  }
  function publicar(salida) {
    if (!hayCambios || enMarcha || cola.length) return;
    hayCambios = false; clearTimeout(temporizador);
    estadoGuardado('publicando…');
    api('admin_publicar', {}, salida ? { keepalive: true } : {}).then(function (r) { estadoGuardado('publicado' + (r && r.palabras ? ' · ' + r.palabras : '')); })
      .catch(function (e) { hayCambios = true; estadoGuardado('sin publicar', true); aviso('No se ha podido publicar: ' + (e.message || ''), true); });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') publicar(true); });
  window.addEventListener('pagehide', function () { publicar(true); });

  /* ---------- enviar palabra nueva: la IA la completa y llega como pendiente ---------- */
  function nueva() {
    var inp = el('input', { type: 'text', placeholder: 'enviar palabra nueva', 'aria-label': 'Palabra nueva', autocapitalize: 'none', autocomplete: 'off' });
    inp.addEventListener('input', function () { var p = inp.selectionStart; inp.value = inp.value.toLowerCase(); try { inp.setSelectionRange(p, p); } catch (e) {} });
    var ir = function () {
      var v = inp.value.trim(); if (!v) return;
      aviso('Pidiendo la etimología a la IA…'); btn.disabled = true;
      api('admin_ia_anadir', { palabra: v }).then(function () { inp.value = ''; return cargar().then(function () { pestana = 'pendientes'; pintar(); aviso('«' + v + '» añadida como pendiente.'); }); })
        .catch(function (e) { btn.disabled = false; aviso(e.message || 'No se ha podido', true); });
    };
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ir(); });
    var btn = el('button', { class: 'btn', type: 'button', 'aria-label': 'añadir palabra', title: 'añadir palabra', onclick: ir }, [icono('mas')]);
    return el('div', { class: 'rv-nueva' }, [el('div', { class: 'rv-campo' }, [inp]), btn]);
  }
  /* propuestas del alumnado que aún no son palabras de la hoja: un botón las completa todas con la IA y pasan a «Pendientes» */
  function buzon() {
    var ps = D.propuestas || [];
    if (!ps.length) return el('div');
    var txt = el('span', { text: ps.length + (ps.length === 1 ? ' propuesta del alumnado' : ' propuestas del alumnado') + ' sin completar: ' + ps.slice(0, 8).map(function (p) { return p.palabra; }).join(', ') + (ps.length > 8 ? '…' : '') + '.' });
    var btn = el('button', { class: 'btn', type: 'button', text: 'completar con IA' });
    btn.addEventListener('click', function () {
      btn.disabled = true; var i = 0, mal = 0;
      (function sig() {
        if (i >= ps.length) { return cargar().then(function () { pestana = 'pendientes'; pintar(); aviso(mal ? 'Hecho; ' + mal + ' no se han podido completar (el motivo está en el aviso de abajo).' : 'Listas: están en Pendientes.', !!mal); }); }
        var p = ps[i++]; aviso('Pidiendo la etimología de «' + p.palabra + '» (' + i + ' de ' + ps.length + ')…');
        api('admin_ia_anadir', { propuesta_id: p.id }).then(function () { delete fallosIA[p.palabra]; sig(); }, function (e) { mal++; fallosIA[p.palabra] = e.message || 'no se ha podido completar'; aviso('«' + p.palabra + '»: ' + fallosIA[p.palabra], true); setTimeout(sig, 600); });
      })();
    });
    var caja = el('div', { class: 'rv-buzon' }, [txt, btn]);
    ps.forEach(function (p) { if (fallosIA[p.palabra]) caja.appendChild(el('p', { class: 'rv-aviso mal', style: 'flex-basis:100%;margin:.2rem 0', text: '«' + p.palabra + '»: ' + fallosIA[p.palabra] })); });
    return caja;
  }
  function pie() {
    var p = el('div', { class: 'rv-pie' }, [D.palabras.length + ' palabras en la hoja']);
    if (D.hoja) p.appendChild(el('a', { href: D.hoja, target: '_blank', rel: 'noopener noreferrer', text: 'abrir la hoja' }));
    return p;
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {});
  if (clave) cargar(); else entrada();
})();
