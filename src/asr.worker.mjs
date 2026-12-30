import {pipeline,env} from '@huggingface/transformers'
env.allowLocalModels=false;env.useBrowserCache=true
if(env.backends.onnx.wasm)env.backends.onnx.wasm.numThreads=1
let recognizer
const languages={en:'english',ru:'russian',uk:'ukrainian',pl:'polish',es:'spanish',fr:'french'}
self.onmessage=async({data})=>{
 try{
  recognizer??=pipeline('automatic-speech-recognition','Xenova/whisper-tiny',{revision:'5332fcc35e32a33b86612b9a57a89be7906102b1',device:'wasm',dtype:'q8',progress_callback:p=>self.postMessage({kind:'progress',status:p.status,progress:p.progress})}).catch(e=>{recognizer=null;throw e})
  const model=await recognizer
  self.postMessage({kind:'transcribing'})
  const r=await model(data.audio,{language:languages[data.language],task:'transcribe',max_new_tokens:128,do_sample:false})
  self.postMessage({kind:'result',text:r.text?.trim()??''})
 }catch(e){self.postMessage({kind:'error',message:e?.message??String(e)})}
}
