'use strict'
const $=q=>document.querySelector(q),root=$('#root'),modal=$('dialog')
const demo=false
const paths={home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',users:'M15 21v-2a6 6 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4q6 3 0 7 M18 14q4 1 4 7',settings:'M3 6h5m4 0h9M3 18h10m4 0h4M8 3v6h4V3z M13 15v6h4v-6z',power:'M12 2v10M6 5a9 9 0 1 0 12 0',refresh:'M20 5v6h-6 M20 11a8 8 0 1 0-1 6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',pulse:'M2 12h5l3-9 4 18 3-9h5',rise:'M2 18l7-7 4 4 8-10m-7 0h7v7'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
const brand='<div class="brand"><i></i>PafStat <span class="tag">ADMIN</span></div>'
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const btn=(a,t,c='')=>'<button type="button" class="'+c+'" data-do="'+a+'">'+t+'</button>'
const date=(v,full=false)=>new Date(typeof v==='number'?v:v+'T12:00Z').toLocaleString('fr-FR',{day:'2-digit',month:'short',...(full?{hour:'2-digit',minute:'2-digit'}:{}),timeZone:'Europe/Paris'})
const shift=(d,n)=>new Date(Date.parse(d+'T12:00Z')+86400000*n).toISOString().slice(0,10)
const duration=s=>s>=3600?Math.floor(s/3600)+' h '+Math.floor(s%3600/60)+' min':s>=60?Math.floor(s/60)+' min '+s%60+' s':s+' s'
const sum=(list,fn)=>list.reduce((v,r)=>v+fn(r),0)
let state,token,client,tab=0,period=7,plot=0,query='',filter='',sort='recent',selected,timeout,lock,seq=0,busy=false
const api='/.netlify/functions/admin'
function flash(t){const el=$('#toast');el.hidden=false;el.textContent=t;clearTimeout(timeout);timeout=setTimeout(()=>el.hidden=true,3700)}
async function call(body){
 if(demo)return simulate(body)
 const r=await fetch(api,body?{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}:{cache:'no-store'})
 const out=await r.json()
 if(!r.ok){if(r.status===403&&token)logout();throw Error(out.error||'Accès refusé')}
 return out
}
function login(content){
 root.innerHTML='<div class="login stack">'+brand+content+'<p class="error" role="alert"></p><a href="/">← Espace joueur</a></div>'
}
async function start(){
 if(demo){state=await call({op:'list'});return paint()}
 login('<p>Vérification de la configuration…</p>')
 try{
  const c=await call()
  client=supabase.createClient(c.url,c.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  login('<h1>Administration</h1><p>Connexion réservée au propriétaire.</p><form class="stack" id="auth"><label>Adresse e-mail<input type="email" autocomplete="username" required id="mail"></label><label>Mot de passe<input type="password" required autocomplete="current-password" id="pass"></label><button class="cta">Continuer</button></form>')
  $('#auth').onsubmit=async e=>{
   e.preventDefault();e.submitter.disabled=true
   try{
    const {error}=await client.auth.signInWithPassword({email:$('#mail').value.trim(),password:$('#pass').value})
    if(error)throw Error('Connexion impossible. Vérifie tes identifiants.')
    $('#pass').value=''
    const mfa=client.auth.mfa
    const {data:list,error:err}=await mfa.listFactors()
    if(err)throw Error('Vérification indisponible.')
    let factor=list.totp[0],enroll=''
    if(!factor){
     for(const f of list.all.filter(x=>x.factor_type==='totp'&&x.status==='unverified'))await mfa.unenroll({factorId:f.id})
     const {data,error}=await mfa.enroll({factorType:'totp',issuer:'PafStat',friendlyName:'Administration'})
     if(error)throw Error('Activation impossible. Vérifie la configuration TOTP.')
     factor=data
     enroll='<p>Scanne ce code avec ton application d’authentification ou saisis la clé manuellement. Garde cette clé privée.</p><img alt="Activation TOTP" src="'+esc(data.totp.qr_code)+'"><code>'+esc(data.totp.secret)+'</code>'
    }
    login('<h2>Double authentification</h2>'+enroll+'<form class="stack" id="otp"><label>Code à 6 chiffres<input id="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"></label><button class="cta">Ouvrir mon tableau de bord</button></form>')
    $('#otp').onsubmit=async ev=>{
     ev.preventDefault();ev.submitter.disabled=true
     try{
      const {data,error}=await mfa.challengeAndVerify({factorId:factor.id,code:$('#pin').value})
      if(error)throw Error('Code invalide ou expiré.')
      token=data.access_token
      clearTimeout(lock);lock=setTimeout(logout,29*60000)
      await update({op:'list'})
     }catch(e){if($('.error'))$('.error').textContent=e.message;else flash(e.message);ev.submitter.disabled=false}
    }
   }catch(e){$('.error').textContent=e.message;e.submitter.disabled=false}
  }
 }catch(e){login('<h2>Accès verrouillé</h2><p>'+esc(e.message)+'</p>')}
}
setInterval(()=>{
 if(!demo&&state&&tab===0&&token&&!modal.open&&!document.hidden&&!busy)update({op:'list'}).catch(e=>flash(e.message))
},60000)
function logout(){
 if(demo)return location.reload()
 seq++;clearTimeout(lock);modal.close();modal.innerHTML='';token=state=selected=null;root.innerHTML=''
 client?.auth.signOut({scope:'local'}).catch(()=>{});login('<h2>Session verrouillée</h2><a href="/admin/">Se reconnecter</a>')
}
window.addEventListener('pagehide',()=>{if(!demo&&client)logout()})
async function update(a){
 if(busy)return
 busy=true
 const n=++seq
 try{
  const result=await call(a)
  if(seq!==n)return
  if(result.copied){modal.close();return flash(result.copied+' profils vérifiés. Active maintenant le stockage Supabase.')}
  state=result;modal.close();modal.innerHTML='';paint()
  if(a.op!=='list')flash('Modification enregistrée')
 }finally{busy=false}
}
const active=u=>u.tracked&&u.last&&!u.paused&&!u.blocked&&state.now-u.last<90000
const range=()=>shift(state.date,1-period)
const list=u=>u.activity.filter(([d])=>d>=range())
const secs=u=>sum(list(u),r=>r[1]),visits=u=>sum(list(u),r=>r[2])
const tabs=['Vue d’ensemble','Joueurs','Réglages']
const pills=(key,opts,current)=>'<div class="pill">'+opts.map(([i,v])=>btn(key+':'+i,v,i===current?'on':'')).join('')+'</div>'
function paint(){
 const rows=state.rows
 root.innerHTML=(demo?'<div class="demo">Démo interactive · Données fictives · Réinitialisation à la fermeture</div>':'')+
 '<header>'+brand+'<nav>'+tabs.map((t,i)=>btn('tab:'+i,icon(['home','users','settings'][i])+t,tab===i?'on':'')).join('')+'</nav><div class="row"><button title="Actualiser" aria-label="Actualiser" data-do="refresh">'+icon('refresh')+'</button><button title="'+(demo?'Réinitialiser':'Déconnexion')+'" aria-label="Déconnexion" data-do="exit">'+icon('power')+'</button></div></header>'+
 '<div class="wrap stack"><div class="spread"><div><h1>'+tabs[tab]+'</h1><small>Relevé du '+date(state.now,true)+' · Paris</small></div>'+(tab!==2?pills('period',[[7,'7 jours'],[30,'30 jours'],[90,'90 jours']],period):'')+'</div>'+
 (state.storage==='migration'?'<section>Migration en cours · Écritures suspendues '+btn('move','Copier les profils vers Supabase')+'</section>':'')+
 (tab===0?overview(rows):tab===1?directory():settings())+'</div>'
 if(tab===1){$('#find').oninput=e=>{query=e.target.value;showRows()};$('#filter').value=filter;$('#filter').onchange=e=>{filter=e.target.value;showRows()};$('#sort').value=sort;$('#sort').onchange=e=>{sort=e.target.value;showRows()};showRows()}
}
function engagement(){
 const e=state.engagement?.[period]
 if(!e)return '<section class="stack mini"><h2>Vie sociale</h2><p>Totaux disponibles à partir de 10 participants actifs sur la période.</p></section>'
 return '<section class="stack"><h2>Vie sociale</h2><div class="spread">'+[['Messages',e.talk],['Défis',e.challenge15],['Amitiés acceptées',e.accept],['Invitations de ligue',e.invitation],['Ligues rejointes',(e.join||0)+(e.accept15||0)],['Ligues créées',e.create]].map(([label,n])=>'<div><small>'+label+'</small><h2>'+Number(n||0)+'</h2></div>').join('')+'</div><small>Actions des participants volontaires. Les échanges privés ne sont pas affichés.</small></section>'
}
function overview(rows){
 const tracked=rows.filter(u=>u.tracked),online=rows.filter(active).length,total=sum(tracked,visits),newCount=rows.filter(u=>u.since>=range()).length
 const stats=[['users','Inscrits',rows.length,'+'+newCount+' sur la période'],['pulse','En ligne',online,'Activité depuis moins de 90 s'],['rise','Actifs',tracked.filter(u=>visits(u)>0).length,tracked.length+' profils participants'],['clock','Session moyenne',total?duration(Math.round(sum(tracked,secs)/total)):'—',total+' sessions mesurées']]
 const ret=[1,7,30].map(n=>{
  const eligible=tracked.filter(u=>u.optIn===u.since&&u.since>=range()&&shift(u.since,n)<state.date)
  const back=eligible.filter(u=>u.activity.some(([d])=>d===shift(u.since,n))).length
  return '<div><div class="spread"><span>Jour '+n+'</span><b>'+(eligible.length?Math.round(100*back/eligible.length)+' %':'—')+'</b></div><div class="bar"><i style="width:'+100*back/(eligible.length||1)+'%"></i></div><small>'+back+' retour(s) sur '+eligible.length+' inscrits éligibles</small></div>'
 }).join('')
 const slots=[0,0,0,0,0,0]
 for(const [d,counts] of Object.entries(state.hours))if(d>=range())counts.forEach((v,i)=>slots[i]+=v)
 return '<div class="stats">'+stats.map(([k,t,n,d])=>'<section><div class="spread">'+t+icon(k)+'</div><strong class="number">'+n+'</strong><small>'+d+'</small></section>').join('')+'</div>'+
 '<div class="split"><section class="stack panel"><div class="spread"><h2>Fréquentation</h2>'+pills('plot',[[0,'Actifs'],[1,'Inscriptions'],[2,'Sessions']],plot)+'</div>'+chart(rows)+'<small>Les mesures d’usage couvrent uniquement les profils volontaires. Les inscriptions incluent tous les profils synchronisés encore présents.</small></section><section class="stack panel"><h2>Retour après inscription</h2>'+ret+'<small>Retour le jour exact, parmi les inscrits de la période ayant accepté le suivi dès le départ. Jours terminés uniquement.</small></section></div>'+
 '<div class="split"><section class="panel stack"><div class="spread"><h2>Dernières activités</h2>'+btn('tab:1','Tous les joueurs →','plain')+'</div>'+table(tracked.filter(u=>u.last).sort((a,b)=>b.last-a.last).slice(0,5),true)+'</section><section class="stack panel"><h2>Débuts de session</h2>'+slots.map((v,i)=>'<div><div class="spread"><small>'+i*4+' h – '+(i+1)*4+' h</small><b>'+v+'</b></div><div class="bar"><i style="width:'+100*v/Math.max(1,...slots)+'%"></i></div></div>').join('')+'</section></div>'+engagement()+'<small>'+state.leagues+' ligues · '+rows.filter(u=>u.blocked).length+' profils suspendus · Les durées sont estimées.</small>'
}
function chart(rows){
 const series=Array.from({length:period},(_,i)=>{const d=shift(range(),i);return [d,sum(rows,u=>plot===1?Number(u.since===d):plot===0?Number(u.activity.some(r=>r[0]===d)):u.activity.find(r=>r[0]===d)?.[2]||0)]})
 const max=Math.max(4,Math.ceil(Math.max(...series.map(r=>r[1]))/4)*4)
 const x=i=>36+i*585/(series.length-1),y=v=>209-188*v/max,points=series.map(([,v],i)=>x(i)+','+y(v)).join(' ')
 return '<svg class="chart" role="img" aria-label="Évolution sur '+period+' jours" viewBox="0 0 660 245"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#517aff" stop-opacity=".48"/><stop offset="1" stop-color="#517aff" stop-opacity=".02"/></linearGradient></defs>'+[0,1,2,3,4].map(i=>'<path stroke="#31384b" stroke-dasharray="4 5" d="M36 '+y(i*max/4)+'h585"/><text y="'+(y(i*max/4)+5)+'">'+i*max/4+'</text>').join('')+'<polygon fill="url(#wash)" points="36,209 '+points+' 621,209"/><polyline fill="none" stroke="#799aff" stroke-width="3" stroke-linejoin="round" points="'+points+'"/>'+series.map(([d,v],i)=>'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(period===7?5:2)+'" fill="#aec6ff"><title>'+date(d)+' · '+v+'</title></circle>'+([0,Math.floor(period/3),Math.floor(2*period/3),period-1].includes(i)?'<text text-anchor="middle" x="'+x(i)+'" y="239">'+date(d)+'</text>':'')).join('')+'</svg>'
}
function directory(){
 return '<section class="stack"><div class="row filters"><input type="search" aria-label="Pseudo" id="find" placeholder="Rechercher un pseudo…" value="'+esc(query)+'"><select id="filter" aria-label="Filtre"><option value="">Tous les profils</option><option value="online">En ligne</option><option value="blocked">Suspendus</option><option value="new">Nouveaux</option></select><select id="sort" aria-label="Tri"><option value="recent">Dernière activité</option><option value="since">Inscription récente</option><option value="seconds">Temps cumulé</option><option value="name">Pseudo</option></select></div><div id="rows"></div></section>'
}
function showRows(){
 const rows=state.rows.filter(u=>u.name.toLowerCase().includes(query.trim().toLowerCase())&&(!filter||({online:active(u),blocked:u.blocked,new:u.since>=range()})[filter]))
 rows.sort((a,b)=>({recent:(b.last||0)-(a.last||0),name:a.name.localeCompare(b.name,'fr'),seconds:secs(b)-secs(a),since:b.since.localeCompare(a.since)})[sort])
 $('#rows').innerHTML='<small>'+rows.length+' résultat(s) · Sélectionne un profil pour le gérer</small>'+table(rows)
}
function status(u){return u.blocked?'<span class="label off">Suspendu</span>':active(u)?'<span class="label dot good">En ligne</span>':u.last?date(u.last,true):'Non mesurée'}
function table(rows,short=false){
 if(!rows.length)return '<p class="empty">Aucun profil à afficher.</p>'
 return '<div class="scroll"><table><thead><tr><th>Joueur</th><th>Dernière activité</th><th>Temps</th>'+(short?'':'<th>Sessions</th><th>Inscription</th><th>Amis</th><th>Ligues</th>')+'</tr></thead><tbody>'+rows.map(u=>'<tr data-id="'+u.id+'"><td><button class="person" data-do="user:'+u.id+'"><i style="--tone:hsl('+u.name.charCodeAt(0)*41%360+' 44% 39%)">'+esc(u.name.slice(0,2).toUpperCase())+'</i>'+esc(u.name)+'</button></td><td>'+status(u)+'</td><td>'+(u.tracked?duration(secs(u)):'—')+'</td>'+(short?'':'<td>'+(u.tracked?visits(u):'—')+'</td><td>'+u.since+'</td><td>'+u.friends+'</td><td>'+u.groups+'</td>')+'</tr>').join('')+'</tbody></table></div>'
}
function pop(title,body){
 modal.innerHTML='<div class="stack"><div class="spread"><h2>'+esc(title)+'</h2>'+btn('close','Fermer','plain')+'</div>'+body+'<p class="error" role="alert"></p></div>'
 if(!modal.open)modal.showModal()
}
function detail(u){
 selected=u
 const fields=[['Inscription',u.since],['Dernière activité',status(u)],['Durée sur '+period+' jours',u.tracked?duration(secs(u)):'—'],['Sessions',u.tracked?visits(u):'—'],['Durée moyenne',visits(u)?duration(Math.round(secs(u)/visits(u))):'—'],['Amis',u.friends],['Ligues',u.groups]]
 pop(u.name,fields.map(([k,v])=>'<div class="spread"><small>'+k+'</small><b>'+v+'</b></div>').join('')+'<p>La suspension bloque l’accès au profil en ligne. Le journal local reste disponible.</p>'+(u.blocked?btn('restore','Réactiver le profil','cta')+btn('erase','Supprimer le profil…','danger'):btn('suspend','Suspendre le profil…','danger')))
}
function settings(){
 const o=state.options
 return '<div class="split"><section class="stack panel"><h2>Accès à PafStat</h2><label class="pair"><input type="checkbox" id="signup" '+(o.signup?'checked':'')+'>Autoriser les inscriptions</label><label class="pair"><input type="checkbox" id="leagues" '+(o.leagues?'checked':'')+'>Autoriser la création de ligues</label><label>Annonce aux joueurs<textarea id="notice" maxlength="130" placeholder="Aucune annonce">'+esc(o.notice)+'</textarea><small>Visible par les profils synchronisés, dans leurs notifications. Vide le champ pour retirer l’annonce.</small></label>'+btn('save','Enregistrer les réglages','cta')+'</section><section class="stack panel"><h2>Journal des actions</h2>'+state.audit.slice(0,15).map(a=>'<div><b>'+({suspend:'Suspension',restore:'Réactivation',erase:'Suppression',settings:'Réglages mis à jour'})[a.op]+'</b> '+esc(state.rows.find(u=>u.id===a.id)?.name||'')+'<small>'+date(a.at,true)+'</small></div>').join('')+(!state.audit.length?'<p>Aucune modification récente.</p>':'')+'<small>Stockage · '+esc(state.storage)+'</small></section></div>'
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-do]'),row=e.target.closest('tr[data-id]')
 if(!button&&!row||busy)return
 const [op,key]=(button?.dataset.do||'user:'+row.dataset.id).split(':')
 try{
  if(op==='exit')return logout()
  if(op==='refresh')return await update({op:'list'})
  if(op==='close')return modal.close()
  if(op==='user')return detail(state.rows.find(u=>u.id===key))
  if(op==='save')return await update({op:'settings',notice:$('#notice').value,signup:$('#signup').checked,leagues:$('#leagues').checked})
  if(op==='move')return pop('Migration','<p>Copier et vérifier les '+state.rows.length+' profils dans la table vide de Supabase ? La copie Netlify sera conservée.</p>'+btn('copy','Copier et vérifier','cta'))
  if(op==='copy')return await update({op:'migrate',expected:state.rows.length})
  if(op==='erase')return pop('Suppression définitive','<p>Les données en ligne, les amitiés et les conversations de ce profil seront effacées. Recopie le pseudo pour confirmer.</p><label>'+esc(selected.name)+'<input autocomplete="off" id="confirm"></label>'+btn('confirm:erase','Supprimer définitivement','danger'))
  if(op==='suspend')return pop('Suspendre '+selected.name+' ?','<p>Tu pourras réactiver ce profil à tout moment.</p>'+btn('confirm:suspend','Confirmer la suspension','danger'))
  if(op==='restore'||op==='confirm'){
   if(key==='erase'&&$('#confirm').value!==selected.name)throw Error('Le pseudo ne correspond pas.')
   return await update({op:key||op,id:selected.id,name:selected.name,confirm:$('#confirm')?.value})
  }
  if(op==='tab'){tab=+key;window.scrollTo(0,0)}
  if(op==='period')period=+key
  if(op==='plot')plot=+key
  paint()
 }catch(err){if(modal.open)modal.querySelector('.error').textContent=err.message;else flash(err.message)}
})
start()
