/* WSZ – gemeinsames Script für alle Seiten.
   Städte-Daten kommen aus staedte.js (window.WSZ_CITIES). Öffentlich: nur echte Städte, Zahlen ab 0. Entwurf: Beispieldaten.
   Mit Server (window.WSZ_API, siehe _server/): Zusagen werden gespeichert und erst nach Klick in der Bestätigungsmail gezählt.
   Ohne Server: öffentlich „Zusagen sind bald möglich“, im Entwurf eine Simulation im eigenen Browser. */
(function(){
  'use strict';
  var C=(window.WSZ_CITIES||[]).map(function(c){var o={};for(var k in c)o[k]=c[k];return o});
  var B=document.documentElement.getAttribute('data-base')||'';
  var DRAFT=document.documentElement.hasAttribute('data-entwurf');
  var API=(window.WSZ_API||'').replace(/\/?$/,'/'); if(API==='/')API='';
  var byId={}; C.forEach(function(c){byId[c.id]=c});
  function fmt(n){return n.toLocaleString('de-DE')}
  function esc(s){return String(s).replace(/[&<>"]/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]})}
  function cityUrl(id){return B+'staedte/'+id+'.html'}

  /* ---------- Versprechen-Status ---------- */
  // Öffentlich und Entwurf getrennt merken (gleiche Domain), sonst taucht eine Test-Zusage öffentlich auf
  var KEY='wsz-pledge'+(DRAFT?'-entwurf':''), PKEY='wsz-pending'+(DRAFT?'-entwurf':'');
  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return null}}
  var mine=(DRAFT||API)?ls(KEY):null;
  if(mine&&!byId[mine])mine=null;
  if(mine&&DRAFT)byId[mine].c+=1;          // Entwurf: Simulation; mit Server kommen die Zahlen vom Server
  var pending=null; try{pending=JSON.parse(ls(PKEY)||'null')}catch(e){}
  if(pending&&(!byId[pending.id]||Date.now()-pending.t>48*3600e3)){pending=null;ls(PKEY,null)}
  var thanks={}, renderers=[];
  function total(){return C.reduce(function(s,c){return s+c.c},0)}
  function updateCounts(){
    var els=document.querySelectorAll('[data-count]');
    for(var i=0;i<els.length;i++){var id=els[i].getAttribute('data-count'),n=id==='total'?total():(byId[id]?byId[id].c:0);els[i].textContent=fmt(n);var w=els[i].closest('[data-zero-hide]');if(w)w.hidden=!n}
  }
  function rerender(){renderers.forEach(function(f){f()});updateCounts()}

  /* Hier später an den Server schicken, z. B.:
     fetch('/api/versprechen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}) */
  function sendPledge(data){
    if(!API)return DRAFT?Promise.resolve({status:'demo'}):Promise.reject({fehler:'Zusagen sind noch nicht freigeschaltet.'});
    return fetch(API+'versprechen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
      .then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok)throw j;return j})},
            function(){throw {fehler:'Keine Verbindung. Bitte prüf dein Internet und versuch es nochmal.'}});
  }
  function loadCounts(){
    if(!API)return;
    fetch(API+'zahlen').then(function(r){return r.ok?r.json():null}).then(function(z){
      if(!z||!z.staedte)return;
      C.forEach(function(c){c.c=z.staedte[c.id]||0});
      rerender();
    }).catch(function(){});
  }
  function pendingHTML(c){
    return '<div class="done"><span class="badge">Fast geschafft</span><p>Wir haben dir eine Mail geschickt. Erst wenn du den Link darin anklickst, zählt dein Versprechen für '+c.n+'.</p><p class="small">Keine Mail da? Schau im Spam-Ordner nach. Doch nicht dabei? Dann klick den Link nicht an, unbestätigte Angaben löschen wir nach 48 Stunden. <button type="button" class="pf-cancel" data-unpend="'+c.id+'">Zurücksetzen</button></p></div>';
  }

  /* ---------- Versprechen löschen ---------- */
  var delAsk=null, gone={};
  function goneHTML(c){
    if(gone[c.id]==='mail')return '<span class="note" role="status">Wir haben dir einen Link zum Löschen geschickt. Sobald du ihn anklickst, sind deine Angaben weg.</span>';
    if(gone[c.id]==='demo')return '<span class="note" role="status">Dein Versprechen für '+c.n+' ist gelöscht.</span>';
    return '';
  }
  function delHTML(c){
    if(delAsk!==c.id)return '<p class="del-row"><button type="button" class="pf-cancel" data-del="'+c.id+'">Versprechen löschen</button></p>';
    return '<form class="pform delform" data-delform="'+c.id+'" novalidate>'+
      '<p class="pf-title">Versprechen löschen</p>'+
      '<p class="small">Gib die E-Mail-Adresse ein, mit der du zugesagt hast. Wir schicken dir einen Link, mit dem du deine Angaben löschst.</p>'+
      '<label class="pf"><span>E-Mail</span><input id="pf-delmail-'+c.id+'" name="email" type="email" autocomplete="email" spellcheck="false" autocapitalize="off" required></label>'+
      '<div class="hp" aria-hidden="true"><label>Webseite <input id="pf-delweb-'+c.id+'" name="website" tabindex="-1" autocomplete="off"></label></div>'+
      '<div class="pf-acts"><button type="submit" class="pf-send">Link zum Löschen schicken</button><button type="button" class="pf-cancel" data-delcancel="1">Abbrechen</button></div>'+
      '<span class="note" id="pf-delnote-'+c.id+'" role="status" hidden></span>'+
    '</form>';
  }
  function forget(id,how){
    if(how==='demo'&&byId[id])byId[id].c=Math.max(0,byId[id].c-1);
    mine=null; ls(KEY,null); delete thanks[id]; delAsk=null; gone={}; gone[id]=how; rerender();
  }
  document.addEventListener('click',function(e){
    var d=e.target.closest&&e.target.closest('[data-del]');
    if(d){var id=d.getAttribute('data-del');
      if(!API){forget(id,'demo');return}
      delAsk=id; rerender(); var m=document.getElementById('pf-delmail-'+id); if(m)m.focus(); return}
    if(e.target.closest&&e.target.closest('[data-delcancel]')){delAsk=null;rerender();return}
    var u=e.target.closest&&e.target.closest('[data-unpend]');
    if(u){pending=null;ls(PKEY,null);rerender()}
  });
  document.addEventListener('submit',function(e){
    var f=e.target.closest&&e.target.closest('[data-delform]'); if(!f)return; e.preventDefault();
    var id=f.getAttribute('data-delform'), m=document.getElementById('pf-delmail-'+id), note=document.getElementById('pf-delnote-'+id), mail=m.value.trim();
    if(!/^\S+@\S+\.\S+$/.test(mail)){note.hidden=false;note.textContent='Bitte gib eine gültige E-Mail-Adresse ein.';m.setAttribute('aria-invalid','true');m.setAttribute('aria-describedby',note.id);m.focus();return}
    var btn=f.querySelector('.pf-send'),label=btn.textContent; btn.disabled=true; btn.textContent='Wird gesendet…';
    fetch(API+'loeschen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:mail,website:document.getElementById('pf-delweb-'+id).value})})
      .then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok)throw j;return j})},function(){throw {fehler:'Keine Verbindung. Bitte prüf dein Internet und versuch es nochmal.'}})
      .then(function(){forget(id,'mail')},function(err){btn.disabled=false;btn.textContent=label;note.hidden=false;note.textContent=(err&&err.fehler)||'Das hat nicht geklappt. Bitte versuch es nochmal.'});
  });

  /* ---------- Formular ---------- */
  var ROLLEN=['Unterstützende','Im öffentlichen Dienst beschäftigt','Studierende'], OED=ROLLEN[1];
  function formHTML(c,opts){
    opts=opts||{};
    if(!API&&!DRAFT)return '<div class="soon"><p class="pf-title">Zusagen sind bald möglich.</p><p>Wir schalten das Protestversprechen in Kürze frei. Bis dahin kannst du die Seite schon an Kolleg*innen schicken.</p></div>';
    if(pending&&pending.id===c.id)return pendingHTML(c);
    var sw=(mine&&mine!==c.id)?'<p class="switch-note">Du hast bisher für '+byId[mine].n+' zugesagt. Mit dem Absenden wechselst du nach '+c.n+'.</p>':'';
    return '<form class="pform" data-pform="'+c.id+'" novalidate>'+
      (opts.noTitle?'':'<p class="pf-title">Dein Versprechen für '+c.n+'</p>')+sw+
      '<div class="pf-row">'+
        '<label class="pf"><span>Name</span><input id="pf-name-'+c.id+'" name="name" autocomplete="name" placeholder="z. B. Alex Schmidt" required></label>'+
        '<label class="pf"><span>E-Mail</span><input id="pf-mail-'+c.id+'" name="email" type="email" autocomplete="email" spellcheck="false" autocapitalize="off" placeholder="du@beispiel.de" required></label>'+
      '</div>'+
      '<label class="pf"><span>Ich bin …</span><select id="pf-rolle-'+c.id+'" name="rolle" required><option value="">Bitte wählen</option>'+ROLLEN.map(function(o){return '<option>'+o+'</option>'}).join('')+'</select></label>'+
      '<label class="pf pf-betrieb" hidden><span>Betrieb / Arbeitgeber <em>(optional)</em></span><input id="pf-betrieb-'+c.id+'" name="betrieb" autocomplete="organization" placeholder="z. B. Uniklinik, Stadtreinigung, Kita-Eigenbetrieb"></label>'+
      '<div class="hp" aria-hidden="true"><label>Webseite <input id="pf-web-'+c.id+'" name="website" tabindex="-1" autocomplete="off"></label></div>'+
      '<label class="pf-check"><input type="checkbox" id="pf-ok-'+c.id+'" required> <span>Ich bin einverstanden, dass ihr meine Angaben speichert, um mich zu Aktionen in '+c.n+' zu informieren. Widerruf jederzeit möglich, Details in der <a href="'+B+'datenschutz.html">Datenschutzerklärung</a>.</span></label>'+
      '<div class="pf-acts"><button type="submit" class="pf-send">Versprechen abgeben</button>'+(opts.cancel?'<button type="button" class="pf-cancel" data-cancel="1">Abbrechen</button>':'')+'</div>'+
      '<span class="note" id="pf-note-'+c.id+'" role="status" hidden></span>'+
    '</form>';
  }
  document.addEventListener('change',function(e){
    if(e.target.name!=='rolle')return; var f=e.target.closest('form'), b=f&&f.querySelector('.pf-betrieb'); if(b)b.hidden=e.target.value!==OED;
  });
  document.addEventListener('submit',function(e){
    var f=e.target.closest&&e.target.closest('[data-pform]'); if(!f)return; e.preventDefault();
    var id=f.getAttribute('data-pform'), c=byId[id], g=function(k){return document.getElementById('pf-'+k+'-'+id)};
    var note=g('note'), name=g('name').value.trim(), mail=g('mail').value.trim(), tv=g('rolle').value, ok=g('ok').checked;
    var err=!name?'Bitte gib deinen Namen ein.':!/^\S+@\S+\.\S+$/.test(mail)?'Bitte gib eine gültige E-Mail-Adresse ein.':!tv?'Bitte wähl aus, was auf dich zutrifft.':!ok?'Bitte bestätige die Einwilligung.':'';
    var bad=!name?g('name'):!/^\S+@\S+\.\S+$/.test(mail)?g('mail'):!tv?g('rolle'):!ok?g('ok'):null;
    ['name','mail','rolle','ok'].forEach(function(k){g(k).removeAttribute('aria-invalid')});
    if(err){note.hidden=false;note.textContent=err;bad.setAttribute('aria-invalid','true');bad.setAttribute('aria-describedby',note.id);bad.focus();return}
    var btn=f.querySelector('.pf-send'), label=btn.textContent; btn.disabled=true; btn.textContent='Wird gesendet…'; note.hidden=true;
    sendPledge({stadt:id,name:name,email:mail,rolle:tv,betrieb:tv===OED?g('betrieb').value.trim():'',website:g('web').value,einwilligung:true}).then(function(r){
      if(r&&r.status==='demo'){
        if(mine&&byId[mine])byId[mine].c-=1;
        mine=id; c.c+=1; thanks[id]=name.split(' ')[0]; ls(KEY,id);
      } else {
        pending={id:id,t:Date.now()}; ls(PKEY,JSON.stringify(pending));
      }
      openForm=null; gone={}; rerender();
    },function(err){
      btn.disabled=false; btn.textContent=label;
      note.hidden=false; note.textContent=(err&&err.fehler)||'Das hat nicht geklappt. Bitte versuch es nochmal.';
      var fld=err&&err.feld&&g(err.feld); if(fld){fld.setAttribute('aria-invalid','true');fld.focus()}
    });
  });


  /* ---------- Teilen ---------- */
  function shareData(c,pledged){
    var url=new URL(B+'staedte/'+c.id+'.html',location.href).href;
    var text=pledged?'Ich bin beim Protest in '+c.n+' dabei. Bist du auch dabei?':'Wir stehen zusammen in '+c.n+'. Bist du dabei?';
    return {url:url,text:text+' #WirStehenZusammen',title:c.n+' steht zusammen'};
  }
  function shareHTML(c,pledged,label){
    var s=shareData(c,pledged), e=encodeURIComponent;
    return '<div class="share-box">'+(label?'<p class="share-lbl">'+label+'</p>':'')+
      (navigator.share?'<button type="button" class="share-main" data-share-native="'+c.id+'" data-pledged="'+(pledged?1:0)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/></svg>Weitersagen</button>':'')+
      '<div class="share-row">'+
        '<a class="sbtn" href="https://wa.me/?text='+e(s.url+'\n\n'+s.text)+'" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg><span>WhatsApp</span></a>'+
        '<a class="sbtn" href="https://t.me/share/url?url='+e(s.url)+'&text='+e(s.text)+'" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l18-8-7 18-3-7z"/></svg><span>Telegram</span></a>'+
        '<button type="button" class="sbtn" data-share-copy="'+c.id+'" data-pledged="'+(pledged?1:0)+'" title="Link kopieren"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg><span>Link kopieren</span></button>'+
      '</div><span class="share-url sel" hidden>'+esc(s.url)+'</span></div>';
  }
  document.addEventListener('click',function(e){
    var n=e.target.closest&&e.target.closest('[data-share-native]');
    if(n){var c=byId[n.getAttribute('data-share-native')],s=shareData(c,n.getAttribute('data-pledged')==='1');navigator.share(s).catch(function(){});return}
    var k=e.target.closest&&e.target.closest('[data-share-copy]');
    if(k){var c2=byId[k.getAttribute('data-share-copy')],s2=shareData(c2,k.getAttribute('data-pledged')==='1'),box=k.closest('.share-box'),u=box.querySelector('.share-url');
      var sp=k.querySelector('span'),ok=function(){sp.textContent='Kopiert ✓';setTimeout(function(){sp.textContent='Link kopieren'},1600)};
      var fb=function(){u.hidden=false;var r=document.createRange();r.selectNodeContents(u);var sel=getSelection();sel.removeAllRanges();sel.addRange(r)};
      try{navigator.clipboard.writeText(s2.url+'\n\n'+s2.text).then(ok,fb)}catch(x){fb()}}
  });
  function renderShareSlots(){var sl=document.querySelectorAll('[data-share-city]');for(var i=0;i<sl.length;i++){var c=byId[sl[i].getAttribute('data-share-city')];sl[i].innerHTML=shareHTML(c,mine===c.id)}}
  renderers.push(renderShareSlots);

  /* ---------- Karte ---------- */
  /* Umriss Deutschland: Natural Earth 1:10m (gemeinfrei), vereinfacht */
  var DE=[[[13.82,48.77],[13.8,48.6],[13.72,48.52],[13.46,48.57],[13.4,48.38],[12.86,48.2],[12.74,48.11],[12.99,47.85],[12.89,47.72],[13.02,47.71],[13.07,47.66],[13,47.47],[12.78,47.55],[12.81,47.61],[12.76,47.67],[12.5,47.63],[12.43,47.69],[12.24,47.68],[12.24,47.73],[12.24,47.73],[12.18,47.71],[12.21,47.64],[12.17,47.6],[11.62,47.59],[11.55,47.51],[11.41,47.51],[11.39,47.44],[11.24,47.39],[11.19,47.43],[10.98,47.39],[10.85,47.49],[10.87,47.53],[10.74,47.53],[10.61,47.56],[10.48,47.53],[10.43,47.58],[10.43,47.4],[10.31,47.3],[10.16,47.27],[10.21,47.37],[10.08,47.36],[10.05,47.41],[10.08,47.43],[9.95,47.54],[9.83,47.53],[9.77,47.59],[9.61,47.52],[9.18,47.67],[8.88,47.66],[8.8,47.72],[8.72,47.69],[8.71,47.76],[8.65,47.79],[8.62,47.76],[8.58,47.8],[8.39,47.69],[8.46,47.64],[8.61,47.66],[8.57,47.59],[8.49,47.62],[8.35,47.58],[8.23,47.62],[8.04,47.56],[7.82,47.59],[7.77,47.56],[7.61,47.56],[7.66,47.6],[7.59,47.58],[7.51,47.71],[7.62,47.97],[7.58,48.11],[7.75,48.34],[7.81,48.61],[8.09,48.81],[8.2,48.96],[7.93,49.04],[7.63,49.04],[7.41,49.17],[7.27,49.1],[7.09,49.14],[7.04,49.11],[7.01,49.18],[6.91,49.21],[6.83,49.21],[6.82,49.15],[6.71,49.16],[6.51,49.43],[6.35,49.46],[6.36,49.58],[6.49,49.7],[6.5,49.8],[6.3,49.84],[6.1,50.05],[6.15,50.21],[6.37,50.33],[6.34,50.48],[6.17,50.52],[6.25,50.61],[6.16,50.62],[6.08,50.71],[6.01,50.71],[5.97,50.79],[6.06,50.85],[6.06,50.91],[6,50.93],[6,50.97],[5.87,50.97],[5.85,51.04],[5.94,51.03],[6.15,51.15],[6.06,51.17],[6.06,51.21],[6.21,51.39],[6.19,51.51],[6.09,51.6],[6.1,51.64],[5.94,51.73],[5.93,51.82],[6.16,51.84],[6.09,51.89],[6.13,51.9],[6.35,51.82],[6.38,51.86],[6.74,51.91],[6.81,51.97],[6.68,52.06],[7.03,52.24],[7.05,52.37],[6.98,52.45],[6.74,52.45],[6.67,52.54],[6.74,52.56],[6.7,52.62],[6.74,52.64],[7.02,52.63],[7.06,52.82],[7.18,52.97],[7.19,53.24],[7.27,53.32],[7.37,53.3],[7.02,53.38],[7.05,53.51],[7.14,53.54],[7.09,53.59],[7.23,53.67],[8.03,53.71],[8.05,53.64],[8.17,53.55],[8.06,53.5],[8.08,53.47],[8.21,53.41],[8.31,53.47],[8.29,53.53],[8.23,53.53],[8.27,53.61],[8.55,53.54],[8.49,53.49],[8.51,53.36],[8.5,53.47],[8.57,53.55],[8.48,53.68],[8.59,53.87],[8.71,53.87],[8.86,53.83],[9.21,53.87],[9.28,53.86],[9.58,53.59],[9.64,53.58],[9.83,53.54],[9.55,53.63],[9.53,53.71],[9.44,53.75],[9.39,53.83],[8.92,53.94],[8.83,54.04],[9,54.03],[9.02,54.1],[8.98,54.15],[8.86,54.12],[8.81,54.18],[8.84,54.26],[8.96,54.32],[8.68,54.27],[8.6,54.34],[8.7,54.36],[8.63,54.37],[8.65,54.41],[8.89,54.42],[9.01,54.51],[8.89,54.6],[8.83,54.6],[8.85,54.62],[8.82,54.67],[8.69,54.74],[8.66,54.9],[8.9,54.9],[9.2,54.85],[9.24,54.8],[9.45,54.81],[9.58,54.87],[9.58,54.83],[9.82,54.76],[9.89,54.77],[9.95,54.78],[10.02,54.7],[9.93,54.67],[10.04,54.67],[10.03,54.56],[9.84,54.48],[10.14,54.49],[10.2,54.46],[10.14,54.32],[10.32,54.44],[10.73,54.31],[10.94,54.38],[11.14,54.39],[11.07,54.36],[11.07,54.18],[10.75,54.05],[10.9,53.96],[11.18,54.02],[11.26,53.94],[11.33,53.96],[11.46,53.91],[11.52,54.04],[11.69,54.15],[12.09,54.19],[12.12,54.1],[12.09,54.15],[12.14,54.18],[12.11,54.18],[12.34,54.3],[12.53,54.49],[12.92,54.43],[12.44,54.39],[12.36,54.31],[12.41,54.25],[12.54,54.37],[12.71,54.41],[12.68,54.37],[12.85,54.36],[13.01,54.44],[13.1,54.37],[13.11,54.28],[13.29,54.23],[13.32,54.17],[13.4,54.17],[13.47,54.1],[13.48,54.09],[13.48,54.12],[13.71,54.17],[13.81,54.1],[13.75,54.04],[13.91,53.93],[13.82,53.85],[14.04,53.75],[14.27,53.75],[14.21,53.71],[14.27,53.7],[14.3,53.51],[14.44,53.25],[14.34,53.05],[14.14,52.96],[14.16,52.9],[14.12,52.85],[14.64,52.58],[14.55,52.38],[14.59,52.29],[14.71,52.24],[14.69,52.12],[14.76,52.08],[14.59,51.8],[14.73,51.66],[14.71,51.53],[14.96,51.43],[14.96,51.33],[15.02,51.27],[14.98,51.12],[14.78,50.81],[14.61,50.85],[14.63,50.92],[14.55,50.91],[14.57,50.98],[14.48,51.04],[14.29,51.04],[14.24,50.98],[14.38,50.92],[14.35,50.88],[13.89,50.78],[13.83,50.72],[13.56,50.71],[13.45,50.6],[13.37,50.63],[13.29,50.57],[13.23,50.58],[13.16,50.5],[13.01,50.49],[12.95,50.4],[12.82,50.44],[12.51,50.39],[12.34,50.26],[12.3,50.16],[12.17,50.3],[12.08,50.32],[12.11,50.28],[12.08,50.24],[12.18,50.17],[12.25,50.04],[12.45,49.98],[12.52,49.91],[12.45,49.78],[12.38,49.74],[12.5,49.67],[12.65,49.43],[12.78,49.33],[13,49.3],[13.18,49.12],[13.3,49.09],[13.33,49.07],[13.46,48.95],[13.59,48.95],[13.61,48.95],[13.82,48.77]],[[14.21,53.94],[14.2,53.88],[13.84,53.85],[13.93,53.9],[13.91,54],[13.97,53.99],[13.96,53.94],[14.05,53.94],[14.05,54],[13.94,54.07],[13.89,54.01],[13.85,54],[13.86,54.05],[13.78,54.02],[13.82,54.1],[13.75,54.15],[13.82,54.17],[14.21,53.94]],[[11.26,54.48],[11.31,54.41],[11.01,54.46],[11.12,54.54],[11.26,54.48]],[[13.7,54.39],[13.76,54.35],[13.72,54.28],[13.65,54.3],[13.71,54.33],[13.62,54.32],[13.69,54.35],[13.5,54.35],[13.36,54.27],[13.42,54.27],[13.41,54.23],[13.31,54.25],[13.34,54.28],[13.15,54.29],[13.18,54.31],[13.12,54.34],[13.27,54.39],[13.16,54.43],[13.27,54.48],[13.14,54.54],[13.3,54.52],[13.37,54.59],[13.35,54.52],[13.38,54.57],[13.43,54.49],[13.51,54.49],[13.52,54.57],[13.44,54.56],[13.37,54.61],[13.25,54.57],[13.29,54.64],[13.23,54.65],[13.39,54.69],[13.44,54.68],[13.38,54.64],[13.43,54.59],[13.67,54.57],[13.57,54.47],[13.61,54.41],[13.7,54.39]],[[8.5,54.76],[8.6,54.73],[8.57,54.69],[8.39,54.72],[8.5,54.76]],[[8.36,54.95],[8.39,54.89],[8.65,54.89],[8.34,54.88],[8.29,54.74],[8.3,54.91],[8.38,55.03],[8.46,55.05],[8.39,55.04],[8.43,55.03],[8.36,54.95]]];
  var K=Math.cos(51*Math.PI/180), BOX=[24,20,472,640], NS='http://www.w3.org/2000/svg';
  function proj(lon,lat){var b=BOX,x0=5.6,x1=15.2,y1=55.1,sw=(x1-x0)*K,sh=y1-47.2,s=Math.min(b[2]/sw,b[3]/sh),ox=b[0]+(b[2]-sw*s)/2,oy=b[1]+(b[3]-sh*s)/2;return [ox+(lon-x0)*K*s,oy+(y1-lat)*s]}
  function el(tag,a,p){var e=document.createElementNS(NS,tag);for(var k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e}
  function drawMap(svg,opts){
    opts=opts||{};
    el('path',{class:'land',d:DE.map(function(r){return r.map(function(p,i){var q=proj(p[0],p[1]);return (i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)}).join('')+'Z'}).join('')},svg);
    var marks={};
    C.slice().sort(function(a,b){return a.c-b.c}).forEach(function(c){
      var q=proj(c.lon,c.lat), focus=opts.focus===c.id, s=focus?16:10;
      var g=el('g',opts.labelsOnlyFocus?{class:'city'+(focus?' on':'')}:{class:'city',tabindex:0,role:'link','aria-label':c.n},svg);
      el('rect',{class:'ring',x:q[0]-s/2-5,y:q[1]-s/2-5,width:s+10,height:s+10},g);
      el('rect',{x:q[0]-s/2,y:q[1]-s/2,width:s,height:s},g);
      if(!opts.labelsOnlyFocus||focus){
        var tx=c.side==='l'?q[0]-s/2-7:c.side==='b'?q[0]:q[0]+s/2+7, ty=c.side==='b'?q[1]+s/2+17:q[1]+5;
        var t=el('text',{x:tx,y:ty,'text-anchor':c.side==='l'?'end':c.side==='b'?'middle':'start'},g);t.textContent=c.n;
        if(focus)t.setAttribute('style','font-size:20px');
      }
      var go=function(){if(opts.onPick)opts.onPick(c.id);else location.href=cityUrl(c.id)};
      g.addEventListener('click',go);
      g.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}});
      marks[c.id]=g;
    });
    function sync(){Object.keys(marks).forEach(function(id){marks[id].classList.toggle('mine',id===mine)})}
    renderers.push(sync); sync();
    return marks;
  }
  var maps=document.querySelectorAll('svg.demap[data-map]');
  for(var mi=0;mi<maps.length;mi++){
    var m=maps[mi], mode=m.getAttribute('data-map');
    if(mode==='all')drawMap(m,{});
    if(mode==='focus')drawMap(m,{focus:m.getAttribute('data-focus'),labelsOnlyFocus:true});
  }

  /* ---------- Startseite: Karte + Rangliste ---------- */
  var list=document.getElementById('cities'), openForm=null;
  if(list){
    var more=document.getElementById('more'), search=document.getElementById('city-search'), sel=null, showAll=false, TOP=6;
    var marks=drawMap(document.getElementById('map'),{onPick:function(id){select(id,true)}});
    var itemHTML=function(c,i){
      var isMine=c.id===mine;
      var h='<span class="rk">'+(i+1)+'</span><span class="nm">'+c.n+'</span>'+
        '<button type="button" class="go" data-go="'+c.id+'"'+(openForm===c.id?' aria-expanded="true"':'')+'>'+(isMine?'Du bist dabei ✓':'Ich bin dabei')+'</button>'+
        '<span class="sub">'+[c.tp?esc(c.tp):'',c.c?'<b>'+fmt(c.c)+'</b> dabei':''].filter(Boolean).join(' · ')+'</span>';
      if(c.id===sel){
        h+='<div class="detail">';
        if(openForm===c.id&&!isMine){h+=formHTML(c,{cancel:true})}
        else if(pending&&pending.id===c.id&&!isMine){h+=pendingHTML(c)}
        else{
          if(isMine&&thanks[c.id])h+='<span class="note">Danke, '+esc(thanks[c.id])+'. Du bist für '+c.n+' eingetragen. Wir schreiben dir, wenn es losgeht.</span>';
          if(isMine)h+=shareHTML(c,true,'Schick es an deine Kolleg*innen:')+delHTML(c);
          else h+=goneHTML(c);
          if(c.aktion)h+='<span class="meta">Nächste Aktion: '+esc(c.aktion)+'</span>';
          else if(DRAFT)h+='<span class="meta">Nächste Aktion: [Datum, Zeit] <span class="ph dark">Platzhalter</span></span>';
          h+=
             '<a class="to-city" href="'+cityUrl(c.id)+'">Stadtseite '+c.n+'</a>';
        }
        h+='</div>';
      }
      return h;
    };
    var ranked=function(){return C.slice().sort(function(a,b){return b.c-a.c||a.n.localeCompare(b.n,'de')})};
    var render=function(){
      var q=search.value.trim().toLowerCase(), R=ranked();
      var rows=R.map(function(c,i){return {c:c,i:i}}).filter(function(r){return !q||(r.c.n+' '+r.c.tp).toLowerCase().indexOf(q)>-1});
      var vis=(q||showAll)?rows:rows.filter(function(r,k){return k<TOP||r.c.id===sel||r.c.id===mine});
      list.innerHTML='';
      vis.forEach(function(r){
        var li=document.createElement('li');
        li.className='ci'+(r.c.id===sel?' on':'')+(r.c.id===mine?' mine':'');
        li.id='ci-'+r.c.id; li.innerHTML=itemHTML(r.c,r.i);
        li.addEventListener('click',function(e){if(e.target.closest('button,a,input,select,label,form'))return;select(r.c.id,false)});
        list.appendChild(li);
      });
      if(!vis.length)list.innerHTML='<li class="missing">Keine Stadt gefunden. <a href="'+B+'mitmachen.html#gruenden">Gründe eine Gruppe</a> und bring deine Stadt auf die Karte.</li>';
      more.hidden=!!q||rows.length<=TOP;
      more.textContent=showAll?'Nur Top '+TOP+' anzeigen':'Alle '+C.length+' Städte anzeigen';
      Object.keys(marks).forEach(function(id){marks[id].classList.toggle('on',id===sel)});
    };
    var select=function(id,fromMap){
      sel=(sel===id&&!fromMap)?null:id; render();
      if(fromMap){var li=document.getElementById('ci-'+id);if(li)li.scrollIntoView({block:'nearest',behavior:'smooth'})}
    };
    list.addEventListener('click',function(e){
      if(e.target.closest('[data-cancel]')){openForm=null;render();return}
      var b=e.target.closest('[data-go]'); if(!b)return;
      var id=b.getAttribute('data-go'); sel=id; openForm=(mine===id)?null:(openForm===id?null:id); render();
      var nm=document.getElementById('pf-name-'+id); if(nm)nm.focus();
    });
    more.addEventListener('click',function(){showAll=!showAll;render()});
    search.addEventListener('input',render);
    renderers.push(render);
    sel=mine||'dresden'; render();
  }

  /* ---------- Stadtseite ---------- */
  var cp=document.getElementById('city-pledge');
  if(cp){
    var cid=cp.getAttribute('data-city'), cc=byId[cid];
    if(API&&/[?&]bestaetigt=1/.test(location.search)){
      mine=cid; ls(KEY,cid); pending=null; ls(PKEY,null); thanks[cid]='';
      try{history.replaceState(null,'',location.pathname+location.hash)}catch(e){}
    }
    var renderCity=function(){
      if(mine===cid){
        cp.innerHTML='<div class="done"><span class="badge">Du bist dabei ✓</span>'+
          (thanks[cid]===''?'<p>Bestätigt. Dein Versprechen für '+cc.n+' zählt jetzt. Wir schreiben dir, wenn es losgeht.</p>':thanks[cid]?'<p>Danke, '+esc(thanks[cid])+'. Du bist für '+cc.n+' eingetragen. Wir schreiben dir, wenn es losgeht.</p>':'<p>Du hast für '+cc.n+' zugesagt. Wir melden uns per E-Mail, sobald es losgeht.</p>')+
          shareHTML(cc,true,'Schick es an deine Kolleg*innen:')+delHTML(cc)+'</div>';
      } else cp.innerHTML=goneHTML(cc)+formHTML(cc,{noTitle:true});
    };
    renderers.push(renderCity); renderCity();
  }

  /* ---------- Menü ---------- */
  var mb=document.querySelector('.menu-btn'), nl=document.getElementById('navlinks');
  if(mb&&nl){
    mb.addEventListener('click',function(){var o=nl.classList.toggle('open');mb.setAttribute('aria-expanded',o?'true':'false')});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&nl.classList.contains('open')){nl.classList.remove('open');mb.setAttribute('aria-expanded','false');mb.focus()}});
  }

  /* ---------- Kopieren ---------- */
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-copy]'); if(!b)return;
    var src=document.getElementById(b.getAttribute('data-copy')); if(!src)return;
    var txt=src.textContent.trim();
    var done=function(){var o=b.textContent;b.textContent='Kopiert';setTimeout(function(){b.textContent=o},1500)};
    var fb=function(){var r=document.createRange();r.selectNodeContents(src);var s=getSelection();s.removeAllRanges();s.addRange(r)};
    try{navigator.clipboard.writeText(txt).then(done,fb)}catch(x){fb()}
  });

  /* Teaser läuft als Vimeo-Einbettung (siehe build.py), kein Script nötig. */

  renderShareSlots();
  updateCounts();
  loadCounts();
})();

