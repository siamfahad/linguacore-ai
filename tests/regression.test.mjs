import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveDirection,normalizeForInference,outputProblem} from '../src/detect.mjs'
test('romanized Russian passes Cyrillic to model',()=>{assert.equal(resolveDirection('Privet','ru','en').source,'ru');assert.equal(normalizeForInference('Privet','ru'),'Привет');assert.equal(normalizeForInference('Kak dela?','ru'),'Как дела?')})
test('wrong source selector reverses direction when target is detected source',()=>{const r=resolveDirection('how are you','ru','en');assert.equal(r.source,'en');assert.equal(r.target,'ru');assert.equal(r.changed,true)})
test('standalone informal greeting is normalized for conversational translation',()=>assert.equal(normalizeForInference('Hey','en'),'Hi'))
test('all reported garbage forms rejected',()=>{assert.ok(outputProblem("♪ It's just... ♪",'en'));assert.ok(outputProblem('c/','en'));assert.ok(outputProblem('Hello','ru'));assert.equal(outputProblem('Привет.','ru'),null)})
test('Spanish accented vowels do not imply Polish',()=>assert.equal(resolveDirection('No tengo idea de dónde vive.','es','en').source,'es'))
