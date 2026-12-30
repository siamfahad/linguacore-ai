import {createEngine} from './engine.mjs'
let engine,busy=false,device
self.onmessage=async({data})=>{
 if(busy){self.postMessage({id:data.id,type:'error',message:'Engine busy.'});return}
 busy=true
 try{
  if(!engine||device!==data.device){await engine?.dispose();device=data.device;engine=createEngine({device,progress:p=>self.postMessage({type:'progress',id:data.id,...p})})}
  const result=await engine.translate(data.request)
  self.postMessage({id:data.id,type:'result',result})
 }catch(e){self.postMessage({id:data.id,type:'error',message:e?.message??String(e)})}finally{busy=false}
}
