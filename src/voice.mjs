export const VOICE_LANGS=Object.freeze({en:'en-US',ru:'ru-RU',uk:'uk-UA',pl:'pl-PL',es:'es-ES',fr:'fr-FR'})
export function chooseVoice(voices,language){const locale=VOICE_LANGS[language];if(!locale)return null;const matches=voices.filter(v=>v.lang?.toLowerCase().split(/[-_]/)[0]===locale.toLowerCase().split('-')[0]);return matches.find(v=>v.localService&&v.lang===locale)??matches.find(v=>v.localService)??matches.find(v=>v.lang===locale)??matches[0]??null}
export function recognitionConstructor(){return globalThis.SpeechRecognition??globalThis.webkitSpeechRecognition??null}
export function speakText(text,language,onEnd=()=>{},onError=(_error)=>{},allowRemote=false){
 const synth=globalThis.speechSynthesis;if(!synth||!globalThis.SpeechSynthesisUtterance)throw Error('Speech playback is not supported in this browser.')
 const voice=chooseVoice(synth.getVoices().filter(v=>allowRemote||v.localService),language);if(!voice)throw Error('No matching local voice. Install one on your device, or explicitly enable browser speech services.')
 synth.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=VOICE_LANGS[language];u.voice=voice;u.rate=.94;u.onend=onEnd;u.onerror=e=>onError(e.error??'Speech playback failed');synth.speak(u);return u
}
export function listen({language,localOnly=false,onText,onInterim,onEnd,onError}){
 const R=recognitionConstructor();if(!R)throw Error('Voice dictation is unavailable in this browser. You can still type or use your keyboard’s dictation.')
 const r=new R();r.lang=VOICE_LANGS[language];r.interimResults=true;r.continuous=false
 if(localOnly){if(!('processLocally' in r))throw Error('On-device recognition is unavailable in this browser. Enable browser speech service only if you accept its privacy policy.');r.processLocally=true}
 let final='',previous=''
 r.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const s=e.results[i][0].transcript;if(e.results[i].isFinal)final+=(final?' ':'')+s.trim();else interim+=s}previous=interim;onInterim([final,interim].filter(Boolean).join(' '))}
 r.onerror=e=>onError(e.error==='not-allowed'?'Microphone permission denied. Enable it in browser settings.':e.error==='language-not-supported'?'This language is unavailable for speech recognition on your device.':e.error==='no-speech'?'No speech detected. Try again.':'Speech recognition: '+e.error)
 r.onend=()=>{if(final.trim())onText(final.trim());else if(previous.trim())onInterim(previous.trim());onEnd()};r.start();return r
}
