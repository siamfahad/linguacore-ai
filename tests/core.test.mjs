import test from 'node:test'
import assert from 'node:assert/strict'
import {LANGUAGES,validate,normalizeText,acceptRefinement,charF,MAX_CHARS} from '../src/core.mjs'
test('all 30 directed language combinations validate',()=>{let n=0;for(const source of Object.keys(LANGUAGES))for(const target of Object.keys(LANGUAGES))if(source!==target){assert.equal(validate({text:'Test',source,target}).target,target);n++}assert.equal(n,30)})
test('invalid languages, same language, empty and long input rejected',()=>{for(const data of [{text:'',source:'en',target:'ru'},{text:'test',source:'en',target:'en'},{text:'test',source:'xx',target:'en'},{text:'a'.repeat(MAX_CHARS+1),source:'en',target:'fr'}])assert.throws(()=>validate(data))})
test('conservative source cleanup preserves negation and numbers',()=>{assert.equal(normalizeText('im not sure u dont need 20','en'),"I'm not sure you don't need 20");assert.equal(normalizeText('Я не уверен','ru'),'Я не уверен')})
test('reject refinement if numbers change',()=>{assert.equal(acceptRefinement('Стоимость 20 рублей','Стоимость 200 рублей'),false)})
test('character metric sanity',()=>{assert.equal(charF('hello world','hello world'),100);assert.equal(charF('hello','zzzz'),0)})
