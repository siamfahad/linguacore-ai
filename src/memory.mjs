import {LANGUAGES} from './core.mjs'
export const memoryKey=(source,target,input,tone='preserve')=>JSON.stringify([source,target,input.normalize('NFC').trim(),tone])
export function validEntry(e){return e&&Object.hasOwn(LANGUAGES,e.source)&&Object.hasOwn(LANGUAGES,e.target)&&e.source!==e.target&&typeof e.input==='string'&&e.input.trim()&&typeof e.output==='string'&&e.output.trim()&&e.input.length<=400000&&e.output.length<=800000}
function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open('linguacore-memory',1);r.onupgradeneeded=()=>r.result.createObjectStore('pairs',{keyPath:'key'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function transaction(mode,fn){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('pairs',mode);let result;const req=fn(tx.objectStore('pairs'));req.onsuccess=()=>{result=req.result};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}finally{db.close()}}
export const listMemory=()=>transaction('readonly',s=>s.getAll())
export const getMemory=(source,target,input,tone)=>transaction('readonly',s=>s.get(memoryKey(source,target,input,tone)))
export async function saveMemory(e){if(!validEntry(e))throw Error('Invalid translation pair');const entry={source:e.source,target:e.target,input:e.input.trim(),output:e.output.trim(),tone:e.tone??'preserve',approvedAt:new Date().toISOString(),key:memoryKey(e.source,e.target,e.input,e.tone)};await transaction('readwrite',s=>s.put(entry));return entry}
export const removeMemory=key=>transaction('readwrite',s=>s.delete(key))
export const clearMemory=()=>transaction('readwrite',s=>s.clear())
