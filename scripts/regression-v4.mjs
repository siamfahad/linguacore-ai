import {createEngine} from '../src/engine.mjs'
import {resolveDirection} from '../src/detect.mjs'
import fs from 'node:fs'
import path from 'node:path'
const rows=[['Hey','en','ru'],['Privet','ru','en'],['how are you','ru','en'],['Kak dela?','ru','en'],['I really miss you','ru','en'],['Я тебя люблю','ru','en'],['Bonjour','en','ru'],['Hola','en','ru']]
const model=createEngine({device:'cpu',localPath:path.resolve('.models')+'/'})
const results=[]
for(const [input,selected,target] of rows){try{const route=resolveDirection(input,selected,target);const r=await model.translate({text:input,source:route.source,target:route.target});let row={input,selected,target,detected:route.source,actualTarget:route.target,normalized:r.normalized,output:r.text,route:r.route,elapsedMs:r.elapsedMs};results.push(row);console.log(JSON.stringify(row))}catch(e){results.push({input,error:String(e)});console.error(input,String(e))}}
await model.dispose()
fs.writeFileSync('public/regression-v4.json',JSON.stringify({method:'Actual q8 ONNX CPU outputs for reported inputs and related cases; no automated semantic accuracy guarantee.',results},null,2))
