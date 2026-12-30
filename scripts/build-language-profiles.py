"""Build compact character profiles and romanization lexicon from the attributed train split."""
import json, re, math, collections
from pathlib import Path
langs = ('en','ru','uk','pl','es','fr')
words = {l:collections.Counter() for l in langs}
grams = {l:collections.Counter() for l in langs}
seen=set()
for line in Path('training-attributed/train.jsonl').open():
 r=json.loads(line)
 l=r['source']; key=(l,r['input'])
 if key in seen: continue
 seen.add(key)
 for w in re.findall(r"[^\W\d_]+",r['input'].lower()):
  words[l][w]+=1
  t='^'+w+'$'
  for n in (2,3,4):
   grams[l].update(t[i:i+n] for i in range(len(t)-n+1))
# Character profile rank, no parallel translation strings.
profiles={l:{k:round(math.log1p(v),2) for k,v in c.most_common(1800)} for l,c in grams.items()}
mapping=dict(zip('абвгдежзийклмнопрстуфхцчшщъыьэюяёіїєґ','a b v g d e zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya yo i yi ye g'.split()))
roman={}
for l in ('ru','uk'):
 pairs={}
 for w,c in words[l].most_common(9000):
  if len(w)<3 or not re.fullmatch('[а-яёіїєґ]+',w):continue
  key=''.join(mapping.get(x,x) for x in w).replace('_','')
  if len(key)<3:continue
  for k in {key,key.replace('kh','h').replace('zh','j'),key.replace('yo','e'),key.replace('y','i')}:
   if k not in pairs or pairs[k][1]<c:pairs[k]=[w,c]
 roman[l]={k:v[0] for k,v in pairs.items()}
# Authored conventional romanizations of greetings, not translation answers.
roman['ru'].update({'privet':'привет','poka':'пока','spasibo':'спасибо','kak':'как','dela':'дела','horosho':'хорошо','pozhaluysta':'пожалуйста','zdravstvuy':'здравствуй'})
roman['uk'].update({'pryvit':'привіт','dyakuyu':'дякую','yak':'як','spravy':'справи','bud':'будь','laska':'ласка','dobre':'добре'})
Path('src/language-profiles.json').write_text(json.dumps({'profiles':profiles,'words':{l:dict(c.most_common(1800)) for l,c in words.items()},'roman':roman},ensure_ascii=False,separators=(',',':')))
