import {pipeline,env} from '@huggingface/transformers'
import {MODELS,validate,normalizeText,refinementPrompt,acceptRefinement} from './core.mjs'
import {normalizeForInference,outputProblem} from './detect.mjs'
import {OPUS} from './opus-models.mjs'
import {routeFor,sentences,checks,segmentDocument} from './language.mjs'
export function createEngine({device='wasm',localPath,progress=()=>{}}={}){
 if(localPath){env.localModelPath=localPath;env.allowLocalModels=true;env.allowRemoteModels=false}
 else {env.allowLocalModels=false;env.allowRemoteModels=true;if(typeof window!=='undefined'||typeof self!=='undefined')env.useBrowserCache=true}
 if(env.backends.onnx.wasm)env.backends.onnx.wasm.numThreads=1
 const cache=new Map();let actualDevice=device
 async function get(kind,spec){
  if(cache.has(kind)){const p=cache.get(kind);cache.delete(kind);cache.set(kind,p);return p}
  while(cache.size>=2){const [key,p]=cache.entries().next().value;cache.delete(key);try{await(await p).dispose()}catch{}}
  const task=kind==='refinement'?'text-generation':'translation'
  const options={dtype:'q8',device:actualDevice,revision:spec.revision,progress_callback:x=>progress({...x,kind})}
  const p=(async()=>{try{return await pipeline(task,spec.id,options)}catch(e){if(actualDevice!=='webgpu')throw e;actualDevice='wasm';progress({status:'fallback',kind});return pipeline(task,spec.id,{...options,device:'wasm'})}})().catch(e=>{cache.delete(kind);throw e})
  cache.set(kind,p);return p
 }
 async function leg(text,source,target,key,spec){
  const t=await get(key,spec)
  const content=(spec.prefix??'')+text
  const ids=await t.tokenizer(content)
  if(ids.input_ids.dims.at(-1)>480){if(text.length<80)throw Error('Input exceeds the model token limit.');const pieces=segmentDocument(text,source,Math.max(100,Math.floor(text.length/2)));if(pieces.length<2)throw Error('Input exceeds the model token limit.');const translated=[];for(const piece of pieces)translated.push(await leg(piece,source,target,key,spec));return translated.join(' ')}
  const out=await t(content,{...(key==='translation'?{src_lang:source,tgt_lang:target}:{}),max_new_tokens:512,num_beams:3,do_sample:false})
  const translated=out[0]?.translation_text?.trim()
  if(!translated)throw Error('Model returned empty output.')
  return translated
 }
 async function translate(request){
  const input=validate(request),started=performance.now(),normalized=normalizeForInference(input.correct?normalizeText(input.text,input.source):input.text,input.source)
  const route=routeFor(input.source,input.target)
  const specs=route.map(k=>OPUS[k]??MODELS.translation)
  const results=[];let retries=0
  async function run(s){for(let i=0;i<route.length;i++){const k=route[i];const [a,b]=k==='translation'?[input.source,input.target]:k.split('-');s=await leg(s,a,b,k,specs[i])}return s}
  for(const paragraph of normalized.split(/\n\s*\n/)){
   let output=await run(paragraph);const bad=outputProblem(output,input.target)
   if(bad&&route[0]!=='translation'){output=await leg(paragraph,input.source,input.target,'translation',MODELS.translation);retries++}
   const remaining=outputProblem(output,input.target);if(remaining)throw Error(remaining+' Try checking the source language or rephrasing.')
   const bits=sentences(paragraph,input.source)
   if(bits.length>1&&sentences(output,input.target).length<bits.length){const fixed=[];for(const bit of bits)fixed.push(await run(bit));const candidate=fixed.join(' ');if(!outputProblem(candidate,input.target)&&sentences(candidate,input.target).length>sentences(output,input.target).length){output=candidate;retries++}}
   results.push(output)
  }
  const baseline=results.join('\n\n');let suggestion=null,refinement='not requested'
  if(input.refine){
   try{const e=await get('refinement',MODELS.refinement);const out=await e(refinementPrompt(baseline,input.target,input.tone),{max_new_tokens:384,do_sample:false,return_full_text:false});let candidate=out[0]?.generated_text;if(Array.isArray(candidate))candidate=candidate.at(-1)?.content
    const scriptOK=typeof candidate==='string'&&(/[а-яіїєґ]/i.test(candidate)===['ru','uk'].includes(input.target))
    if(scriptOK&&acceptRefinement(baseline,candidate.trim())){suggestion=candidate.trim();refinement='experimental suggestion; review meaning'}else refinement='rejected by basic preservation checks'
   }catch(err){refinement='unavailable; original neural translation retained';progress({status:'refinement-error',message:String(err)})}
  }
  return {text:baseline,baseline,suggestion,normalized,source:input.source,target:input.target,model:specs.map(s=>s.id).join(' → '),route,refinement,retries,warnings:checks(normalized,baseline,input.source,input.target),device:actualDevice,elapsedMs:Math.round(performance.now()-started)}
 }
 async function dispose(){for(const p of cache.values())try{await(await p).dispose()}catch{};cache.clear()}
 async function warmup(source,target){const route=routeFor(source,target);for(const k of route)await get(k,OPUS[k]??MODELS.translation);return {ready:true,route}}
 return {translate,dispose,warmup}
}
