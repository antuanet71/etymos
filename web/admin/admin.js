/* étymos · panel de administración. Solo muestra datos con textContent (nada de HTML que venga de la hoja o del alumnado).
   La clave se guarda solo en esta pestaña (sessionStorage) y se pide de nuevo al cerrarla. */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var clave = '';
  try { clave = sessionStorage.getItem('etymos-admin') || ''; } catch (e) {}
  var estado = { pestana: 'palabras', filtro: 'pendiente', q: '' };

  function el(tag, attrs, hijos) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k]; else if (k === 'class') n.className = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k]);
    });
    (hijos || []).forEach(function (h) { if (h) n.appendChild(typeof h === 'string' ? document.createTextNode(h) : h); });
    return n;
  }
  function api(accion, datos) {
    var cuerpo = Object.assign({ clave: clave }, datos || {});
    return fetch('../api/?a=' + accion, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Etymos': '1' }, body: JSON.stringify(cuerpo) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'Error'); e.estado = r.status; throw e; } return j; }); });
  }
  function msg(texto, mal) { var m = document.getElementById('adMsg'); if (m) { m.textContent = texto || ''; m.className = 'ad-msg' + (mal ? ' mal' : ''); } }
  function fallo(e) {
    if (e.estado === 401) { clave = ''; try { sessionStorage.removeItem('etymos-admin'); } catch (x) {} return entrada('Clave incorrecta.'); }
    if (e.estado === 503) return msg('El panel está apagado: falta admin_clave (de 20 caracteres o más) en la configuración del servidor.', true);
    msg(e.message || 'No se ha podido', true);
  }

  function entrada(aviso) {
    app.textContent = '';
    var inp = el('input', { class: 'ad-input', type: 'password', autocomplete: 'current-password', 'aria-label': 'Clave de administración', placeholder: 'Clave de administración' });
    var ir = function () { clave = inp.value; if (!clave) return; try { sessionStorage.setItem('etymos-admin', clave); } catch (e) {} inicio(); };
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ir(); });
    app.appendChild(el('div', { class: 'ad-card' }, [el('h2', { text: 'Entrar' }), el('div', { class: 'ad-fila' }, [inp, el('button', { class: 'btn prim', text: 'entrar', onclick: ir })]), el('p', { id: 'adMsg', class: 'ad-msg' + (aviso ? ' mal' : ''), text: aviso || '' })]));
    inp.focus();
  }

  function inicio() {
    app.textContent = '';
    var cab = el('div', { class: 'ad-card', id: 'adEstado' }, [el('h2', { text: 'Estado' }), el('p', { text: 'Cargando…' })]);
    app.appendChild(cab);
    app.appendChild(el('p', { id: 'adMsg', class: 'ad-msg' }));
    app.appendChild(el('div', { class: 'ad-tabs', id: 'adTabs' }));
    app.appendChild(el('div', { id: 'adCuerpo' }));
    api('admin_estado').then(function (e) { pintaEstado(e); pestanas(); cuerpo(); }).catch(fallo);
  }
  function fechaEs(iso) { try { return new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso; } }
  function pintaEstado(e) {
    var c = document.getElementById('adEstado'); c.textContent = '';
    c.appendChild(el('h2', { text: 'Estado' }));
    var p = e.publicado;
    c.appendChild(el('p', { text: p ? 'Publicado el ' + fechaEs(p.fecha) + ': ' + p.palabras + ' palabras (' + p.mazo + ' en el mazo de Aprende), ' + p.piezas + ' piezas y ' + p.alias + ' alias.' : 'Todavía no hay nada publicado desde la hoja: el juego usa la copia incluida en la web.' }));
    var pal = el('input', { class: 'ad-input', type: 'text', placeholder: 'palabra para probar la IA', 'aria-label': 'Palabra para probar la IA', maxlength: '40' });
    var res = el('div', { class: 'ad-peq', id: 'adIA' });
    c.appendChild(el('div', { class: 'ad-fila' }, [pal, el('button', { class: 'btn', text: 'probar la IA', onclick: function () { probarIA(pal.value, res); } }), el('button', { class: 'btn', text: 'añadir a la hoja', onclick: function () { anadirIA({ palabra: pal.value }, res); } })]));
    c.appendChild(res);
    c.appendChild(el('div', { class: 'ad-fila' }, [el('a', { class: 'btn prim', href: '../revisor/', text: 'abrir el revisor' }), el('span', { class: 'ad-peq', text: 'Las palabras se revisan allí como tarjetas; aquí solo se publican.' }),
      e.revisor && e.revisor.indexOf('https://') === 0 ? el('a', { class: 'ad-peq', href: e.revisor, target: '_blank', rel: 'noopener noreferrer', text: 'revisor antiguo (Apps Script)' }) : null]));
    c.appendChild(el('div', { class: 'ad-fila' }, [el('button', { class: 'btn prim', text: 'publicar desde la hoja', onclick: publicar }), el('span', { class: 'ad-peq', text: 'Lee la hoja, comprueba y actualiza el juego al instante.' })]));
  }
  function probarIA(palabra, caja) {
    caja.textContent = 'Consultando a la IA…';
    api('admin_ia_probar', { palabra: palabra }).then(function (r) {
      var p = r.propuesta; caja.textContent = '';
      [['Palabra', p.palabra], ['Parte 1', p.parte1 + ' = ' + p.significado1 + ' (' + p.idioma1 + ')'], ['Parte 2', p.parte2 + ' = ' + p.significado2 + ' (' + p.idioma2 + ')'], ['Literal', p.literal], ['Uso', p.uso]]
        .forEach(function (x) { caja.appendChild(el('div', {}, [el('strong', { text: x[0] + ': ' }), x[1]])); });
      caja.appendChild(el('div', { text: r.aviso + '. Compruébala antes de usarla.' }));
    }).catch(function (e) { caja.textContent = ''; fallo(e); });
  }
  function anadirIA(datos, caja, tr) {
    caja.textContent = 'La IA está trabajando…';
    api('admin_ia_anadir', datos).then(function (r) {
      var p = r.propuesta;
      caja.textContent = '«' + p.palabra + '» (' + p.parte1 + ' + ' + p.parte2 + ': ' + p.literal + ') añadida a la hoja como «pendiente»; la verás como tarjeta en el revisor' + (r.piezas_nuevas.length ? ', con las piezas nuevas ' + r.piezas_nuevas.join(', ') : '') + '. No llega al juego hasta que la apruebes.';
      CACHE = null; if (tr) tr.remove();
      return api('admin_estado').then(pintaEstado).then(function () { var c = document.getElementById('adMsg'); });
    }).catch(function (e) { caja.textContent = ''; fallo(e); });
  }
  function publicar() {
    msg('Publicando…');
    api('admin_publicar').then(function (r) {
      msg('Publicado: ' + r.palabras + ' palabras (' + r.mazo + ' en el mazo), ' + r.piezas + ' piezas, ' + r.alias + ' alias.' + (r.omitidas.length ? ' Sin publicar: ' + r.omitidas.slice(0, 8).join(', ') + (r.omitidas.length > 8 ? '…' : '') : ''));
      return api('admin_estado').then(pintaEstado);
    }).catch(fallo);
  }
  function pestanas() {
    var t = document.getElementById('adTabs'); t.textContent = '';
    [['palabras', 'Palabras'], ['propuestas', 'Propuestas del alumnado'], ['opiniones', 'Opiniones']].forEach(function (x) {
      t.appendChild(el('button', { class: 'btn', 'aria-pressed': String(estado.pestana === x[0]), text: x[1], onclick: function () { estado.pestana = x[0]; pestanas(); cuerpo(); } }));
    });
  }
  function cuerpo() { (estado.pestana === 'palabras' ? vistaPalabras : estado.pestana === 'opiniones' ? vistaOpiniones : vistaPropuestas)(); }

  var CACHE = null;
  function vistaPalabras() {
    var c = document.getElementById('adCuerpo'); c.textContent = 'Cargando…';
    (CACHE ? Promise.resolve(CACHE) : api('admin_palabras').then(function (r) { CACHE = r.palabras; return CACHE; })).then(pintaPalabras).catch(fallo);
  }
  function pintaPalabras(lista) {
    var c = document.getElementById('adCuerpo'); c.textContent = '';
    var estados = ['todas', 'pendiente', 'ok', 'revisar', 'por completar', 'descartada'];
    var sel = el('select', { 'aria-label': 'Filtrar por estado', onchange: function (ev) { estado.filtro = ev.target.value; pintaPalabras(lista); } }, estados.map(function (e) { var o = el('option', { value: e, text: e }); if (e === estado.filtro) o.selected = true; return o; }));
    var q = el('input', { class: 'ad-input', type: 'search', placeholder: 'buscar palabra', value: estado.q, 'aria-label': 'Buscar palabra', oninput: function (ev) { estado.q = ev.target.value; fila(); } });
    var porCompletar = lista.filter(function (w) { return w.estado === 'por completar'; });
    var todas = porCompletar.length ? el('button', { class: 'btn', text: 'completar con IA las «por completar» (' + Math.min(porCompletar.length, 10) + ' de ' + porCompletar.length + ')', onclick: function (ev) {
      ev.target.disabled = true; var cola = porCompletar.slice(0, 10), i = 0;
      (function sigue() { if (i >= cola.length) { return pintaPalabras(lista); } completa(cola[i++], ev.target).then(sigue); })();
    } }) : null;
    c.appendChild(el('div', { class: 'ad-fila' }, [sel, q, todas]));
    var tb = el('tbody'); c.appendChild(el('div', { class: 'ad-card' }, [el('table', { class: 'ad-tabla' }, [el('thead', {}, [el('tr', {}, ['Palabra', 'Partes', 'Curso', 'Estado', ''].map(function (h) { return el('th', { text: h }); }))]), tb])]));
    var cuenta = el('p', { class: 'ad-peq' }); c.appendChild(cuenta);
    function fila() {
      tb.textContent = ''; var n = 0, qq = estado.q.trim().toLowerCase();
      lista.forEach(function (w) {
        if (estado.filtro !== 'todas' && w.estado !== estado.filtro) return;
        if (qq && w.palabra.toLowerCase().indexOf(qq) < 0) return;
        if (++n > 150) return;
        var ia = w.estado === 'por completar' ? el('button', { class: 'btn', text: 'completar con IA', onclick: function (ev) { completa(w, ev.target).then(function () { pintaPalabras(lista); }); } }) : null;
        tb.appendChild(el('tr', {}, [el('td', { text: w.palabra }), el('td', { text: w.partes }), el('td', { text: w.curso }), el('td', { text: w.estado }), el('td', {}, [ia])]));
      });
      cuenta.textContent = n > 150 ? 'Se muestran 150 de ' + n + ': afina la búsqueda.' : n + ' palabras.';
    }
    fila();
  }
  /* Completa con la IA una fila «por completar» en la propia hoja; queda «pendiente». Devuelve siempre una promesa que se resuelve. */
  function completa(w, btn) {
    btn.disabled = true; msg('La IA está completando «' + w.palabra + '»…');
    return api('admin_ia_completar', { fila: w.fila, palabra: w.palabra }).then(function (r) {
      var p = r.propuesta; w.estado = 'pendiente'; w.partes = p.parte1 + ' + ' + p.parte2; w.lit = p.literal;
      msg('«' + w.palabra + '»: ' + p.parte1 + ' (' + p.significado1 + ') + ' + p.parte2 + ' (' + p.significado2 + ') = ' + p.literal + '. Queda «pendiente» para valorarla en el revisor' + (r.piezas_nuevas.length ? ', con las piezas nuevas ' + r.piezas_nuevas.join(', ') : '') + '.');
    }).catch(function (e) { fallo(e); btn.disabled = false; });
  }
  function vistaPropuestas() {
    var c = document.getElementById('adCuerpo'); c.textContent = 'Cargando…';
    api('admin_propuestas').then(function (r) {
      c.textContent = '';
      if (!r.propuestas.length) { c.appendChild(el('p', { class: 'ad-card', text: 'No hay propuestas nuevas.' })); return; }
      var tb = el('tbody');
      r.propuestas.forEach(function (p) {
        var tr = el('tr', {}, [el('td', { text: p.fecha }), el('td', { text: p.palabra + (p.estado === 'buzon' ? ' (ya en el Buzón)' : '') }), el('td', { text: (p.ejemplo_de ? 'ejemplo de «' + p.ejemplo_de + '». ' : '') + p.nota }), el('td', {}, [
          el('button', { class: 'btn', text: 'completar con IA', onclick: function () { anadirIA({ propuesta_id: p.id }, document.getElementById('adMsg'), tr); } }),
          p.estado === 'buzon' ? null : el('button', { class: 'btn', text: 'al Buzón de la hoja', onclick: function () { act(p, 'buzon', tr); } }),
          el('button', { class: 'btn', text: 'descartar', onclick: function () { act(p, 'descartar', tr); } })])]);
        tb.appendChild(tr);
      });
      c.appendChild(el('div', { class: 'ad-card' }, [el('table', { class: 'ad-tabla' }, [el('thead', {}, [el('tr', {}, ['Fecha', 'Palabra', 'Nota', ''].map(function (h) { return el('th', { text: h }); }))]), tb])]));
    }).catch(fallo);
  }
  function estrellas(n) { return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
  function vistaOpiniones() {
    var c = document.getElementById('adCuerpo'); c.textContent = 'Cargando…';
    api('admin_opiniones').then(function (r) {
      c.textContent = '';
      c.appendChild(el('p', { class: 'ad-peq', text: r.total ? 'Valoración media: ' + String(r.media).replace('.', ',') + ' de 5, con ' + r.total + ' opiniones en total.' : 'Todavía no hay opiniones.' }));
      if (!r.opiniones.length) { if (r.total) c.appendChild(el('p', { class: 'ad-card', text: 'No hay opiniones sin leer.' })); return; }
      var tb = el('tbody');
      r.opiniones.forEach(function (o) {
        var tr = el('tr', {}, [el('td', { text: o.fecha }), el('td', { text: estrellas(Number(o.estrellas)), 'aria-label': o.estrellas + ' de 5' }), el('td', { text: o.texto }), el('td', {}, [
          el('button', { class: 'btn', text: 'leída', onclick: function () { opinion(o, 'leida', tr); } }),
          el('button', { class: 'btn', text: 'borrar', onclick: function () { opinion(o, 'borrar', tr); } })])]);
        tb.appendChild(tr);
      });
      c.appendChild(el('div', { class: 'ad-card' }, [el('table', { class: 'ad-tabla' }, [el('thead', {}, [el('tr', {}, ['Fecha', 'Valoración', 'Comentario', ''].map(function (h) { return el('th', { text: h }); }))]), tb])]));
    }).catch(fallo);
  }
  function opinion(o, accion, tr) { api('admin_opinion', { id: o.id, accion: accion }).then(function () { tr.remove(); }).catch(fallo); }
  function act(p, accion, tr) {
    api('admin_propuesta', { id: p.id, accion: accion }).then(function () { tr.remove(); msg(accion === 'buzon' ? '«' + p.palabra + '» añadida al Buzón de la hoja.' : 'Propuesta descartada.'); return api('admin_estado').then(pintaEstado); }).catch(fallo);
  }

  if (clave) inicio(); else entrada('');
})();
