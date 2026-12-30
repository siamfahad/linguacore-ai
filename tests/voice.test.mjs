import test from 'node:test'
import assert from 'node:assert/strict'
import {VOICE_LANGS,chooseVoice} from '../src/voice.mjs'
test('voice locale mapping covers all six languages',()=>assert.deepEqual(Object.keys(VOICE_LANGS).sort(),['en','es','fr','pl','ru','uk']))
test('voice selection prefers matching local language and never substitutes another language',()=>{const a={lang:'ru-RU',localService:false},b={lang:'ru-RU',localService:true},c={lang:'en-US',localService:true};assert.equal(chooseVoice([a,c,b],'ru'),b);assert.equal(chooseVoice([c],'uk'),null);assert.equal(chooseVoice([a],'ru'),a)})
