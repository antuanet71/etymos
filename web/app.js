window.arranca=function(DATOS){
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const root=document.documentElement;

/* ---------- datos ---------- */
const P=(t,s,l)=>({t,r:'',tr:'',s,l});
const g=(t,r,tr,s)=>({t,r,tr,s,l:'g'});
const l=(t,r,s)=>({t,r,tr:'',s,l:'l'});
const SFERA=g('sfera','σφαῖρα','sphaîra','esfera, bola');
const BIO=g('bio','βίος','bíos','vida');
const PODO=g('podo','πούς, ποδός','poús, podós','pie');
const TIPO=g('tipo','τύπος','týpos','marca, modelo');
const CARIOTA=g('cariota','κάρυον','káryon','núcleo');
const TROFO=g('trofo','τροφή','trophḗ','alimento');
const CELULAR=l('celular','cellula','celdilla, célula');
const FORME=l('forme','forma','forma, figura');
const CIGO=g('cigótico','ζυγωτός','zygōtós','unido');
const URO=g('uro','οὐρά','ourá','cola');
const CORDA=g('corda','χορδή','chordḗ','cuerda');
const ANFI=g('anfi','ἀμφί','amphí','a ambos lados');
const ICTIO=(t)=>g(t,'ἰχθύς','ichthýs','pez');
const T1='Tema 1 · Un planeta muy diverso', T2='Tema 2 · Un mundo lleno de vida', T3='Tema 3 · Animales invertebrados', T4='Tema 4 · Animales vertebrados', T5='Tema 5 · La Tierra y sus esferas', TH='Herencia · Las leyes de la herencia';
const KEEP=new Set(['síntesis','cigótico','foliación','fracción','ficación','logía']);
const clean=t=>KEEP.has(t)?t:norm(t);

const RAW=DATOS.palabras.map(w=>[w.guion,w.p,w.lit,w.uso,w.curso,w.ejemplo]);
const LANG={g:'griego',l:'latín',m:'griego y latín'};
const CURSOS=['1º ESO','2º ESO','3º ESO','4º ESO','1º Bach.','2º Bach.'];
const ALL=RAW.map(([guion,p,lit,uso,curso,ejemplo])=>{
  const set=new Set(p.map(x=>x.l));
  return {guion,p,lit,uso,curso:curso||0,ejemplo:!!ejemplo,palabra:p.map(x=>x.t).join(''),origen:set.size>1?'m':[...set][0]};
});
/* las marcadas como «ejemplo» solo salen en Prefijos y sufijos, no en el mazo, el diccionario ni las preguntas */
const WORDS=ALL.filter(w=>!w.ejemplo);
const ROOTS=[];{const seen=new Set();WORDS.forEach(w=>w.p.forEach(x=>{if(!seen.has(x.s)){seen.add(x.s);ROOTS.push(x)}}))}
const GUIONES=[...new Set(WORDS.map(w=>w.guion))];
const cap=s=>s;

/* ---------- ajustes ---------- */
const DEF={size:100,fuente:'atkinson',esp:false,hc:false,tex:true,rm:false,tema:'auto'};
let S={...DEF},guardado=false;
try{const j=localStorage.getItem('scriptorium-ajustes');if(j){const o=JSON.parse(j);if(o.dys&&!o.fuente)o.fuente='lexend';delete o.dys;S={...DEF,...o};guardado=true}}catch(e){}
if(!guardado&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)S.rm=true;
const dark=window.matchMedia('(prefers-color-scheme: dark)');
function efectivo(){
  if(S.tema==='dia')return 'dia'; if(S.tema==='noche')return 'noche';
  const t=root.dataset.theme; if(t==='dark')return 'noche'; if(t==='light')return 'dia';
  return dark.matches?'noche':'dia';
}
function aplicar(){
  root.style.fontSize=(17*S.size/100)+'px';
  root.dataset.fuente=S.fuente; root.dataset.esp=S.esp?'on':'off';
  root.dataset.hc=S.hc?'on':'off'; root.dataset.tex=S.tex?'on':'off'; root.dataset.rm=S.rm?'on':'off';
  root.dataset.eff=efectivo();
  $('#rango').value=S.size; $('#tamVal').textContent=S.size+'%';
  $$('.sw').forEach(b=>b.setAttribute('aria-checked',String(!!S[b.dataset.k])));
  $$('[data-tema]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tema===S.tema)));
  $$('[data-fuente]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fuente===S.fuente)));
  try{localStorage.setItem('scriptorium-ajustes',JSON.stringify(S))}catch(e){}
}
dark.addEventListener('change',aplicar);
new MutationObserver(aplicar).observe(root,{attributes:true,attributeFilter:['data-theme']});

/* ---------- almacén: aquí se guarda lo del estudiante ----------
   Sin código de clase: todo queda en este dispositivo (localStorage) y no se envía nada.
   Con código de clase: se guarda en el servidor del centro, solo con el alias de la ficha
   (nunca nombres ni correos). El resto del juego solo habla con Store. */
const Local=(()=>{
  const K='etymos-mazo';
  const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const leerK=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}};
  const leer=()=>{try{return JSON.parse(localStorage.getItem(K))||{}}catch(e){return {}}};
  const poner=o=>{try{localStorage.setItem(K,JSON.stringify(o))}catch(e){}};
  return {
    hoy:()=>iso(new Date()),
    manana:()=>{const d=new Date();d.setDate(d.getDate()+1);return iso(d)},
    async cargar(){const o=leer();return {guardadas:o.guardadas||{},pospuestas:o.pospuestas||{},tam:o.tam===14?14:7,perfil:{curso:o.curso||null}}},
    async guardar(id){const o=leer();o.guardadas=o.guardadas||{};o.guardadas[id]=this.hoy();if(o.pospuestas)delete o.pospuestas[id];poner(o)},
    async posponer(id){const o=leer();o.pospuestas=o.pospuestas||{};o.pospuestas[id]=this.manana();poner(o)},
    async enviar(o){const b=leerK('etymos-buzon',[]);b.push(Object.assign({fecha:new Date().toISOString()},o));try{localStorage.setItem('etymos-buzon',JSON.stringify(b))}catch(e){}},
    enviadas(){return leerK('etymos-buzon',[])},
    marcaEnviada(pal){const b=leerK('etymos-buzon',[]);b.forEach(e=>{if(e.palabra===pal)e.ok=true});try{localStorage.setItem('etymos-buzon',JSON.stringify(b))}catch(e){}},
    async ajustes(a){const o=Object.assign(leer(),a);poner(o)}
  };
})();

const Clase=(()=>{
  const KS='etymos-sesion',KC='etymos-cola',KP='etymos-prog';
  const lee=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}};
  const pon=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
  const quita=k=>{try{localStorage.removeItem(k)}catch(e){}};
  let ses=lee(KS,null),cola=lee(KC,[]),prog=lee(KP,null),timer=null,enviando=false,fallos=0,estado='ok',oyente=null;
  const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
  const avisa=()=>{if(oyente)oyente()};
  async function api(a,cuerpo,conSesion){
    const h={'Content-Type':'application/json','X-Etymos':'1'};
    if(conSesion!==false&&ses)h.Authorization='Bearer '+ses;
    let r;
    try{r=await fetch('api/?a='+a,{method:'POST',headers:h,body:JSON.stringify(cuerpo||{})})}
    catch(e){const er=new Error('Sin conexión');er.red=true;throw er}
    let j={};try{j=await r.json()}catch(e){}
    if(!r.ok){const er=new Error((j.error||'No se ha podido completar'));er.estado=r.status;throw er}
    return j;
  }
  const guarda=p=>{prog=p;pon(KP,p);avisa()};
  const programa=ms=>{clearTimeout(timer);timer=setTimeout(vacia,ms)};
  async function vacia(){
    if(!ses||enviando||!cola.length||estado==='caducada')return;
    enviando=true;const lote=cola.slice(0,100);
    try{
      const p=await api('lote',{lote});
      cola=cola.slice(lote.length);pon(KC,cola);fallos=0;estado='ok';guarda(p);
      if(cola.length)programa(300);
    }catch(e){
      if(e.estado===401){estado='caducada';avisa()}
      else if(e.estado&&e.estado!==429&&e.estado<500){cola=cola.slice(lote.length);pon(KC,cola);avisa()}
      else{fallos++;estado='sinred';programa(Math.min(60000,3000*Math.pow(2,fallos)));avisa()}
    }finally{enviando=false}
  }
  const aplica=p=>{
    const g=Object.assign({},p.guardadas||{}),v=Object.assign({},p.pospuestas||{});
    cola.forEach(e=>{if(e.t==='g'){g[e.k]=Local.hoy();delete v[e.k]}else if(e.t==='v'&&!g[e.k])v[e.k]=e.h});
    return {guardadas:g,pospuestas:v};
  };
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')vacia()});
  window.addEventListener('pagehide',()=>{vacia()});
  window.addEventListener('online',()=>{if(cola.length)programa(500)});
  if(ses&&cola.length)programa(1500);
  return {
    activa:()=>!!ses,
    api,
    estado:()=>estado,
    pendientes:()=>cola.length,
    progreso:()=>prog,
    alCambiar(f){oyente=f},
    fija(p){guarda(p)},
    mete(ev){ev.i=uid();cola.push(ev);pon(KC,cola);programa(2500)},
    async entrar(codigo){
      const r=await api('entrar',{codigo},false);
      const sesion=r.sesion;delete r.sesion;
      ses=sesion;pon(KS,ses);cola=[];quita(KC);estado='ok';guarda(r);return r;
    },
    async salir(){
      try{await vacia();if(ses)await api('salir',{})}catch(e){}
      ses=null;cola=[];prog=null;quita(KS);quita(KC);quita(KP);
    },
    async cargar(){
      let p=null;
      try{p=await api('yo',{});estado='ok';guarda(p)}
      catch(e){
        if(e.estado===401){estado='caducada'}
        else{estado='sinred';p=prog}
      }
      if(!p)return null;
      const x=aplica(p);
      return {guardadas:x.guardadas,pospuestas:x.pospuestas,perfil:{curso:p.curso||null}};
    }
  };
})();

