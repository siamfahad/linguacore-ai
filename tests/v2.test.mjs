import test from 'node:test'
import assert from 'node:assert/strict'
import {segmentDocument,sentences,routeFor,routeBytes,checks,words} from '../src/language.mjs'
import {validEntry,memoryKey} from '../src/memory.mjs'
test('long document segmentation retains all 50k words in order',()=>{const s=Array.from({length:50000},(_,i)=>'w'+i).join(' ');const chunks=segmentDocument(s,'en');assert.ok(chunks.every(x=>x.length<=900));assert.equal(chunks.join(' '),s);assert.equal(words(s),50000)})
test('all 30 model routes resolve',()=>{for(const a of ['en','ru','uk','pl','es','fr'])for(const b of ['en','ru','uk','pl','es','fr'])if(a!==b){assert.ok(routeFor(a,b).length);assert.ok(routeBytes(a,b)>0)}})
test('coverage checks flag omissions and number mismatch',()=>{assert.equal(sentences('I miss you. Call me tomorrow.','en').length,2);assert.equal(checks('Pay 10. Call me.','Paga 20.','en','es').length,2)})
test('memory keys distinguish language direction and tone',()=>{assert.notEqual(memoryKey('en','fr','hello','casual'),memoryKey('en','fr','hello','formal'));assert.notEqual(memoryKey('en','fr','hello'),memoryKey('fr','en','hello'));assert.equal(memoryKey('en','fr',' hello '),memoryKey('en','fr','hello'));assert.ok(validEntry({source:'en',target:'fr',input:'Hello',output:'Bonjour'}));assert.ok(!validEntry({source:'en',target:'fr',input:'Hello',output:''}))})
