import fs from 'node:fs'
import path from 'node:path'
import {createEngine} from '../src/engine.mjs'
import {charF} from '../src/core.mjs'
const rows=JSON.parse(fs.readFileSync(process.argv[2]??'training-corpus/heldout-sample.json','utf8'))
const model=createEngine({device:'cpu',localPath:path.resolve('.models')+'/'})
const report={dataset:'Tatoeba CC0 linked-group held-out sample',method:'Real deployed routing model outputs. Not used in the new corpus training set; pretraining overlap is unknown. Character F2 is overlap, not human accuracy.',results:[]}
for(const r of rows){try{const t=await model.translate({text:r.input,source:r.source,target:r.target,correct:true});report.results.push({...r,actual:t.text,chrF:charF(r.output,t.text),elapsedMs:t.elapsedMs});console.log(r.source,r.target,t.text,charF(r.output,t.text))}catch(e){report.results.push({...r,error:String(e)})}}
await model.dispose()
fs.writeFileSync('public/corpus-evaluation.json',JSON.stringify(report,null,2))
