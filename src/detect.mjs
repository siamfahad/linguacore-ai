import data from './language-profiles.json' with {type:'json'}
const {profiles,words,roman}=data
const cyr=/[а-яёіїєґ]/iu
const latin=/\p{Script=Latin}/u
const tokens=t=>t.toLowerCase().match(/\p{L}+/gu)??[]
const scores=(tokens,langs)=>langs.map(lang=>{
 let score=0
 for(const w of tokens){
  const term='^'+w+'$';let rank=0,n=0
  for(const size of [2,3,4])for(let i=0;i<=term.length-size;i++){rank+=profiles[lang][term.slice(i,i+size)]??0;n++}
  score+=rank/Math.max(n,1)+Math.min(3,Math.log1p(words[lang][w]??0)/2)
 }
 return [lang,score/Math.max(tokens.length,1)]
}).sort((a,b)=>b[1]-a[1])
export function detectSource(text,selected){
 const ts=tokens(text),letters=ts.join('')
 if(!letters)return {language:selected,reason:'no letters'}
 if(cyr.test(letters)){
  if(/[іїєґ]/iu.test(letters)&&!/[ыэъё]/iu.test(letters))return {language:'uk',reason:'Ukrainian script'}
  if(/[ыэъё]/iu.test(letters)&&!/[іїєґ]/iu.test(letters))return {language:'ru',reason:'Russian script'}
  const ranks=scores(ts,['ru','uk'])
  return {language:ranks[0][1]-ranks[1][1]>.65?ranks[0][0]:['ru','uk'].includes(selected)?selected:ranks[0][0],reason:'Cyrillic profile'}
 }
 if(!latin.test(letters))return {language:selected,reason:'unsupported script',unsupported:true}
 const ranks=scores(ts,['en','pl','es','fr']),[best,runner]=ranks
 const knownLatin=ts.filter(w=>Object.keys(words).some(l=>!['ru','uk'].includes(l)&&words[l][w]>=2)).length/ts.length
 const romanRanks=['ru','uk'].map(l=>[l,ts.filter(w=>roman[l][w]).length/ts.length]).sort((a,b)=>b[1]-a[1])
 // Require dictionary evidence and prefer a selected Cyrillic language only when the Latin words are not confidently native Latin.
 const candidate=romanRanks.find(r=>r[0]===selected&&r[1]>=.75)??romanRanks[0]
 if(candidate[1]>=.75&&knownLatin<.5&&(ts.length>1||['ru','uk'].includes(selected)||['privet','pryvit','spasibo','dyakuyu','pozhaluysta'].includes(ts[0])))return {language:candidate[0],reason:'Romanized Cyrillic',romanized:true}
 if(['ru','uk'].includes(selected)&&knownLatin<.5&&best[1]<2.7)return {language:selected,reason:'Uncertain romanization',uncertain:true}
 if(/[ąćęłńśźż]/iu.test(letters)&&!/[ñ]/iu.test(letters))return {language:'pl',reason:'Polish spelling'}
 if(/[ñ¿¡]/iu.test(text))return {language:'es',reason:'Spanish spelling'}
 if(['hey','hi','hello','thanks','bye','yes','nope','how are you'].includes(text.trim().toLowerCase().replace(/[.!?]+$/,'')))return {language:'en',reason:'Common English expression'}
 if(best[1]-runner[1]>.50&&best[1]>=2.1)return {language:best[0],reason:'Language profile'}
 if(['ru','uk'].includes(selected))return {language:best[0],reason:'Latin script; uncertain language',uncertain:true}
 return {language:selected,reason:'Ambiguous; selected language'}
}
export function normalizeRomanized(text,lang){
 const dict=roman[lang]
 if(!dict)return text
 return text.replace(/\p{Script=Latin}+/gu,w=>{const replacement=dict[w.toLowerCase()];return replacement?(w[0]===w[0].toUpperCase()?replacement[0].toUpperCase()+replacement.slice(1):replacement):w})
}
export function resolveDirection(text,source,target){
 const detection=detectSource(text,source)
 if(detection.unsupported)throw Error('Choose text in one of the six supported languages.')
 if(detection.uncertain&&['ru','uk'].includes(source))throw Error('The input is in Latin script and its language is uncertain. Select the correct source or type Russian/Ukrainian in Cyrillic.')
 const detected=detection.language
 if(detected!==source)return {...detection,source:detected,target:detected===target?source:target,changed:true}
 return {...detection,source,target,changed:false}
}
export function normalizeForInference(text,lang){
 const d=detectSource(text,lang)
 const s=d.romanized&&d.language===lang?normalizeRomanized(text,lang):text
 // A standalone English greeting is a conventional conversational salutation, not a call for attention.
 return lang==='en'&&/^hey[!.]?$/i.test(s.trim())?s.replace(/^hey/i,'Hi'):s
}
export function outputProblem(text,target){
 if(!/\p{L}/u.test(text))return 'Model returned no readable words.'
 if(/^[\s\p{P}\p{S}]*\p{L}[\s\p{P}\p{S}]*$/u.test(text)&&!['en','fr','es','pl'].includes(target))return 'Model returned a malformed translation.'
 const letters=text.match(/\p{L}/gu)??[],c=letters.filter(x=>cyr.test(x)).length
 if(letters.length>=2&&(['ru','uk'].includes(target)?c/letters.length<.4:c/letters.length>.6))return 'Model output uses the wrong writing system.'
 if(/[♪♫♬]/u.test(text))return 'Model returned an unrelated musical marker.'
 if(/^[a-zа-яіїєґ]\s*[\\/]+$/iu.test(text))return 'Model returned a malformed fragment.'
 return null
}
