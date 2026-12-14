import {shapeFrame} from './wuling/tracks.js?v=4'

// Only the deformation basis and the current poses cross the worker boundary.
let faces
self.onmessage=({data})=>{
  if(data.faces){faces=data.faces;return}
  const {tick,parts}=data
  const buffers=[]
  for(const [id,positions,normals] of parts){
    shapeFrame(faces.get(id),tick-1,positions,normals)
    buffers.push(positions.buffer,normals.buffer)
  }
  self.postMessage({tick,parts},buffers)
}
