import {createClient} from '@supabase/supabase-js'
import {backend,migrate,transact} from '../../lib/storage.mjs'
import {dashboard,manage} from '../../lib/metrics.mjs'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
export function allowed(user,c,uid,url,now=Date.now()/1000){
 return !!uid&&user?.id===uid&&user.email_confirmed_at&&c?.sub===uid&&c.iss===url+'/auth/v1'&&c.aud==='authenticated'&&c.role==='authenticated'&&
 c.exp>now&&c.aal==='aal2'&&user.factors?.some(f=>f.factor_type==='totp'&&f.status==='verified')&&
 c.amr?.some(x=>x.method==='totp'&&x.timestamp>now-1800&&x.timestamp<=now+30)
}
export async function endpoint(req,env,client=createClient,run=transact){
 const url=env.SUPABASE_URL?.replace(/\/$/,''),key=env.SUPABASE_PUBLISHABLE_KEY,owner=env.PAF_ADMIN_UID
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(key)||!/^[a-f0-9-]{36}$/.test(owner))
  return reply({error:'Administration verrouillée. Configuration du propriétaire requise sur Netlify.'},503)
 if(req.method==='GET')return reply({url,key})
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({},405)
 const jwt=req.headers.get('authorization')?.match(/^Bearer ([\w.-]{60,8192})$/)?.[1]
 const denied=()=>reply({error:'Accès réservé au propriétaire. Vérifie ton compte et la double authentification.'},403)
 if(!jwt)return denied()
 try{
  const {auth}=client(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const {data,error}=await auth.getUser(jwt)
  if(error||data?.user?.id!==owner)return denied()
  const {data:claims,error:bad}=await auth.getClaims(jwt)
  if(bad||!allowed(data.user,claims?.claims,owner,url))return denied()
 }catch{return denied()}
 try{
  const raw=await req.text()
  if(raw.length>2200)return reply({},413)
  const a=JSON.parse(raw)
  if(a.op==='migrate')return reply(await migrate(a.expected))
  if(!['list','settings','suspend','restore','erase'].includes(a.op))return reply({error:'Opération inconnue'},400)
  const result=await run(db=>{
   if(a.op!=='list')manage(db,a)
   return dashboard(db)
  },a.op==='list')
  return reply({...result,storage:backend()})
 }catch{return reply({error:'Opération refusée ou stockage indisponible. Actualise avant de réessayer.'},409)}
}
export default req=>endpoint(req,process.env)
