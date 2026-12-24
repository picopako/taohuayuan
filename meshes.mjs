// Preparation of the original meshes for a headset. Runs once, before upload.
export function readCutouts(items,material,textures){
  const view=new DataView(textures),alpha=[]
  for(let at=0;at<textures.byteLength;at+=8+view.getUint32(at,true))alpha.push(view.getUint32(at+4,true))
  const clear=new Uint8Array(material.length/4)
  for(let i=0;i<clear.length;i++){
    const kind=Math.round(material[4*i+2]),map=material[4*i+3]
    clear[i]=kind!==1&&kind!==4&&kind!==19&&!(map>0&&alpha[map-1])
  }
  for(const o of items){
    const words=new Uint16Array(o.vertices.buffer,o.vertices.byteOffset,o.n*10)
    o.cut=false
    for(let i=3;i<words.length;i+=10)if(!clear[words[i]]){o.cut=true;break}
  }
}

// The film's ground and far hills are single meshes of up to 184,000 triangles.
// Sort them into square plots, so plots behind the wearer can be skipped and
// distant ones drawn coarsely. Vertices shared by two plots, or by two
// materials, are never moved. No gap can open between a fine and a coarse plot.
export function splitGround(o){
  if(o.morph||o.ids.length>1||o.ranges[2].len<60000||o.ranges[0]!==o.ranges[2]||(o.kind!==3&&o.kind!==9))return
  const Index=o.long?Uint32Array:Uint16Array,{at,len}=o.ranges[2]
  const src=new Index(o.indices.buffer,o.indices.byteOffset+at,len)
  const v=new Uint16Array(o.vertices.buffer,o.vertices.byteOffset,o.n*10)
  const width=[65535*o.extent[0],65535*o.extent[1]]
  const plot=Math.max(o.kind===3?160:9,Math.max(...width)/10),cell=o.kind===3?14:.62
  const across=Math.ceil(width[0]/plot)+1
  const X=i=>v[10*i]*o.extent[0],Y=i=>v[10*i+1]*o.extent[1],Z=i=>v[10*i+2]*o.extent[2]
  const plots=new Map(),owner=new Int32Array(o.n).fill(-1)
  for(let i=0;i<len;i+=3){
    const x=(X(src[i])+X(src[i+1])+X(src[i+2]))/3,y=(Y(src[i])+Y(src[i+1])+Y(src[i+2]))/3
    const key=Math.floor(x/plot)+across*Math.floor(y/plot)
    let list=plots.get(key)
    if(!list)plots.set(key,list=[])
    for(let j=0;j<3;j++){
      const k=src[i+j]
      list.push(k)
      owner[k]=owner[k]===-1||owner[k]===key?key:-2
    }
  }
  // Open rims and seams between duplicated vertices must stay where they are.
  const places=new Map()
  for(let i=0;i<o.n;i++){
    const at=v[10*i]+65536*(v[10*i+1]+65536*v[10*i+2]),first=places.get(at)
    if(first===undefined)places.set(at,i)
    else owner[i]=owner[first]=-2
  }
  const cells=new Map(),remap=new Uint32Array(o.n)
  for(let i=0;i<o.n;i++){
    remap[i]=i
    if(owner[i]<0)continue
    const key=[owner[i],v[10*i+3],Math.round(X(i)/cell),Math.round(Y(i)/cell),Math.round(Z(i)/cell)].join()
    const first=cells.get(key)
    if(first===undefined)cells.set(key,i)
    else remap[i]=first
  }
  const fine=new Index(len),coarse=new Index(len),parts=[]
  let a=0,b=0
  const base=o.indices.byteLength,bytes=Index.BYTES_PER_ELEMENT
  for(const list of plots.values()){
    const part={fine:{at:at+a*bytes,len:list.length},coarse:{at:base+b*bytes,len:0}}
    const low=[1e9,1e9,1e9],high=[-1e9,-1e9,-1e9],from=b
    fine.set(list,a);a+=list.length
    for(let i=0;i<list.length;i+=3){
      const t=[remap[list[i]],remap[list[i+1]],remap[list[i+2]]]
      for(let j=0;j<3;j++){
        const k=list[i+j]
        ;[X(k),Y(k),Z(k)].forEach((c,d)=>{low[d]=Math.min(low[d],c);high[d]=Math.max(high[d],c)})
      }
      if(t[0]!==t[1]&&t[1]!==t[2]&&t[0]!==t[2]){coarse.set(t,b);b+=3}
    }
    part.coarse.len=b-from
    ;['x','y','z'].forEach((c,d)=>part[c]=o.offset[d]+(low[d]+high[d])/2)
    part.r=Math.hypot(...high.map((h,d)=>h-low[d]))/2
    parts.push(part)
  }
  src.set(fine)
  const all=new Uint8Array(base+b*bytes)
  all.set(o.indices);all.set(new Uint8Array(coarse.buffer,0,b*bytes),base)
  o.indices=all;o.parts=parts
}
