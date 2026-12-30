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

// Private local Whisper fallback. Audio remains in browser memory and is never uploaded.
export function listenLocal({language,onText,onEnd,onError,onStatus}){
 if(!globalThis.navigator?.mediaDevices?.getUserMedia||!globalThis.MediaRecorder||!globalThis.AudioContext)throw Error('Local microphone capture is unavailable. Try a current browser or keyboard dictation.')
 let stream,recorder,worker,timer,aborted=false,ended=false
 const parts=[]
 const session={finished:false,stop(){if(recorder?.state==='recording')recorder.stop();else if(!recorder)session.abort()},abort(){aborted=true;if(recorder?.state==='recording')recorder.stop();finish()}}
 function finish(){if(ended)return;ended=true;session.finished=true;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());worker?.terminate();onEnd()}
 function fail(e){if(!aborted)onError(e?.message??String(e));finish()}
 navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{
  stream=s;if(aborted){s.getTracks().forEach(t=>t.stop());return}
  recorder=new MediaRecorder(s);recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
  recorder.onerror=e=>fail(e.error)
  recorder.onstop=async()=>{
   clearTimeout(timer);stream.getTracks().forEach(t=>t.stop());if(aborted)return
   if(!parts.length){fail(Error('No speech recorded.'));return}
   try{
    onStatus('Preparing private speech recognition…')
    const ctx=new AudioContext();let audio
    try{const decoded=await ctx.decodeAudioData(await new Blob(parts,{type:recorder.mimeType}).arrayBuffer());if(decoded.duration<.35)throw Error('Recording too short.');const offline=new OfflineAudioContext(1,Math.ceil(decoded.duration*16000),16000);const src=offline.createBufferSource();src.buffer=decoded;src.connect(offline.destination);src.start();audio=(await offline.startRendering()).getChannelData(0)}finally{await ctx.close()}
    if(aborted)return
    worker=new Worker(new URL('./asr.worker.mjs',import.meta.url),{type:'module'})
    worker.onerror=e=>fail(Error(e.message||'Local speech model failed to initialize.'))
    worker.onmessage=({data})=>{if(aborted)return;if(data.kind==='progress'&&data.status==='progress')onStatus('Downloading private speech model… '+Math.round(data.progress??0)+'%');if(data.kind==='transcribing')onStatus('Transcribing your speech locally…');if(data.kind==='error')fail(Error(data.message));if(data.kind==='result'){session.finished=true;if(data.text)onText(data.text);else onError('No speech recognized. Try again.');finish()}}
    worker.postMessage({audio,language},[audio.buffer])
   }catch(e){fail(e)}
  }
  recorder.start();onStatus('Recording privately. Tap stop when finished (30 seconds max).');timer=setTimeout(()=>session.stop(),30000)
 }).catch(fail)
 return session
}
