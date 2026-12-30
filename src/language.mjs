import {LANGUAGES,MAX_CHARS} from './core.mjs'
import {OPUS} from './opus-models.mjs'
import {MODELS} from './core.mjs'
export function routeFor(source,target){
 const direct=source+'-'+target,pivot=[source+'-en','en-'+target]
 return OPUS[direct]?[direct]:pivot.every(p=>OPUS[p])?pivot:['translation']
}
export function routeBytes(source,target){return routeFor(source,target).reduce((n,k)=>n+(OPUS[k]??MODELS.translation).bytes,0)}
export function sentences(text,lang){
 return Array.from(new Intl.Segmenter(lang,{granularity:'sentence'}).segment(text),s=>s.segment.trim()).filter(Boolean)
}
export function segmentDocument(text,lang,max=900){
 if(!Object.hasOwn(LANGUAGES,lang)||typeof text!=='string'||max<100||max>MAX_CHARS)throw Error('Invalid document segmentation')
 const parts=[]
 for(const paragraph of text.trim().split(/\n\s*\n/)){
  let current=''
  for(const sentence of sentences(paragraph,lang)){
   let rest=sentence
   while(rest.length>max){
    if(current){parts.push(current);current=''}
    let cut=rest.lastIndexOf(' ',max);if(cut<max/2)cut=max
    if(/[\uD800-\uDBFF]/.test(rest[cut-1]))cut--
    parts.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim()
   }
   if(current&&current.length+1+rest.length>max){parts.push(current);current=''}
   current+=(current?' ':'')+rest
  }
  if(current)parts.push(current)
 }
 return parts.filter(Boolean)
}
export function checks(original,output,source,target){
 const warnings=[]
 const nums=s=>(s.match(/\d+(?:[.,]\d+)*/g)??[]).map(x=>x.replace(',','.')).sort().join('|')
 if(nums(original)!==nums(output))warnings.push('Numbers differ; verify quantities and dates.')
 if(sentences(original,source).length>sentences(output,target).length)warnings.push('Fewer output sentences; check for missing ideas.')
 if(!output.trim())warnings.push('Empty translation.')
 return warnings
}
export function words(text){return text.trim().split(/\s+/).filter(Boolean).length}
