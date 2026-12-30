import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const admin=randomBytes(32).toString('hex'),port=18787,base='http://127.0.0.1:'+port,db='/tmp/linguacore-smoke-'+randomBytes(8).toString('hex')+'.sqlite'
const child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,PORT:String(port),LINGUACORE_ADMIN_SECRET:admin,LINGUACORE_DB:db,LOCAL_MODELS:'.models'},stdio:['ignore','pipe','inherit']})
const call=async(path,method='GET',token='',data)=>{const r=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});return [r.status,await r.json()]}
try{
 for(let i=0;i<100;i++){try{await call('/health');break}catch{await new Promise(r=>setTimeout(r,100))}}
 assert.equal((await call('/health'))[0],200)
 assert.equal((await call('/v1/translate','POST','',{text:'Hello',source:'en',target:'fr'}))[0],401)
 const [status,key]=await call('/v1/keys','POST',admin,{name:'Smoke Test'});assert.equal(status,201);assert.ok(key.key.startsWith('lc_live_'))
 const [translated,result]=await call('/v1/translate','POST',key.key,{text:'I hope you are happy.',source:'en',target:'fr'});assert.equal(translated,200);assert.ok(result.text);console.log('Real API inference:',result.text,'|',result.model)
 assert.equal((await call('/v1/keys/'+key.id,'DELETE',admin))[0],200)
 assert.equal((await call('/v1/translate','POST',key.key,{text:'Hello',source:'en',target:'fr'}))[0],401)
 console.log('Health, authentication, key creation, real inference and revocation passed.')
}finally{child.kill();await new Promise(r=>child.once('exit',r));fs.rmSync(db,{force:true})}