const Store={
  hoy:()=>Local.hoy(),
  manana:()=>Local.manana(),
  async cargar(){
    const l=await Local.cargar();
    if(Clase.activa()){const c=await Clase.cargar();if(c)return {guardadas:c.guardadas,pospuestas:c.pospuestas,tam:l.tam,perfil:c.perfil}}
    return l;
  },
  async guardar(id){Clase.activa()?Clase.mete({t:'g',k:id}):await Local.guardar(id)},
  async posponer(id){Clase.activa()?Clase.mete({t:'v',k:id,h:Local.manana()}):await Local.posponer(id)},
  evento(t,k,x){if(Clase.activa())Clase.mete(Object.assign({t,k},x||{}))},
  async enviar(o){
    if(Clase.activa())return Clase.api('proponer',{palabra:o.palabra,nota:o.nota||'',ejemplo_de:o.ejemploDe||''});
    /* modo libre: la propuesta también llega al servidor (sin datos personales); si no hay conexión, se avisa */
    let r;
    try{r=await fetch('api/?a=proponer_libre',{method:'POST',headers:{'Content-Type':'application/json','X-Etymos':'1'},body:JSON.stringify({palabra:o.palabra,nota:o.nota||'',ejemplo_de:o.ejemploDe||''})})}
    catch(e){throw new Error('Sin conexión: inténtalo de nuevo cuando tengas internet.')}
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error((j.error||'No se ha podido enviar. Inténtalo de nuevo.'));
    if(!j.duplicada)await Local.enviar(Object.assign({},o,{ok:true}));   // ok = ya está en el servidor
    return j;
  },
  enviadas(){return Local.enviadas()},
  /* propuestas hechas antes de que el modo libre las enviara al servidor (solo quedaron en este navegador): se reenvían solas */
  async reenviaPendientes(){
    const pend=Local.enviadas().filter(e=>!e.ok&&e.palabra).slice(0,5);
    for(const e of pend){
      try{
        if(Clase.activa()){   // con clase activa las propuestas viajan por la clase
          try{await Clase.api('proponer',{palabra:e.palabra,nota:e.nota||'',ejemplo_de:e.ejemploDe||''});Local.marcaEnviada(e.palabra)}
          catch(er){if(er.estado===400)Local.marcaEnviada(e.palabra);else if(er.estado===429)return}
          continue;
        }
        const r=await fetch('api/?a=proponer_libre',{method:'POST',headers:{'Content-Type':'application/json','X-Etymos':'1'},body:JSON.stringify({palabra:e.palabra,nota:e.nota||'',ejemplo_de:e.ejemploDe||''})});
        if(r.status===429)return;
        if(r.ok||r.status===400)Local.marcaEnviada(e.palabra);   // 400: no es una palabra válida, no se vuelve a intentar
      }catch(_){return}
    }
  },
  async ajustes(a){return Local.ajustes(a)}
};

/* ---------- mi clase: entrar con el código personal ---------- */
let ALIAS_VISTO=null,LISTO=false;
function aliasAct(){const p=Clase.activa()&&Clase.progreso();return p&&p.alias||null}
function saludo(resto){const a=aliasAct();return a?`hola <strong>${a}</strong>, ${resto}`:null}
function pintaClase(){
  const b=$('#btnClase'),p=Clase.progreso();
  document.body.classList.toggle('clase',Clase.activa());
  if(LISTO&&aliasAct()!==ALIAS_VISTO&&typeof ir==='function'){ALIAS_VISTO=aliasAct();const y=window.scrollY;ir();window.scrollTo(0,y)}
  if(!b)return;
  if(Clase.activa()&&p){
    b.innerHTML=`<span aria-hidden="true">${p.puntos}&nbsp;pts</span><span class="sr">Mi clase: ${p.alias}, ${p.puntos} puntos</span>`;
    b.title='Mi clase';
  }else{
    b.innerHTML='<span aria-hidden="true">🎒</span><span class="sr">Mi clase</span>';b.title='Mi clase: entrar con mi código';
  }
}

async function abreElegir(aviso){
  const d=$('#dlgClase');
  d.innerHTML='<h2 id="t-clase">Elige tu alias</h2><p class="sub">Una de las piezas de étymos. Será tu nombre en el juego: tu profe solo verá esta pieza. Puedes cambiarla cuando quieras.</p><p class="dlg-msg" id="clMsg" aria-live="polite">Cargando…</p><div class="cl-piezas" id="clLista"></div><p class="cl-pista">Mantén pulsada una pieza para ver palabras de ejemplo.</p><div class="acciones"><button class="btn" id="clOtras" disabled>Ver otras 7</button><button class="btn prim" id="clCerrar">Cerrar</button></div>';
  $('#clCerrar').onclick=()=>d.close();
  if(!d.open)d.showModal();
  let mostradas=[];
  const mezcla=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  async function carga(msg){
    const m=$('#clMsg');
    let r;
    try{r=await Clase.api('alias_libres',{})}catch(e){m.className='dlg-msg mal';m.textContent=e.red?'No hay conexión.':(e.message||'No se ha podido cargar.');return}
    let libres=r.libres.filter(x=>x!==r.actual);const conFicha=libres.filter(x=>ELEM.has(kk(x)));if(conFicha.length>=7)libres=conFicha;
    let otras=libres.filter(x=>!mostradas.includes(x));
    if(otras.length<7){mostradas=[];otras=libres}
    const siete=mezcla(otras).slice(0,7);
    mostradas=mostradas.concat(siete);
    m.className='dlg-msg'+(msg?' mal':'');
    m.textContent=msg||'Ahora eres «'+r.actual+'». Toca una pieza para quedártela.';
    $('#clLista').innerHTML=siete.map(x=>{const e=ELEM.get(kk(x));return `<button type="button" class="ladrillo cl-pz" data-a="${x}"><b>${x}</b>${e?`<small>${e.s}</small>`:''}</button>`}).join('');
    $('#clOtras').disabled=libres.length<=7;
    $$('.cl-pz',d).forEach(b=>{
      let t=null,largo=false;const k=kk(b.dataset.a);
      const ver=()=>{largo=true;if(ELEM.has(k))abrePieza(k,true)};
      b.addEventListener('pointerdown',()=>{largo=false;clearTimeout(t);t=setTimeout(ver,500)});
      ['pointerup','pointerleave','pointercancel'].forEach(n=>b.addEventListener(n,()=>clearTimeout(t)));
      b.addEventListener('contextmenu',ev=>{ev.preventDefault();if(!largo)ver()});
      b.addEventListener('click',ev=>{if(largo){ev.preventDefault();ev.stopImmediatePropagation();largo=false}},true);
    });
    $$('.cl-pz',d).forEach(b=>b.onclick=async()=>{
      $$('.cl-pz',d).forEach(x=>x.disabled=true);
      try{const p=await Clase.api('elegir_alias',{alias:b.dataset.a});Clase.fija(p);d.close();pintaClase()}
      catch(e){mostradas=[];carga(e.estado===409?'Esa pieza acaba de elegirla otra persona. Prueba con otra.':(e.red?'No hay conexión.':(e.message||'No se ha podido cambiar.')))}
    });
  }
  $('#clOtras').onclick=()=>carga();
  carga(aviso);
}
function abreClase(){
  const d=$('#dlgClase'),p=Clase.progreso();
  if(Clase.activa()&&p){
    const est=Clase.estado();
    d.innerHTML=`<h2 id="t-clase">Mi clase</h2>
    <p class="sub">Eres <strong>${p.alias}</strong>. Tu profe solo ve este alias, no tu nombre.</p>
    <ul class="cl-datos"><li><strong>${p.puntos}</strong> puntos</li><li>racha de <strong>${p.racha}</strong> ${p.racha===1?'día':'días'} (tu mejor: ${p.mejor})</li><li><strong>${Object.keys(p.guardadas||{}).length}</strong> palabras guardadas</li></ul>
    <p class="dlg-msg ${est==='ok'?'':'mal'}" aria-live="polite">${est==='caducada'?'Tu sesión ha caducado. Sal y vuelve a entrar con tu código.':est==='sinred'||Clase.pendientes()?`Hay ${Clase.pendientes()} cosas pendientes de enviar. Se mandarán cuando tengas conexión.`:'Todo guardado.'}</p>
    <div class="acciones"><button class="btn" id="clPieza">Cambiar mi alias</button><button class="btn" id="clSalir">Salir de mi clase</button><button class="btn prim" id="clCerrar">Cerrar</button></div>`;
    $('#clCerrar').onclick=()=>d.close();
    $('#clPieza').onclick=()=>abreElegir();
    $('#clSalir').onclick=async()=>{await Clase.salir();location.reload()};
  }else{
    d.innerHTML=`<h2 id="t-clase">Mi clase</h2>
    <p class="sub">Si tu profe te ha dado una ficha con un código personal, escríbelo aquí para guardar tu progreso y sumar puntos. Sin código, étymos funciona igual y todo se queda en este dispositivo.</p>
    <form id="frmClase" novalidate>
      <label for="clCod">Tu código</label>
      <input id="clCod" class="cl-cod" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" inputmode="text" maxlength="11" placeholder="K7M-2PQ" required>
      <p class="cl-pista">Si eres alumno, tu ficha trae 6 letras y números. Si eres profe, tu código tiene 9.</p>
      <p class="dlg-msg" id="clMsg" aria-live="polite"></p>
      <div class="acciones"><button class="btn prim" type="submit">Entrar</button><button class="btn" type="button" id="clCerrar">Cerrar</button></div>
    </form>
    <div class="acciones" style="justify-content:flex-start;margin-top:.4rem"><a class="btn" href="profe/">Soy profe: crear una clase</a></div>`;
    $('#clCerrar').onclick=()=>d.close();
    const cc=$('#clCod');cc.oninput=ev=>{const borra=ev&&ev.inputType&&ev.inputType.indexOf('delete')===0;const l=cc.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,9);cc.value=l.replace(/(.{3})(?=.)/g,'$1-')+(l.length===3&&!borra?'-':'')};
    $('#frmClase').onsubmit=async ev=>{
      ev.preventDefault();const m=$('#clMsg'),v=$('#clCod').value.trim();
      if(!v){m.className='dlg-msg mal';m.textContent='Escribe tu código.';return}
      const solo=v.replace(/[^A-Za-z0-9]/g,'').toUpperCase();
      if(solo.length===9){location.href='profe/#'+solo.replace(/(.{3})(?=.)/g,'$1-');return}
      m.className='dlg-msg';m.textContent='Comprobando…';
      try{await Clase.entrar(v);try{localStorage.setItem('etymos-elegir','1')}catch(e){}location.reload()}
      catch(er){m.className='dlg-msg mal';m.textContent=er.red?'No hay conexión. Inténtalo cuando tengas internet.':(er.message||'No se ha podido entrar.')}
    };
  }
  d.showModal();const f=$('#clCod')||$('#clCerrar');if(f)f.focus();
}

