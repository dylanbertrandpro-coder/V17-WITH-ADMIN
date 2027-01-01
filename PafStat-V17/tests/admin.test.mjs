import test from 'node:test'
import assert from 'node:assert/strict'
import {endpoint} from '../netlify/functions/admin.mjs'
import {act} from '../netlify/functions/social.mjs'
import {activity,manage,dashboard,purge} from '../lib/metrics.mjs'
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_public',PAF_ADMIN_UID:'a'.repeat(36)}
const owner=env.PAF_ADMIN_UID,now=Math.floor(Date.now()/1000)
const authUser={id:owner,email_confirmed_at:'confirmed',factors:[{factor_type:'totp',status:'verified'}]}
const claims={sub:owner,iss:env.SUPABASE_URL+'/auth/v1',role:'authenticated',aud:'authenticated',aal:'aal2',exp:now+300,amr:[{method:'totp',timestamp:now-2}]}
const make=(body,user=authUser,c=claims,db={},auth=true)=>endpoint(new Request('https://test/admin',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{authorization:'Bearer '+'x'.repeat(72)}:{})},body:JSON.stringify(body)}),env,()=>({auth:{getUser:async()=>({data:{user}}),getClaims:async()=>({data:{claims:c}})}}),f=>f(db))
const date='2027-01-01',base=Date.parse(date+'T12:00Z')
function setup(){
 const db={users:{},groups:{}}
 const go=(i,op,extra={})=>act(db,{op,token:String(i).repeat(64),protocol:2,name:'User'+i,...extra},date)
 const a=go(1,'start').id,b=go(2,'start').id
 go(1,'ask',{code:b});go(2,'accept',{code:a});go(1,'talk',{peer:b,text:'NEVER_SHOW'})
 go(2,'join',{code:go(1,'create').groups[0].code})
 return {db,a,b,go}
}
test('Verrouillage sans configuration et sans jeton',async()=>{
 assert.equal((await endpoint(new Request('https://test/'),{})).status,503)
 assert.equal((await make({op:'list'},authUser,claims,{},false)).status,403)
})
test('Le propriétaire seul avec MFA récente peut modifier les réglages',async()=>{
 const {db}=setup(),op={op:'settings',signup:false,leagues:false,notice:'En pause'}
 for(const invalid of [{aal:'aal1'},{amr:[]},{exp:now-20},{iss:'https://other.invalid'},{amr:[{method:'totp',timestamp:now-1900}]}]){
  assert.equal((await make(op,authUser,{...claims,...invalid},db)).status,403)
 }
 assert.equal((await make(op,{...authUser,id:'b'},claims,db)).status,403)
 assert.equal((await make(op,{...authUser,factors:[]},claims,db)).status,403)
 assert.equal(db.options,undefined)
 assert.equal((await make(op,authUser,claims,db)).status,200)
 assert.equal(db.options.signup,false)
})
test('Aucun historique intime, token ou message dans le tableau de bord',async()=>{
 const {db,a,go}=setup()
 db.users[a].days[date]=4187
 const json=await (await make({op:'list'},authUser,claims,db)).text()
 for(const s of ['4187','NEVER_SHOW',db.users[a].key,db.users[a].friendCode,'rooms15','"days"'])assert.ok(!json.includes(s))
 go(1,'settings',{signup:false,admin:true})
 assert.equal(db.options,undefined)
})
test('Fermeture des inscriptions et des créations de ligues seulement',()=>{
 const {db,go}=setup()
 manage(db,{op:'settings',signup:false,leagues:false,notice:'Bonjour'})
 assert.throws(()=>go(3,'start'));assert.throws(()=>go(1,'create'))
 assert.equal(go(1,'sync').notice,'Bonjour')
})
test('Suspension, réactivation, double vérification puis effacement',()=>{
 const {db,a,b,go}=setup()
 const run=(op,confirm)=>manage(db,{op,id:a,name:'User1',confirm})
 assert.throws(()=>run('erase','User1'))
 run('suspend');assert.throws(()=>go(1,'sync'));assert.throws(()=>run('erase','x'))
 run('restore');assert.equal(go(1,'sync').id,a)
 run('suspend');run('erase','User1')
 assert.ok(!db.users[a]);assert.deepEqual(db.users[b].friends,[])
 assert.deepEqual(db.rooms15,{});assert.ok(!JSON.stringify(db).includes(a))
})
test('Consentement volontaire, mesure bornée, retrait et rétention',()=>{
 const {db,a}=setup(),u=db.users[a],pulse={active:true}
 activity(u,pulse,date,base)
 assert.equal(u.last,undefined)
 activity(u,{...pulse,op:'privacy',optIn:true},date,base)
 activity(u,pulse,date,base+30000)
 activity(u,pulse,date,base+300000)
 assert.equal(u.usage[date].seconds,30);assert.equal(u.usage[date].visits,2)
 assert.equal(dashboard(db,base+300000).rows.find(r=>r.id===a).last,base+300000)
 purge(db,'2027-04-01');assert.equal(u.last,undefined);assert.deepEqual(u.usage,{})
 activity(u,{op:'privacy',optIn:false},date,base)
 assert.equal(u.usage,undefined);assert.equal(u.optIn,undefined)
})
test('Fin de session et exclusion des périodes en arrière-plan',()=>{
 const u={optIn:date}
 activity(u,{active:true},date,base)
 activity(u,{op:'pause17'},date,base+7000)
 activity(u,{active:true},date,base+42000)
 assert.equal(u.usage[date].seconds,7)
 assert.equal(u.usage[date].visits,2)
})
test('Seuil des agrégats sociaux et contenu exclu',()=>{
 const {db,a}=setup()
 for(let i=0;i<8;i++)db.users['t'+i]={id:'t'+i,friends:[],name:'Test'}
 for(const u of Object.values(db.users))activity(u,{op:'privacy',optIn:true,active:true},date,base)
 db.users[a].usage[date].events={talk:2}
 const dash=dashboard(db,base)
 assert.equal(dash.engagement[7].talk,2)
 assert.ok(!JSON.stringify(dash.rows).includes('talk'))
 delete db.users.t1
 assert.equal(dashboard(db,base).engagement[7],undefined)
})
