export class LinguaCoreClient {
 #worker;#id=0;#pending=new Map()
 constructor({device='wasm',onProgress=(_progress)=>{}}={}){this.device=device;this.onProgress=onProgress;this.#worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});this.#worker.onmessage=({data})=>{const p=this.#pending.get(data.id);if(!p)return;if(data.type==='progress'){this.onProgress(data);return}this.#pending.delete(data.id);data.type==='result'?p.resolve(data.result):p.reject(Error(data.message))};this.#worker.onerror=e=>{for(const p of this.#pending.values())p.reject(Error(e.message||'Inference worker failed'));this.#pending.clear()}}
 translate(request){if(this.#pending.size)return Promise.reject(Error('One translation at a time.'));const id=++this.#id;return new Promise((resolve,reject)=>{this.#pending.set(id,{resolve,reject});this.#worker.postMessage({id,device:this.device,request})})}
 dispose(){this.#worker.terminate();for(const p of this.#pending.values())p.reject(Error('Cancelled'));this.#pending.clear()}
}
export class LinguaCoreAPI {
 constructor({baseUrl,apiKey}){this.baseUrl=baseUrl.replace(/\/$/,'');this.apiKey=apiKey}
 async translate(request){const r=await fetch(this.baseUrl+'/v1/translate',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.apiKey},body:JSON.stringify(request)});const json=await r.json();if(!r.ok)throw Error(json.error||'HTTP '+r.status);return json}
}
