import {pipeline,env} from '@huggingface/transformers'
import {MODELS,validate,normalizeText,refinementPrompt,acceptRefinement} from './core.mjs'
import {OPUS} from './opus-models.mjs'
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
  if(ids.input_ids.dims.at(-1)>480)throw Error('A paragraph is too long for this model. Split it into shorter paragraphs.')
  const out=await t(content,{...(key==='translation'?{src_lang:source,tgt_lang:target}:{}),max_new_tokens:512,num_beams:3,do_sample:false})
  const translated=out[0]?.translation_text?.trim()
  if(!translated)throw Error('Model returned empty output.')
  return translated
 }
 async function translate(request){
  const input=validate(request),started=performance.now(),normalized=input.correct?normalizeText(input.text,input.source):input.text
  const pair=input.source+'-'+input.target
  const pivot=[input.source+'-en','en-'+input.target]
  const route=OPUS[pair]?[pair]:pivot.every(p=>OPUS[p])?pivot:['translation']
  const specs=route.map(k=>OPUS[k]??MODELS.translation)
  const results=[]
  for(const paragraph of normalized.split(/\n\s*\n/)){
   let s=paragraph
   for(let i=0;i<route.length;i++){const k=route[i];const [a,b]=k==='translation'?[input.source,input.target]:k.split('-');s=await leg(s,a,b,k,specs[i])}
   results.push(s)
  }
  const baseline=results.join('\n\n');let suggestion=null,refinement='not requested'
  if(input.refine){
   try{const e=await get('refinement',MODELS.refinement);const out=await e(refinementPrompt(baseline,input.target,input.tone),{max_new_tokens:384,do_sample:false,return_full_text:false});let candidate=out[0]?.generated_text;if(Array.isArray(candidate))candidate=candidate.at(-1)?.content
    const scriptOK=typeof candidate==='string'&&(/[а-яіїєґ]/i.test(candidate)===['ru','uk'].includes(input.target))
    if(scriptOK&&acceptRefinement(baseline,candidate.trim())){suggestion=candidate.trim();refinement='experimental suggestion; review meaning'}else refinement='rejected by basic preservation checks'
   }catch(err){refinement='unavailable; original neural translation retained';progress({status:'refinement-error',message:String(err)})}
  }
  return {text:baseline,baseline,suggestion,normalized,source:input.source,target:input.target,model:specs.map(s=>s.id).join(' → '),route,refinement,device:actualDevice,elapsedMs:Math.round(performance.now()-started)}
 }
 async function dispose(){for(const p of cache.values())try{await(await p).dispose()}catch{};cache.clear()}
 return {translate,dispose}
}