/* ---------- Videos: Vimeo erst nach Einwilligung ---------- */
(function(){
  var KEY='wsz-consent-vimeo', bgSlot=document.querySelector('[data-vimeo-bg]'), players=document.querySelectorAll('[data-vimeo]'), banner=document.getElementById('consent');
  var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function get(){try{return localStorage.getItem(KEY)}catch(e){return null}}
  function set(v){try{localStorage.setItem(KEY,v)}catch(e){}}
  function frame(id,bg,auto){
    var f=document.createElement('iframe');
    f.src='https://player.vimeo.com/video/'+id+'?dnt=1'+(bg?'&background=1&muted=1&loop=1&autoplay=1&autopause=0':'&title=0&byline=0&portrait=0&color=dd237d&loop=1'+(auto?'&autoplay=1':''));
    f.title=bg?'Teaser im Hintergrund (stumm)':'Teaser-Video';
    f.setAttribute('allow','autoplay; fullscreen; picture-in-picture');
    f.setAttribute('allowfullscreen','');
    f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
    if(bg){f.className='bgframe';f.setAttribute('aria-hidden','true');f.tabIndex=-1}
    return f;
  }

  function addStop(){
    var ph=bgSlot&&bgSlot.parentNode; if(!ph||ph.querySelector('.vid-stop'))return;
    var b=document.createElement('button'); b.type='button'; b.className='vid-stop'; b.textContent='Video anhalten';
    b.addEventListener('click',function(){bgSlot.innerHTML='';b.remove()});
    ph.appendChild(b);
  }
  function loadBg(){if(bgSlot&&!reduce&&!bgSlot.firstChild){bgSlot.appendChild(frame(bgSlot.getAttribute('data-vimeo-bg'),true));addStop()}}
  // Am Videoende nicht Vimeos Endansicht mit weiteren Videos des Kanals zeigen, sondern wieder unser Vorschaubild.
  // Dafür die offizielle Vimeo-Player-Bibliothek (liegt lokal in js/, wird erst beim ersten Video geladen).
  // Sicherheitsnetz: der Player läuft mit loop=1, ohne Skript startet das Video also neu statt fremde Videos zu zeigen.
  var VLIB=(document.documentElement.getAttribute('data-base')||'')+'js/vimeo-player.min.js', libP=null;
  function lib(){
    if(window.Vimeo&&window.Vimeo.Player)return Promise.resolve();
    if(!libP)libP=new Promise(function(ok,no){var s=document.createElement('script');s.src=VLIB;s.onload=ok;s.onerror=no;document.head.appendChild(s)});
    return libP;
  }
  function resetPlayer(p){
    p.innerHTML=p._orig;
    var b=p.querySelector('.vplay');
    if(b){var t=b.querySelector('b');if(t)t.textContent='Nochmal ansehen';b.addEventListener('click',function(){loadPlayer(p,true)});b.focus({preventScroll:true})}
  }
  function watch(p,f){
    lib().then(function(){
      var pl=new window.Vimeo.Player(f), done=false;
      var end=function(){if(done)return;done=true;pl.pause().catch(function(){});resetPlayer(p)};
      pl.on('timeupdate',function(d){if(d&&d.duration&&d.duration-d.seconds<0.5)end()});
      pl.on('ended',end);
    }).catch(function(){});
  }
  function loadPlayer(p,auto){
    if(p.querySelector('iframe'))return;
    if(p._orig==null)p._orig=p.innerHTML;
    p.innerHTML='';
    var f=frame(p.getAttribute('data-vimeo'),false,auto);
    p.appendChild(f); watch(p,f);
  }
  for(var i=0;i<players.length;i++)(function(p){var b=p.querySelector('.vplay');if(b)b.addEventListener('click',function(){loadPlayer(p,true)})})(players[i]);
  function apply(){if(get()==='yes'){loadBg();for(var i=0;i<players.length;i++)loadPlayer(players[i],false)}}
  function show(){if(banner){banner.hidden=false;var y=banner.querySelector('.yes');if(y)y.focus({preventScroll:true})}}
  document.addEventListener('click',function(e){
    var c=e.target.closest&&e.target.closest('[data-consent]');
    if(c){var v=c.getAttribute('data-consent'),was=get();set(v);banner.hidden=true;if(v==='no'&&was==='yes')location.reload();else apply();return}
    if(e.target.closest&&e.target.closest('[data-consent-open]'))show();
  });
  if(get()===null)show();
  apply();
})();