/* ---------- mazo ---------- */
const visible=w=>!M.curso||!w.curso||w.curso<=M.curso;
const M={gua:{},pos:{},tam:7,curso:null,muro:[],sel:null,aviso:'',tAv:null,excl:new Set(),cam:null};
const reduce=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function candidatas(){
  const h=Store.hoy();
  return WORDS.filter(w=>!M.gua[w.palabra]&&!(M.pos[w.palabra]&&M.pos[w.palabra]>h)&&visible(w)&&!M.muro.includes(w)&&!M.excl.has(w));
}
function rellena(){
  M.muro=M.muro.filter(w=>!M.gua[w.palabra]&&visible(w));
  while(M.muro.length>M.tam){const k=M.muro.length-1;if(M.muro[k]===M.sel)break;M.muro.pop()}
  while(M.muro.length<M.tam){const c=candidatas();if(!c.length){if(M.excl.size){M.excl=new Set();continue}break}M.muro.push(c[Math.floor(Math.random()*c.length)])}
}
/* «cambiar»: eliges las fichas del mazo que quieres sustituir y se cambian por otras */
function cambiar(){
  if(!M.cam){M.cam=new Set();renderMazo();return}
  if(M.cam.size){
    M.excl=new Set(M.cam);M.muro=M.muro.filter(w=>!M.cam.has(w));M.cam=null;
    renderMazo();M.excl=new Set();
    const b=$('.ladrillo[data-i]');if(b)b.focus({preventScroll:true});
  }else{M.cam=null;renderMazo()}
}
function avisa(t){
  M.aviso=t;$('#mzLive').textContent=t;clearTimeout(M.tAv);
  M.tAv=setTimeout(()=>{M.aviso='';const a=$('#mzAviso');if(a)a.textContent=''},3000);
}
function cajaHtml(){
  const w=M.sel;
  if(!w)return `<div class="card pergamino caja caja-vacia"><div class="raices" aria-hidden="true"><div class="raiz raiz-vacia"><span class="raiz-t">x</span><span class="raiz-s">x</span></div><span class="rz-barra"></span><div class="raiz raiz-vacia izq"><span class="raiz-t">x</span><span class="raiz-s">x</span></div></div></div>`;
  return `<div class="card pergamino caja" id="cajaCard"><span class="mz-ind ok" id="indOk">me la guardo</span><span class="mz-ind no" id="indNo">no me suena</span>
    
    <h3 class="sr" id="cajaTit" tabindex="-1">${w.palabra}: ${w.p.map(x=>x.t).join(' y ')}</h3>
    ${raicesHtml(w,false,true)}
    <div class="expl"><p>Literalmente: ${w.lit}</p><p>Hoy: ${w.uso}</p></div>
    <div class="acciones"><button class="btn" id="mzNo">no me suena</button><button class="btn prim" id="mzSi">me la guardo</button></div></div>`;
}
function renderMazo(){
  rellena();
  const el=$('#v-mazo'), vis=WORDS.filter(visible), tot=vis.length, g=vis.filter(w=>M.gua[w.palabra]).length;
  const fin=!M.muro.length;
  el.innerHTML=`<h2 class="titulo-sec" id="t-mazo">${saludo('aprende palabras')||'Aprende palabras'}</h2>
  <div id="caja">${cajaHtml()}</div>
  <p class="mz-aviso" id="mzAviso" aria-hidden="true">${M.aviso}</p>
  <div class="muro">${M.muro.map((w,i)=>w===M.sel?`<span class="ladrillo hueco" aria-hidden="true"><span>${w.palabra}</span></span>`:`<button class="ladrillo" data-i="${i}"${M.cam?` aria-pressed="${M.cam.has(w)}"`:''}>${w.palabra}</button>`).join('')}${fin?'':(M.cam?`<button class="ladrillo mas" id="mzTodas">todas</button><button class="ladrillo mas" id="mzMas">${M.cam.size?'cambiar '+M.cam.size:'cancelar'}</button>`:'<button class="ladrillo mas" id="mzMas">cambiar</button>')}</div>
  ${fin?`<p class="vacio card">${g===tot?'Has guardado todas las palabras.':'No quedan fichas por hoy. Las que dejaste para más tarde volverán mañana.'}</p>`:''}`;
  $$('.ladrillo[data-i]',el).forEach(b=>b.onclick=()=>{if(M.cam){const w=M.muro[+b.dataset.i];M.cam.has(w)?M.cam.delete(w):M.cam.add(w);renderMazo();const n=$$('.ladrillo[data-i]')[+b.dataset.i];if(n)n.focus({preventScroll:true})}else elige(+b.dataset.i)});
  const mas=$('#mzMas');if(mas)mas.onclick=cambiar;
  const tod=$('#mzTodas');if(tod)tod.onclick=()=>{M.cam=new Set(M.muro.filter(w=>w!==M.sel));renderMazo()};
  const si=$('#mzSi'),no=$('#mzNo');if(si){si.onclick=()=>resuelve(true);no.onclick=()=>resuelve(false);gestos()}
}
function elige(i){
  M.cam=null;M.sel=M.muro[i];renderMazo();
  const t=$('#cajaTit');if(t){$('#caja').scrollIntoView({block:'start',behavior:reduce()?'auto':'smooth'});t.focus({preventScroll:true})}
}
async function resuelve(guardar){
  const w=M.sel;if(!w)return;M.cam=null;const id=w.palabra;
  M.sel=null;M.muro=M.muro.filter(x=>x!==w);
  if(guardar)M.gua[id]=Store.hoy();else M.pos[id]=Store.manana();
  avisa(guardar?`Guardada en tu diccionario: ${id}`:`Volverá mañana: ${id}`);
  renderMazo();const b=$('.ladrillo[data-i]');if(b)b.focus({preventScroll:true});
  try{await (guardar?Store.guardar(id):Store.posponer(id))}catch(e){avisa('No se ha podido guardar. Inténtalo de nuevo.')}
}
function gestos(){
  const c=$('#cajaCard');if(!c)return;let ini=null,ult=0;
  c.addEventListener('pointerdown',e=>{if(e.target.closest('button,a,[data-pz]'))return;ini={x:e.clientX,dx:0};c.style.transition='none';try{c.setPointerCapture(e.pointerId)}catch(_){}});
  c.addEventListener('pointermove',e=>{if(!ini)return;ini.dx=e.clientX-ini.x;if(Math.abs(ini.dx)<8)return;c.style.transform=`translateX(${ini.dx}px) rotate(${ini.dx/40}deg)`;
    $('#indOk').style.opacity=ini.dx>0?Math.min(1,ini.dx/90):0;$('#indNo').style.opacity=ini.dx<0?Math.min(1,-ini.dx/90):0});
  const fin=()=>{if(!ini)return;const dx=ini.dx;ini=null;c.style.transition='';
    if(dx>90)return resuelve(true);if(dx<-90)return resuelve(false);
    c.style.transform='';$('#indOk').style.opacity=0;$('#indNo').style.opacity=0;
    if(Math.abs(dx)<10){const t=Date.now();if(t-ult<350){ult=0;resuelve(true)}else ult=t}};
  c.addEventListener('pointerup',fin);c.addEventListener('pointercancel',()=>{ini=null;c.style.transform=''});
  $$('[data-pz]',c).forEach(b=>{b.onclick=()=>abrePieza(b.dataset.pz,true);b.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();abrePieza(b.dataset.pz,true)}}});
}

