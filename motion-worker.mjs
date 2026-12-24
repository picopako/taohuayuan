import {openMotion,buffersOf} from './motion.mjs?v=5'

let motion
self.onmessage=({data})=>{
  if(data.open)motion=openMotion(data.open)
  else if(data.recycle)motion.recycle(data.recycle)
  else if(data.close){
    const {buffer}=motion
    self.postMessage({buffer},[buffer])
  }else{
    const start=performance.now()
    const snapshot=motion.sample(data.tick,data.view)
    self.postMessage({snapshot,era:data.era,cost:performance.now()-start},buffersOf(snapshot))
  }
}
self.postMessage({ready:true})
