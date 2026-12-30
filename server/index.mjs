import http from 'node:http'
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import path from 'node:path'
import {createEngine} from '../src/engine.mjs'
import {MODELS,LANGUAGES,validate} from '../src/core.mjs'
const admin=process.env.LINGUACORE_ADMIN_SECRET
if(!admin||admin.length<24){console.error('Set LINGUACORE_ADMIN_SECRET to a random secret of at least 24 characters.');process.exit(1)}
const db=new DatabaseSync(process.env.LINGUACORE_DB??'linguacore.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS keys(id TEXT PRIMARY KEY,name TEXT NOT NULL, hash TEXT UNIQUE NOT NULL, created TEXT NOT NULL, revoked INTEGER DEFAULT 0, count INTEGER DEFAULT 0, window_start INTEGER DEFAULT 0, window_count INTEGER DEFAULT 0)')
const hash=s=>createHash('sha256').update(s).digest('hex')
const engine=createEngine({device:'cpu',...(process.env.LOCAL_MODELS?{localPath:path.resolve(process.env.LOCAL_MODELS)+'/'}:{}),progress:p=>{if(p.status==='ready')console.log('Model ready:',p.kind)}})
let busy=false
const allowed=new Set((process.env.CORS_ORIGINS??'http://localhost:5173').split(',').map(x=>x.trim()))
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
function same(a,b){return timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)))}
async function body(req){let b='';for await(const c of req){b+=c;if(Buffer.byteLength(b)>12000)throw Error('Request exceeds 12 KB.')}return JSON.parse(b||'{}')}
const server=http.createServer(async(req,res)=>{
 const origin=req.headers.origin;if(origin&&allowed.has(origin)){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');res.setHeader('Access-Control-Allow-Methods','GET,POST,DELETE,OPTIONS')}
 if(req.method==='OPTIONS'){res.writeHead(origin&&!allowed.has(origin)?403:204);return res.end()}
 const route=new URL(req.url,'http://localhost').pathname,token=(req.headers.authorization??'').replace(/^Bearer /,'')
 try{
  if(req.method==='GET'&&route==='/health')return send(res,200,{status:'available',busy,engine:'local'})
  if(req.method==='GET'&&route==='/v1/models')return send(res,200,{models:MODELS,languages:LANGUAGES})
  if(route==='/v1/keys'||route.startsWith('/v1/keys/')){
   if(!same(token,admin))return send(res,401,{error:'Administrator authentication required'})
   if(req.method==='POST'&&route==='/v1/keys'){const {name}=await body(req);if(typeof name!=='string'||!name.trim()||name.length>80)return send(res,400,{error:'Enter a key name (1–80 characters)'});const id=randomBytes(8).toString('hex'),key='lc_live_'+randomBytes(32).toString('base64url');db.prepare('INSERT INTO keys(id,name,hash,created) VALUES(?,?,?,?)').run(id,name.trim(),hash(key),new Date().toISOString());return send(res,201,{id,key,name:name.trim()})}
   if(req.method==='GET'&&route==='/v1/keys')return send(res,200,{keys:db.prepare('SELECT id,name,created,revoked,count FROM keys').all()})
   if(req.method==='DELETE'&&route.startsWith('/v1/keys/')){const id=route.split('/').at(-1);const r=db.prepare('UPDATE keys SET revoked=1 WHERE id=?').run(id);return send(res,r.changes?200:404,r.changes?{revoked:true}:{error:'Not found'})}
  }
  if(req.method==='POST'&&route==='/v1/translate'){
   const k=db.prepare('SELECT * FROM keys WHERE hash=? AND revoked=0').get(hash(token));if(!k)return send(res,401,{error:'Invalid API key'})
   const input=validate(await body(req));if(busy)return send(res,429,{error:'Inference engine busy; retry later'});const now=Date.now(),n=now-k.window_start>60000?0:k.window_count
   if(n>=5)return send(res,429,{error:'Rate limited: 5 requests/minute per key'})
   db.prepare('UPDATE keys SET count=count+1,window_start=?,window_count=? WHERE id=?').run(n===0?now:k.window_start,n+1,k.id)
   busy=true;try{const result=await engine.translate(input);return send(res,200,result)}finally{busy=false}
  }
  return send(res,404,{error:'Not found'})
 }catch(e){return send(res,400,{error:e?.message??'Request failed'})}
})
server.listen(Number(process.env.PORT??8787),process.env.HOST??'127.0.0.1',()=>console.log('LinguaCore inference server listening'))