/* aprendidas */
let APR=new Set();
try{APR=new Set(JSON.parse(localStorage.getItem('scriptorium-aprendidas')||'[]'))}catch(e){}
function aprende(w){APR.add(w.palabra);try{localStorage.setItem('scriptorium-aprendidas',JSON.stringify([...APR]))}catch(e){}}

/* ---------- piezas de interfaz ---------- */
function seal(o){return `<span class="origen o-${o}">${LANG[o]}</span>`}
const ICON={
  ok:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6"/></svg>',
  no:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};
function rootCard(x,w,lnk){
  const k=lnk?kk(x.t):'',ok=k&&ELEM.has(k);
  return `<div class="raiz${w.p[0]===x?' izq':''}${ok?' enl':''}"${ok?` role="button" tabindex="0" data-pz="${k}" aria-label="${clean(x.t)}: ver más palabras con esta pieza"`:''}><span class="raiz-t">${clean(x.t)}</span><span class="raiz-s"><span class="raiz-o" role="img" aria-label="${LANG[x.l]}">${x.l==='g'?'gr.':'lat.'}</span>${x.s.split(',')[0]}</span></div>`;
}
const raicesHtml=(w,peq,lnk)=>`<div class="raices${peq?' peq':''}">${w.p.map(x=>rootCard(x,w,lnk)).join('<span class="rz-barra" aria-hidden="true"></span>')}</div>`;
const SEP='<span class="bar-sep">/</span>';
const inline=w=>w.p.map(x=>x.t).join(SEP);
const sig=w=>w.p.map(x=>x.s.split(',')[0]).join(SEP);

/* ---------- enviar una palabra ---------- */
function yaExiste(txt){
  const n=norm(txt.trim());if(!n)return null;
  const w=ALL.find(x=>norm(x.palabra)===n);if(w)return w.ejemplo?'ya aparece como ejemplo en Piezas.':'ya está entre las palabras de etymos.';
  if(EJV.has(n))return 'ya aparece como ejemplo en Piezas.';
  // lo ya enviado lo decide el servidor (ya existe / ya pendiente): una copia local antigua no debe impedir reenviar
  return null;
}
const ESTRELLA='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>';
function abreOpina(){
  const d=$('#dlgOpina');let n=0;
  d.innerHTML=`<h2 id="t-opina">Tu opinión</h2>
  <p class="sub">Cuéntame qué te ha parecido o qué mejorarías. No escribas tu nombre ni datos personales.</p>
  <form id="frmOpina" novalidate>
    <div class="estrellas" role="radiogroup" aria-label="Valoración de 1 a 5 estrellas">${[1,2,3,4,5].map(i=>`<button type="button" role="radio" aria-checked="false" data-n="${i}" aria-label="${i} ${i===1?'estrella':'estrellas'}">${ESTRELLA}</button>`).join('')}</div>
    <label for="opTxt">Comentario (opcional)</label><textarea id="opTxt" maxlength="500"></textarea>
    <p class="dlg-msg" id="opMsg" aria-live="polite"></p>
    <div class="acciones"><button class="btn prim" type="submit">Enviar</button><button class="btn" type="button" id="opCerrar">Cerrar</button></div>
    <p class="contacto">¿Prefieres escribirme? <a href="mailto:etymos@acercate.pro">etymos@acercate.pro</a></p>
  </form>`;
  const msg=$('#opMsg'),bs=$$('.estrellas button',d);
  const pinta=()=>bs.forEach(b=>{const on=+b.dataset.n<=n;b.classList.toggle('on',on);b.setAttribute('aria-checked',String(+b.dataset.n===n))});
  bs.forEach(b=>b.onclick=()=>{n=+b.dataset.n;pinta();msg.textContent=''});
  $('#opCerrar').onclick=()=>d.close();
  $('#frmOpina').onsubmit=async ev=>{
    ev.preventDefault();
    if(!n){msg.className='dlg-msg mal';msg.textContent='Elige de 1 a 5 estrellas.';return}
    let r;
    try{r=await fetch('api/?a=opinar',{method:'POST',headers:{'Content-Type':'application/json','X-Etymos':'1'},body:JSON.stringify({estrellas:n,texto:$('#opTxt').value.trim()})})}
    catch(e){msg.className='dlg-msg mal';msg.textContent='Sin conexión: inténtalo de nuevo cuando tengas internet.';return}
    const j=await r.json().catch(()=>({}));
    if(!r.ok){msg.className='dlg-msg mal';msg.textContent=j.error||'No se ha podido enviar. Inténtalo de nuevo.';return}
    msg.className='dlg-msg bien';msg.textContent='Gracias por tu opinión.';n=0;pinta();$('#opTxt').value='';
  };
  d.showModal();bs[0].focus();
}
function abreEnviar(k){
  const d=$('#dlgEnviar'),e=k?ELEM.get(k):null;
  d.innerHTML=`<h2 id="t-env">${e?`Enviar un ejemplo de «${e.label}»`:'Enviar una palabra'}</h2>
  <p class="sub">${e?`Una palabra que lleve «${e.label}» (${e.s}).`:'Una palabra de ciencias que te haya llamado la atención.'} Tu profe la revisará antes de añadirla.</p>
  <form id="frmEnv" novalidate>
    <label for="envPal">Palabra</label><input id="envPal" type="text" autocomplete="off" required>
    <label for="envNota">¿Qué crees que significa? (si lo sabes)</label><textarea id="envNota"></textarea>
    <p class="dlg-msg" id="envMsg" aria-live="polite"></p>
    <div class="acciones"><button class="btn prim" type="submit">Enviar</button><button class="btn" type="button" id="envCerrar">Cerrar</button></div>
  </form>`;
  const msg=$('#envMsg'),pal=$('#envPal');
  const mira=()=>{const m=yaExiste(pal.value);msg.className='dlg-msg'+(m?' mal':'');msg.textContent=m?`«${pal.value.trim()}» ${m}`:'';return m};
  pal.oninput=()=>{const l=pal.value.toLowerCase();if(l!==pal.value){const a=pal.selectionStart,b=pal.selectionEnd;pal.value=l;try{pal.setSelectionRange(a,b)}catch(_){}}mira()};   // siempre en minúsculas, aunque se escriba en mayúsculas
  $('#envCerrar').onclick=()=>d.close();
  $('#frmEnv').onsubmit=async ev=>{
    ev.preventDefault();const v=pal.value.trim().toLowerCase();
    if(!v){msg.className='dlg-msg mal';msg.textContent='Escribe la palabra.';pal.focus();return}
    if(mira())return;
    let r;
    try{r=await Store.enviar({palabra:v,nota:$('#envNota').value.trim(),ejemploDe:k||''})}
    catch(er){msg.className='dlg-msg mal';msg.textContent=(er&&er.message)||'No se ha podido enviar. Inténtalo de nuevo.';return}
    if(r&&r.duplicada){msg.className='dlg-msg mal';msg.textContent=`«${v}» ${r.motivo}`;return}
    msg.className='dlg-msg bien';msg.textContent=`Gracias. «${v}» queda enviada para que la revisen.`;
    pal.value='';$('#envNota').value='';pal.focus();
  };
  d.showModal();pal.focus();
}

/* ---------- vistas ---------- */
const VISTAS=['hoy','mazo','diccionario','raices','preguntas','corta'];
let off=0;
function hash(s){let h=7;for(const ch of s)h=(h*31+ch.charCodeAt(0))>>>0;return h}
const ORDEN=[...WORDS].sort((a,b)=>hash(a.palabra)-hash(b.palabra));
function palabraDelDia(){const d=new Date();const n=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5);return ORDEN[(n+off)%ORDEN.length]}

function renderHoy(){
  const w=palabraDelDia();
  const fecha=new Date().toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});
  $('#v-hoy').innerHTML=`
  <div class="card pergamino">
    <p class="etq">Palabra del día · <time>${fecha}</time></p>
    <h2 class="sr">${w.palabra}: ${w.p.map(x=>x.t).join(' y ')}</h2>
    ${raicesHtml(w)}
    <div class="expl"><p>Literalmente: ${w.lit}</p><p>Hoy: ${w.uso}</p></div>
    <div class="acciones">
      <a class="btn prim" href="#preguntas">Practicar</a>
      <a class="btn" href="#diccionario" id="verDic">Ver en el diccionario</a>
      <button class="btn ghost" id="otra">Probar otra palabra (solo en la muestra)</button>
    </div>
  </div>
  <div class="card progreso"><strong>Palabras aprendidas</strong><meter min="0" max="${WORDS.length}" value="${APR.size}" aria-label="Palabras aprendidas"></meter><span>${APR.size} de ${WORDS.length}</span></div>`;
  $('#otra').onclick=()=>{off++;renderHoy();$('#otra').focus()};
  $('#verDic').onclick=()=>{D.q=w.palabra;D.abrir=w.palabra;$('#q').value=w.palabra};
}


/* barra A–Z con deslizable (piezas y diccionario) */
const ABC='abcdefghijklmnopqrstuvwxyz'.split('');
const letraDe=t=>{const c=norm(String(t).replace(/[^\p{L}]/gu,'')).charAt(0);return ABC.includes(c)?c:''};
const letraDelDia=con=>{const d=new Date(),k=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5);return con[k%con.length]};
/* items: lista sin filtrar por letra; txt: texto del que sale la inicial; S.l: letra actual; ajusta: si la letra está vacía pasa a la siguiente con palabras */
function abcPrepara(id,S,items,txt,unidad,ajusta,onChange){
  const root=$('#'+id),cnt={};ABC.forEach(c=>cnt[c]=0);items.forEach(x=>{const c=letraDe(txt(x));if(c)cnt[c]++});
  const con=ABC.filter(c=>cnt[c]);
  root.hidden=!con.length;if(!con.length){S.l=null;return cnt}
  if(!S.l)S.l=letraDelDia(con);else if(ajusta&&!cnt[S.l])S.l=con.find(c=>c>S.l)||con[con.length-1];
  const inp=$('input',root);
  if(!inp._ok){inp._ok=1;inp.addEventListener('input',()=>{S.l=ABC[+inp.value];onChange()})}
  inp.value=ABC.indexOf(S.l);
  $('.abc-l',root).textContent=S.l;
  const n=cnt[S.l];$('.abc-n',root).textContent=n?`${n} ${n===1?unidad[0]:unidad[1]}`:'sin '+unidad[1];
  inp.setAttribute('aria-valuetext',`${S.l}, ${n} ${n===1?unidad[0]:unidad[1]}`);
  $$('.abc-m i',root).forEach((m,i)=>m.className=cnt[ABC[i]]?'on':'');
  return cnt;
}
const D={q:'',l:null,o:'todas',g:'todos',todas:false,abrir:null};
function renderDic(ajusta){
  const q=norm(D.q.trim());
  const base=WORDS.filter(w=>(D.o==='todas'||w.origen===D.o)&&(D.todas||M.gua[w.palabra]));
  abcPrepara('abcD',D,base,w=>w.palabra,['palabra','palabras'],ajusta,()=>renderDic());
  if(q)$('#abcD').hidden=true;
  let L=base.filter(w=>q?norm(w.palabra+' '+w.lit+' '+w.uso+' '+w.p.map(x=>x.t+' '+x.s).join(' ')).includes(q):letraDe(w.palabra)===D.l);
  L.sort((a,b)=>a.palabra.localeCompare(b.palabra,'es'));
  $('#dicMi').textContent=`mi diccionario · ${Object.keys(M.gua).length}`;$('#dicTodas').textContent=`todas las palabras · ${WORDS.length}`;
  $('#dicMi').setAttribute('aria-pressed',String(!D.todas));$('#dicTodas').setAttribute('aria-pressed',String(D.todas));
  $('#cuenta').textContent=q?`${L.length} palabras encontradas`:D.l?`${L.length} palabras con la letra ${D.l}`:'';
  $('#fichas').innerHTML=L.length?L.map(w=>`<details class="ficha" ${D.abrir===w.palabra?'open':''}>
    <summary><span class="f-main"><span class="f-pal">${inline(w)}</span><span class="f-lit">${sig(w)}</span></span>${seal(w.origen)}${APR.has(w.palabra)?`<span class="aprend">${ICON.ok}Aprendida</span>`:''}</summary>
    <div class="ficha-cuerpo">${raicesHtml(w,true,true)}<div class="expl"><p>Literalmente: ${w.lit}</p><p>Hoy: ${w.uso}</p></div></div></details>`).join(''):(!D.todas&&!Object.keys(M.gua).length?'<p class="vacio card">Todavía no has guardado ninguna palabra. <a href="#mazo">Elige fichas en Aprende</a> y guarda las que ya conoces.</p>':(q?'<p class="vacio card">Ninguna palabra coincide. Prueba con otra búsqueda.</p>':`<p class="vacio card">No hay palabras con la letra ${D.l||''}. Desliza para ver otras letras.</p>`));
  D.abrir=null;
  $$('#fichas [data-pz]').forEach(b=>{b.onclick=ev=>{ev.preventDefault();abrePieza(b.dataset.pz,true)};b.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();abrePieza(b.dataset.pz,true)}}});
}
function initDic(){
  $('#q').oninput=e=>{D.q=e.target.value;renderDic()};
  $$('[data-o]').forEach(b=>b.onclick=()=>{D.o=b.dataset.o;$$('[data-o]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderDic()});
  $('#dicMi').onclick=()=>{D.todas=false;renderDic(true)};
  $('#dicTodas').onclick=()=>{D.todas=true;renderDic(true)};
}

/* preguntas: de una palabra conocida a otra nueva */
const Q={estado:'intro',lista:[],i:0,ok:0,racha:0,resp:false,sinPista:0};
const keyP=x=>kk(x.t)+'|'+norm(x.s.split(',')[0]);
const vista=w=>!!(M.gua[w.palabra]||M.pos[w.palabra]);
function familias(){
  const m={};
  WORDS.forEach(w=>w.p.forEach((x,i)=>{(m[keyP(x)]=m[keyP(x)]||[]).push({w,i})}));
  const base=Object.values(m).map(v=>v.filter(e=>visible(e.w)||vista(e.w))).filter(v=>new Set(v.map(e=>e.w.palabra)).size>1);
  const g=base.filter(v=>v.some(e=>M.gua[e.w.palabra]));
  if(g.length>=8)return g;
  /* pocas guardadas: se completan con piezas de palabras que solo ha visto */
  const v=base.filter(f=>!g.includes(f)&&f.some(e=>M.pos[e.w.palabra]));
  return [...g,...v];
}
function crearPregunta(fam){
  const guard=fam.filter(e=>M.gua[e.w.palabra]);
  const conocidas=guard.length?guard:fam.filter(e=>M.pos[e.w.palabra]);
  const ea=shuffle(conocidas)[0];
  const resto2=fam.filter(e=>e.w!==ea.w);
  const nuevas=resto2.filter(e=>!M.gua[e.w.palabra]);
  const eb=shuffle(nuevas.length?nuevas:resto2)[0];
  const A=ea.w, B=eb.w, sh=B.p[eb.i], otro=B.p[1-eb.i];
  const mismos=fam.map(e=>e.w).filter(v=>v!==B&&v.lit!==B.lit&&v.lit!==A.lit).map(v=>v.lit);
  const resto=WORDS.filter(v=>v!==B&&v.lit!==B.lit&&v.lit!==A.lit&&!mismos.includes(v.lit)).map(v=>v.lit);
  const d=[...new Set([...shuffle(mismos),...shuffle(resto)])].slice(0,3);
  return {A,B,vista:!M.gua[A.palabra],sh,otro,opts:shuffle([B.lit,...d]),cor:B.lit,h:0,fmt:s=>s,fam:fam.map(e=>e.w)};
}
function nuevaRonda(){
  const fs=shuffle(familias()).slice(0,8);
  Object.assign(Q,{estado:'q',lista:fs.map(crearPregunta),i:0,ok:0,racha:0,resp:false,sinPista:0});
}
function textoPista(q,n){
  const sh=clean(q.sh.t);
  if(n===1)return `Fíjate en cómo se parte <strong>${inline(q.B)}</strong>: las dos palabras comparten «${sh}».`;
  if(n===2)return `«${sh}» significa «${q.sh.s}». Solo falta averiguar la otra parte.`;
  return `La otra parte de «${q.B.palabra}» es «${clean(q.otro.t)}», que significa «${q.otro.s}».`;
}
function renderQuiz(foco){
  const el=$('#quiz');
  if(Q.estado==='intro'&&!familias().length){
    el.innerHTML=`<h2 class="titulo-sec">Quiz</h2><p class="sub">Las preguntas parten de palabras que ya conoces, es decir, las que has guardado en tu diccionario o, si hay pocas, las que has visto en el mazo. Todavía no hay ninguna con la que se pueda preguntar. Pasa por el mazo y vuelve.</p>
    <div class="acciones" style="justify-content:flex-start"><a class="btn prim" href="#mazo">Ir a Aprende</a></div>`;return;
  }
  if(Q.estado==='intro'){
    el.innerHTML=`<h2 class="titulo-sec">${saludo('¿comenzamos el quiz?')||'Quiz'}</h2><p class="sub">Te enseño una palabra que ya conoces (o has visto) y tú averiguas qué significa otra que comparte una raíz con ella. Si te atascas, puedes pedir hasta tres pistas. Salen de las palabras que has guardado; hasta ocho preguntas por ronda.</p>
    <div class="acciones" style="justify-content:flex-start"><button class="btn prim" id="empezar">Empezar la ronda</button></div>`;
    $('#empezar').onclick=()=>{nuevaRonda();renderQuiz(true)};return;
  }
  if(Q.estado==='fin'){
    const t=Q.ok>=8?'gran etimólogo':Q.ok>=6?'etimólogo':Q.ok>=4?'aprendiz de etimólogo':'principiante';
    el.innerHTML=`<div class="centro"><p class="etq">Fin de la ronda</p><p class="grande" id="foco" tabindex="-1">${Q.ok} de ${Q.lista.length}</p>
    <p class="lit">${Q.sinPista} sin pedir ninguna pista. Has llegado a <strong>${t}</strong>.</p>
    <div class="lacres" aria-hidden="true">${Q.lista.map((q,i)=>i<Q.ok?`<span class="lacre-ok">${ICON.ok}</span>`:'').join('')}</div>
    <div class="acciones"><button class="btn prim" id="otraR">Otra ronda</button><a class="btn" href="#corta">Corta</a></div></div>`;
    $('#otraR').onclick=()=>{nuevaRonda();renderQuiz(true)};if(foco)$('#foco').focus();return;
  }
  const q=Q.lista[Q.i], L='ABCD';
  el.innerHTML=`<div class="meta"><span>Pregunta ${Q.i+1} de ${Q.lista.length}</span><span>Aciertos ${Q.ok}${Q.racha>1?` · Racha ${Q.racha}`:''}</span></div>
  <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="${Q.lista.length}" aria-valuenow="${Q.i}"><i style="width:${Q.i/Q.lista.length*100}%"></i></div>
  <div class="fila-q">
    <div class="conoces-b"><p class="etq">${saludo(q.vista?'has visto esta palabra':'ya conoces esta palabra')||(q.vista?'Has visto':'Ya conoces')}</p>${raicesHtml(q.A,true)}</div>
    <div class="pregunta-b"><h2 class="enun" id="foco" tabindex="-1"><span aria-hidden="true">¿Qué significará:</span><span class="sr">¿Qué significará «${q.B.palabra}»?</span></h2>
      <div class="raices peq entera" aria-hidden="true"><div class="raiz izq"><span class="raiz-t">${q.B.palabra}</span></div></div></div>
    <button class="btn ghost pedir-b" id="pedir"></button>
  </div>
  <div id="pistas" aria-live="polite"></div>
  <div class="opts">${q.opts.map((o,k)=>`<button class="opt" data-o="${o}"><span class="letra" aria-hidden="true">${L[k]}</span><span>${q.fmt(o)}</span><span class="est"></span></button>`).join('')}</div>
  <div id="fb" aria-live="polite"></div>`;
  const pintaPistas=()=>{
    $('#pistas').innerHTML=[1,2,3].filter(n=>n<=q.h).map(n=>`<p class="pista">${textoPista(q,n)}</p>`).join('');
    const p=$('#pedir');p.textContent=q.h>=3?'No hay más pistas':`Pedir una pista (${q.h} de 3)`;p.disabled=q.h>=3||Q.resp;
  };
  pintaPistas();
  $('#pedir').onclick=()=>{if(q.h<3){q.h++;pintaPistas()}};
  $$('.opt').forEach(b=>b.onclick=()=>responder(b.dataset.o));
  if(foco)$('#foco').focus();
}
function responder(o){
  const q=Q.lista[Q.i];if(Q.resp)return;Q.resp=true;
  const bien=o===q.cor;
  if(bien){Q.ok++;Q.racha++;if(!q.h)Q.sinPista++;aprende(q.B)}else Q.racha=0;
  Store.evento('q',q.B.palabra,{ok:bien?1:0,p:q.h||0});
  $('#pedir').disabled=true;
  $$('.opt').forEach(b=>{b.disabled=true;
    if(b.dataset.o===q.cor){b.classList.add('bien');$('.est',b).innerHTML=ICON.ok+'<span>Correcta</span>'}
    else if(b.dataset.o===o){b.classList.add('mal');$('.est',b).innerHTML=ICON.no+'<span>Tu respuesta</span>'}});
  const w=q.B, ult=Q.i===Q.lista.length-1, sh=clean(q.sh.t);
  const otras=q.fam.filter(v=>v!==w).map(v=>v.palabra).join(', ');
  $('#fb').innerHTML=`<div class="fb ${bien?'bien':'mal'}"><h3>${bien?ICON.ok+'Correcto':ICON.no+'Casi'}</h3>
    <div class="ficha ficha-fb"><div class="ficha-sum"><span class="f-main"><span class="f-pal">${inline(w)}</span><span class="f-lit">${sig(w)}</span></span>${seal(w.origen)}</div>
      <div class="ficha-cuerpo"><div class="expl"><p>Literalmente: ${w.lit}</p><p>Hoy: ${w.uso}</p></div></div></div>
    <p class="fb-tb">Con «${sh}» (${q.sh.s}) también: ${otras}.</p>
    <div class="acciones" style="justify-content:flex-start"><button class="btn prim" id="sig">${ult?'Ver resultado':'Siguiente'}</button></div></div>`;
  $('#sig').focus();
  $('#sig').onclick=()=>{if(ult)Q.estado='fin';else{Q.i++;Q.resp=false}renderQuiz(true)};
}

/* corta la palabra */
const C={estado:'intro',lista:[],i:0,limpias:0,paso:1,cuts:new Set(),fallos:0,errores:0,hechas:[false,false],msg:''};
function nuevaPalabraC(){Object.assign(C,{paso:1,pos:0,fallos:0,errores:0,hechas:[false,false],msg:'',opc:null,cont:-1,evi:-1})}
function renderC(foco){
  const el=$('#corta');
  if(C.estado==='intro'){
    el.innerHTML=`<h2 class="titulo-sec">${saludo('¿cortamos palabras?')||'Corta'}</h2><p class="sub">Mueve la barra entre las letras para partir la palabra y después averigua qué significa cada parte. Cinco palabras por ronda.</p>
    <div class="acciones" style="justify-content:flex-start"><button class="btn prim" id="empC">Empezar</button></div>`;
    $('#empC').onclick=()=>{Object.assign(C,{estado:'juego',lista:shuffle(WORDS).slice(0,5),i:0,limpias:0});nuevaPalabraC();renderC(true)};return;
  }
  if(C.estado==='fin'){
    el.innerHTML=`<div class="centro"><p class="etq">Fin de la ronda</p><p class="grande" id="foco" tabindex="-1">${C.limpias} de ${C.lista.length}</p>
    <p class="lit">Palabras resueltas sin ningún fallo.</p>
    <div class="acciones"><button class="btn prim" id="otraC">Otra ronda</button><a class="btn" href="#preguntas">Quiz</a></div></div>`;
    $('#otraC').onclick=()=>{Object.assign(C,{estado:'juego',lista:shuffle(WORDS).slice(0,5),i:0,limpias:0});nuevaPalabraC();renderC(true)};if(foco)$('#foco').focus();return;
  }
  const w=C.lista[C.i], letras=Array.from(w.palabra), n=letras.length, ok=Array.from(w.p[0].t).length;
  const cab=`<div class="meta"><span>Palabra ${C.i+1} de ${C.lista.length}</span><span>Sin fallos ${C.limpias}</span></div>
    <div class="barra"><i style="width:${C.i/C.lista.length*100}%"></i></div>`;
  if(C.paso===1){
    if(C.pos==null)C.pos=0;
    el.innerHTML=cab+`<h2 class="enun" id="foco" tabindex="-1">¿Dónde se parte esta palabra?</h2>
    <p class="sub">Arrastra la barra, toca una letra o usa las flechas. Después pulsa Cortar.</p>
    <div class="tiles" id="tiles" role="slider" tabindex="0" style="--n:${n+1}" aria-label="Barra de corte de ${w.palabra}" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${C.pos}">${letras.map(ch=>`<span class="tile">${ch}</span>`).join('')}</div>
    <div class="mando"><button class="btn" id="izq" aria-label="Mover la barra a la izquierda"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button class="btn prim" id="cortar">Cortar aquí</button><button class="btn" id="der" aria-label="Mover la barra a la derecha"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>
    <p class="msg" id="msg" aria-live="polite">${C.msg}</p>`;
    const T=$('#tiles');
    const poner=p=>{
      C.pos=Math.min(n,Math.max(0,p));
      const b=$('.cortebar',T);if(b)b.remove();
      const bar=document.createElement('span');bar.className='cortebar';bar.setAttribute('aria-hidden','true');
      T.insertBefore(bar,$$('.tile',T)[C.pos]);
      T.setAttribute('aria-valuenow',C.pos);
      T.setAttribute('aria-valuetext',C.pos===0?'antes de la primera letra':C.pos===n?'después de la última letra':'entre '+letras[C.pos-1]+' y '+letras[C.pos]);
    };
    poner(C.pos);
    const mover=(x,y)=>{
      const L=$$('.tile',T);let best=0,bd=1e9;
      L.forEach((e,k)=>{const r=e.getBoundingClientRect();const d=Math.hypot(r.left+r.width/2-x,(r.top+r.height/2-y)*2);if(d<bd){bd=d;best=k}});
      const r=L[best].getBoundingClientRect();poner(x<r.left+r.width/2?best:best+1);
    };
    let arrastra=false;
    T.addEventListener('pointerdown',e=>{arrastra=true;try{T.setPointerCapture(e.pointerId)}catch(_){}mover(e.clientX,e.clientY);T.focus()});
    T.addEventListener('pointermove',e=>{if(arrastra)mover(e.clientX,e.clientY)});
    ['pointerup','pointercancel'].forEach(t=>T.addEventListener(t,()=>{arrastra=false}));
    T.addEventListener('keydown',e=>{
      if(e.key==='ArrowLeft'){e.preventDefault();poner(C.pos-1)}
      else if(e.key==='ArrowRight'){e.preventDefault();poner(C.pos+1)}
      else if(e.key==='Enter'){e.preventDefault();cortar()}
    });
    $('#izq').onclick=()=>poner(C.pos-1);$('#der').onclick=()=>poner(C.pos+1);
    const cortar=()=>{
      if(C.pos===ok){C.paso=2;C.msg='';renderC(true);return}
      if(C.pos===0||C.pos===n){C.msg='Mueve la barra entre dos letras.';$('#msg').textContent=C.msg;return}
      C.fallos++;C.msg=C.fallos>=2?`Ahí no. La primera parte tiene ${ok} letras.`:'Ahí no. Prueba en otro punto.';
      $('#msg').textContent=C.msg;T.classList.remove('shake');void T.offsetWidth;T.classList.add('shake');
    };
    $('#cortar').onclick=cortar;
    if(foco)$('#foco').focus();return;
  }
  const L='ABC';
  if(!C.opc)C.opc=w.p.map(x=>shuffle([x.s,...shuffle(ROOTS.filter(r=>r.s!==x.s&&clean(r.t)!==clean(x.t))).slice(0,2).map(r=>r.s)]));
  const fin=C.hechas.every(Boolean);
  el.innerHTML=cab+`<p class="grande">${inline(w)}</p><h2 class="enun centro" id="foco" tabindex="-1">¿Qué significa cada parte?</h2>
  <div class="partes2">${w.p.map((x,j)=>`<div class="grupo" data-j="${j}"><p class="grande" style="font-size:2.2rem">${x.t}</p>
    <div class="opts">${C.opc[j].map((s,k)=>`<button class="opt" data-j="${j}" data-s="${s.replace(/"/g,'&quot;')}" ${C.hechas[j]?'disabled':''}><span class="letra" aria-hidden="true">${L[k]}</span><span>${cap(s)}</span><span class="est"></span></button>`).join('')}</div></div>`).join('')}</div>
  <p class="msg" id="msg" aria-live="polite"></p><div id="fin"></div>`;
  $$('.opt').forEach(b=>{const j=+b.dataset.j,s=b.dataset.s,x=w.p[j];
    if(C.hechas[j]&&s===x.s){b.classList.add('bien');$('.est',b).innerHTML=ICON.ok+'<span>Correcta</span>'}
    if(C.malas&&C.malas.has(j+'|'+s)){b.classList.add('mal');b.disabled=true;$('.est',b).innerHTML=ICON.no+'<span>No es</span>'}
    b.onclick=()=>{
      if(s===x.s){C.hechas[j]=true;C.msg='';}
      else{C.errores++;(C.malas=C.malas||new Set()).add(j+'|'+s);C.msg='No es esa. Prueba con otra.'}
      renderC();if(!C.hechas.every(Boolean))$('#msg').textContent=C.msg}});
  if(fin)terminarPalabra();
  if(foco)$('#foco').focus();
}
function terminarPalabra(){
  const w=C.lista[C.i];
  if(!$('#fin'))return;
  if(C.finalizada===C.i)return;
  const limpia=C.fallos===0&&C.errores===0;
  if(limpia&&C.cont!==C.i){C.limpias++;C.cont=C.i}
  if(C.evi!==C.i){C.evi=C.i;Store.evento('c',w.palabra,{l:limpia?1:0})}
  aprende(w);
  const ult=C.i===C.lista.length-1;
  $('#fin').innerHTML=`<div class="fb bien"><h3>${ICON.ok}${limpia?'Sin ningún fallo':'Resuelta'}</h3>
   <div class="ficha ficha-fb"><div class="ficha-sum"><span class="f-main"><span class="f-pal">${inline(w)}</span><span class="f-lit">${sig(w)}</span></span>${seal(w.origen)}</div>
     <div class="ficha-cuerpo"><div class="expl"><p>Literalmente: ${w.lit}</p><p>Hoy: ${w.uso}</p></div></div></div>
   <div class="acciones" style="justify-content:flex-start"><button class="btn prim" id="sigC">${ult?'Ver resultado':'Siguiente palabra'}</button></div></div>`;
  $('#sigC').focus();
  $('#sigC').onclick=()=>{C.malas=null;if(ult)C.estado='fin';else{C.i++;nuevaPalabraC()}renderC(true)};
}

/* ---------- prefijos y sufijos ---------- */
const TABLA=DATOS.elementos.map(e=>[e.clave,e.forma,e.tipo,e.o,e.s,''].join('|')).join('\n');
const ALIAS={"an": "a", "gastero": "gastro", "logia": "logo", "liti": "lito", "oste": "osteo", "artr": "artro", "bronqu": "bronco", "cefalia": "cefalo", "centrismo": "centro", "cotiledonea": "cotiledon", "cutaneo": "cutis", "globina": "globo", "latero": "lateral", "marino": "mar", "nato": "natal", "oxido": "oxi", "tonico": "tono", "venoso": "vena", "cicleta": "ciclo", "biotico": "bio", "trofizacion": "trofo", "biosis": "bio", "ontologia": "onto", "porosis": "poro", "cuadru": "cuadri", "fonia": "fono", "trofia": "trofo", "gamia": "gamo", "sferio": "sfera", "termia": "termo", "dermico": "dermo", "geneo": "geno", "nomia": "nomo", "termico": "termo", "dermis": "dermo", "sim": "sin", "scopico": "scopio", "litico": "lito", "pale": "paleo", "cardia": "cardio", "grafia": "grafo", "metria": "metro", "tropismo": "tropo", "logico": "logo", "neur": "neuro", "dermat": "dermo", "dermato": "dermo", "gastr": "gastro", "nefr": "nefro", "neumon": "neumo", "hepat": "hepato", "rin": "rino", "patia": "pato", "fila": "filo", "tomia": "tomo", "acua": "aqua", "acui": "aqua", "ovi": "ovo", "bara": "baro", "hidr": "hidro", "hidrato": "hidro", "fobo": "fobia", "electr": "electro", "atomico": "tomo", "plastico": "plasma", "grama": "gramo", "metrico": "metro", "log": "logo", "ant": "anti", "ciclon": "ciclo", "mio": "mi", "leuc": "leuco", "gluc": "gluco", "met": "meta", "cat": "cata", "electrico": "electro", "magnetismo": "magneto", "dinamo": "dinamica", "bari": "baro", "nomio": "nomial", "bola": "bolismo", "gonal": "gono", "recta": "rect", "esfera": "sfera", "megalo": "mega", "demia": "demo", "teismo": "teo", "teon": "teo", "cromia": "cromo", "ion": "iono", "oxia": "oxi", "algesico": "algia", "stasia": "stasis", "statica": "stasis", "stato": "stasis", "gnostico": "gnosis", "cario": "cariota", "genico": "geno", "genesis": "geno", "biota": "bio", "cronismo": "crono", "arqueo": "arque", "onimo": "nimia", "seudo": "pseudo", "cultivo": "cultura", "tecnia": "tecno", "nautica": "nauta", "cosmos": "cosmo", "visual": "vision", "ot": "oto", "rrea": "rreico", "aster": "astro", "octa": "octo", "doncia": "odonto", "audi": "audio", "hom": "homo", "hip": "hipo", "dipl": "diplo", "hapl": "haplo", "climo": "clima", "rrecta": "rect", "mon": "mono", "omio": "nomial", "olig": "oligo", "seud": "pseudo", "acr": "acro"};
const kk=k=>{k=norm(k);return ALIAS[k]||k};
const TIPOS={p:'prefijo',s:'sufijo',r:'raíz'};
const ELEM=new Map(), EJ=[], EJV=new Set();
function addEj(w,partes,lit,pal){const n=norm(w);if(EJV.has(n))return;EJV.add(n);EJ.push({id:EJ.length,w,partes,lit,pal})}
ALL.forEach(w=>addEj(w.palabra,w.p.map(x=>({t:x.t,k:kk(x.t)})),w.lit,w));
TABLA.split('\n').forEach(l=>{
  if(!l.trim())return;const [k,label,tipo,o,sg,ejs]=l.split('|');
  ELEM.set(kk(k),{k:kk(k),label,tipo,o,s:sg,ej:[]});
  (ejs||'').split(';').filter(Boolean).forEach(e=>{const [w,ps]=e.split(':');
    addEj(w,ps.split('+').map(p=>{const [t,key]=p.includes('=')?p.split('='):[p,p];return {t,k:kk(key)}}))});
});
ALL.forEach(w=>w.p.forEach((x,i)=>{const k=kk(x.t);if(!ELEM.has(k))ELEM.set(k,{k,label:'',tipo:i?'s':'p',o:x.l,s:x.s,ej:[],auto:true,t:clean(x.t),pos:new Set()});
  const e=ELEM.get(k);if(e.auto)e.pos.add(i)}));
ELEM.forEach(e=>{if(e.auto){e.tipo=e.pos.size>1?'r':[...e.pos][0]?'s':'p';e.label=e.tipo==='p'?e.t+'-':e.tipo==='s'?'-'+e.t:e.t}});
EJ.forEach(x=>{x.partes.forEach(p=>{const e=ELEM.get(p.k);if(e&&!e.ej.includes(x))e.ej.push(x)})});
/* variantes (pedo/podo): las dos fichas se muestran juntas y comparten ejemplos */
(typeof DATOS!=='undefined'?DATOS.elementos:[]).forEach(d=>{const e=ELEM.get(kk(d.clave));if(!e||!d.v)return;
  e.v=d.v.map(kk).filter(x=>x!==e.k&&ELEM.has(x))});
const _ej0=new Map([...ELEM.values()].map(e=>[e.k,e.ej.slice()]));
ELEM.forEach(e=>{if(e.v&&e.v.length)e.v.forEach(x=>(_ej0.get(x)||[]).forEach(j=>{if(!e.ej.includes(j))e.ej.push(j)}))});
const etq=e=>e.label+(e.v&&e.v.length?` (o ${e.v.map(x=>ELEM.get(x).label).join(', ')})`:'');
ELEM.forEach(e=>e.ej.sort((a,b)=>a.w.localeCompare(b.w,'es')));
const glosa=x=>x.lit||(x.partes.every(p=>ELEM.has(p.k))?x.partes.map(p=>ELEM.get(p.k).s.split(',')[0]).join(SEP):'');
const RZ={q:'',t:'todos',o:'todas',abrir:null};
function ejHtml(x,cur){
  return `<li><span class="rz-w">${x.partes.map(p=>{const e=ELEM.get(p.k);
    const es=p.k===cur||((ELEM.get(cur)||{}).v||[]).includes(p.k);
    if(!e||es)return `<span class="${es?'rz-act':''}">${p.t}</span>`;
    return `<button class="rz-link" data-k="${p.k}" aria-label="${p.t}: ver ${e.label}">${p.t}</button>`}).join(SEP)}</span>${x.pal&&x.pal.uso?`<button type="button" class="rz-def" data-ej="${x.id}" aria-label="ver qué significa ${x.w}">›</button>`:''}${glosa(x)?` <span class="rz-g">${glosa(x)}</span>`:''}</li>`;
}
function renderRaices(){
  const q=norm(RZ.q.trim());
  const todas=[...ELEM.values()];
  abcPrepara('abcR',RZ,todas,e=>e.label,['pieza','piezas'],false,()=>renderRaices());
  if(q)$('#abcR').hidden=true;
  const L=todas.filter(e=>q?norm(e.label+' '+e.s+' '+e.ej.map(x=>x.w).join(' ')).includes(q):letraDe(e.label)===RZ.l);
  L.sort((a,b)=>norm(a.label.replace(/-/g,'')).localeCompare(norm(b.label.replace(/-/g,'')),'es'));
  $('#cuentaR').textContent=q?`${L.length} piezas encontradas`:RZ.l?`${L.length} piezas con la letra ${RZ.l}`:'';
  $('#fichasR').innerHTML=L.length?L.map(e=>`<details class="ficha" data-k="${e.k}" ${RZ.abrir===e.k?'open':''}>
    <summary><span class="f-main"><span class="f-pal">${etq(e)}</span><span class="f-lit">${e.s}</span></span><span class="origen o-${e.o}">${TIPOS[e.tipo]} · ${LANG[e.o]}</span></summary>
    <div class="ficha-cuerpo">${e.ej.length?`<p class="rz-t">Se usa en palabras como:</p><ul class="rz-ej">${e.ej.map(x=>ejHtml(x,e.k)).join('')}</ul>`:'<p class="rz-t">Todavía no hay palabras de ejemplo.</p>'}<p class="env-p"><button class="btn ghost" data-env="${e.k}">Enviar otro ejemplo</button></p></div></details>`).join(''):'<p class="vacio card">No hay nada con esa búsqueda.</p>';
  $$('.rz-link').forEach(b=>b.onclick=()=>abrirRaiz(b.dataset.k));
  enlazaDef(document);
  $$('[data-env]').forEach(b=>b.onclick=()=>abreEnviar(b.dataset.env));
  if(RZ.abrir){const d=$(`#fichasR details[data-k="${RZ.abrir}"]`);RZ.abrir=null;if(d)setTimeout(()=>d.scrollIntoView({block:'center'}),0)}
}

/* ventana flotante con una palabra de ejemplo: sus piezas, lo que significa literalmente y a qué se refiere hoy */
function abrePalabra(id){
  const x=EJ[id],w=x&&x.pal;if(!w)return;const d=$('#dlgPalabra');
  d.innerHTML=`<h2 id="t-palabra" class="pz-t">${inline(w)}</h2>
  ${raicesHtml(w,true)}
  <div class="expl"><p>Literalmente: ${w.lit}</p><p>Hoy: ${w.uso}</p></div>
  <div class="acciones"><button class="btn prim" type="button" id="plCerrar">cerrar</button></div>`;
  $('#plCerrar').onclick=()=>d.close();
  if(!d.open)d.showModal();
  d.scrollTop=0;$('#plCerrar').focus({preventScroll:true});
}
$('#dlgPalabra').addEventListener('click',ev=>{if(ev.target===ev.currentTarget)ev.currentTarget.close()});
const enlazaDef=ra=>$$('.rz-def',ra).forEach(b=>{b.onclick=()=>abrePalabra(+b.dataset.ej)});

/* ventana con una pieza (prefijo, sufijo o raíz) sin salir del diccionario */
const PZ={pila:[]};
function abrePieza(k,nuevo){
  const e=ELEM.get(k);if(!e)return;const d=$('#dlgPieza');
  if(nuevo)PZ.pila=[];PZ.pila.push(k);
  d.innerHTML=`<p class="pz-o"><span class="origen o-${e.o}">${TIPOS[e.tipo]} · ${LANG[e.o]}</span></p>
  <h2 id="t-pieza" class="pz-t">${etq(e)}</h2><p class="pz-s">${e.s}</p>
  ${e.ej.length?`<p class="rz-t">Se usa en palabras como:</p><ul class="rz-ej">${e.ej.map(x=>ejHtml(x,e.k)).join('')}</ul>`:'<p class="rz-t">Todavía no hay palabras de ejemplo.</p>'}
  <div class="acciones">${PZ.pila.length>1?'<button class="btn" type="button" id="pzAtras">‹ volver</button>':''}<button class="btn prim" type="button" id="pzCerrar">cerrar</button></div>`;
  $$('.rz-link',d).forEach(b=>b.onclick=()=>abrePieza(b.dataset.k));
  enlazaDef(d);
  $('#pzCerrar').onclick=()=>d.close();
  const at=$('#pzAtras');if(at)at.onclick=()=>{PZ.pila.pop();const k0=PZ.pila.pop();abrePieza(k0)};
  if(!d.open)d.showModal();
  d.scrollTop=0;$('#pzCerrar').focus({preventScroll:true});
}
$('#dlgPieza').addEventListener('click',ev=>{if(ev.target===ev.currentTarget)ev.currentTarget.close()});
function abrirRaiz(k){
  Object.assign(RZ,{q:'',t:'todos',o:'todas',abrir:k,l:letraDe(ELEM.get(k).label)||RZ.l});
  $('#qR').value='';
  if(location.hash!=='#raices')location.hash='#raices';else renderRaices();
}
function initRaices(){
  $('#qR').oninput=e=>{RZ.q=e.target.value;renderRaices()};
}

/* ---------- navegación ---------- */
function ir(){
  const v=VISTAS.includes(location.hash.slice(1))?location.hash.slice(1):'mazo';
  window.scrollTo(0,0);
  VISTAS.forEach(n=>{$('#v-'+n).hidden=n!==v});
  $$('.tabs a').forEach(a=>{if(a.dataset.v===v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  if(v==='hoy')renderHoy();
  if(v==='mazo')renderMazo();
  if(v==='diccionario')renderDic();
  if(v==='raices')renderRaices();
  if(v==='preguntas')renderQuiz();
  if(v==='corta')renderC();
}
window.addEventListener('hashchange',ir);

/* ---------- panel de accesibilidad ---------- */
let prev=null;
function abrir(){prev=document.activeElement;$('#velo').classList.add('abierto');$('#panelAcc').classList.add('abierto');$('#rango').focus()}
function cerrar(){$('#velo').classList.remove('abierto');$('#panelAcc').classList.remove('abierto');if(prev)prev.focus()}
$('#btnAcc').onclick=abrir;$('#btnOpina').onclick=()=>{cerrar();abreOpina()};$('#cerrarAcc').onclick=cerrar;$('#velo').onclick=cerrar;
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('#panelAcc').classList.contains('abierto'))cerrar();
  if(e.key==='Tab'&&$('#panelAcc').classList.contains('abierto')){
    const f=$$('button,input',$('#panelAcc')).filter(x=>!x.disabled);const a=f[0],z=f[f.length-1];
    if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}
});
$('#rango').oninput=e=>{S.size=+e.target.value;aplicar()};
$('#menos').onclick=()=>{S.size=Math.max(85,S.size-10);aplicar()};
$('#mas').onclick=()=>{S.size=Math.min(180,S.size+10);aplicar()};
$$('.sw').forEach(b=>b.onclick=()=>{S[b.dataset.k]=!S[b.dataset.k];aplicar()});
$$('[data-tema]').forEach(b=>b.onclick=()=>{S.tema=b.dataset.tema;aplicar()});
$$('[data-fuente]').forEach(b=>b.onclick=()=>{S.fuente=b.dataset.fuente;aplicar()});
$('#reset').onclick=()=>{S={...DEF};aplicar()};

$('#nPal').textContent=WORDS.length;
aplicar();initDic();initRaices();
$('#btnEnv').onclick=()=>abreEnviar();
$('#btnClase').onclick=abreClase;Clase.alCambiar(pintaClase);pintaClase();
try{if(localStorage.getItem('etymos-elegir')==='1'&&Clase.activa()){localStorage.removeItem('etymos-elegir');setTimeout(abreElegir,700)}}catch(e){}
function introVisto(){try{return localStorage.getItem('etymos-intro')==='1'}catch(e){return true}}
function muestraIntro(){
  if(introVisto()||(location.hash&&location.hash!=='#mazo'))return;
  const ini=$('#dlgInicio');if(!ini||!ini.showModal)return;
  const marca=()=>{try{localStorage.setItem('etymos-intro','1')}catch(e){}};
  ini.showModal();$('#iniLibre').focus();
  $('#iniLibre').onclick=()=>{ini.close();const d=$('#dlgIntro');d.showModal();$('#introOk').focus();$('#introOk').onclick=()=>{marca();d.close()}};
  $('#iniCodigo').onclick=()=>{marca();ini.close();abreClase()};
  $('#iniProfe').onclick=()=>{marca();location.href='profe/'};
  ini.addEventListener('cancel',ev=>ev.preventDefault());
}
if(location.hash!==''&&location.hash!=='#mazo'){try{history.replaceState(null,'',location.pathname+location.search+'#mazo')}catch(e){location.hash='#mazo'}}
Store.cargar().then(e=>{M.gua=e.guardadas;M.pos=e.pospuestas;M.curso=e.perfil.curso;ir();setTimeout(muestraIntro,400)}).catch(()=>{ir();setTimeout(muestraIntro,400)}).finally(()=>{LISTO=true;setTimeout(()=>{Store.reenviaPendientes().catch(()=>{})},1500);ALIAS_VISTO=aliasAct()});
};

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
