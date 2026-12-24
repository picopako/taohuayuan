import {readTracks} from './wuling/tracks.js?v=5'
import {openWind} from './wuling/brush.js?v=5'

// Everything that moves in one 24 Hz film tick, computed away from the eyes'
// render loop: instance matrices, morphed vertices and what is near enough to
// see. A tick is always delivered whole. Hands and sleeves can never come from
// two different moments.
export const LAST=5952

// Wind in the plants, and the drifting petals of the live colour styles.
export function vegetation(w,m,t){
  const {rest:r,breeze:q,breezeInt:b,petal:f,fields}=w
  const {sin,cos}=Math
  for(let i=0;i<q.length;i+=4){
    const k=b[i]*12,p=q[i+2],v=q[i+3],a=q[i+1]
    const g=a*(.68*sin(p+t*1.72)+.32*cos(v+t*3.22)+.19*sin(t*5+.8*p))
    const e=-.38*g+.1862*a*sin(2.47*t+.37*v-p)
    const sx=sin(e),cx=cos(e),sy=sin(g),cy=cos(g)
    for(let j=k;j<k+9;j+=3){
      const z=r[j+1]*sx+r[j+2]*cx
      m[j]=r[j]*cy+z*sy
      m[j+1]=r[j+1]*cx-r[j+2]*sx
      m[j+2]=-r[j]*sy+z*cy
    }
  }
  for(let j=0;j<fields[1];j++){
    const k=6+j*7,i=(fields[0]+j)*12
    const a=f[k+2]+f[k+3]*t,h=a-Math.floor(a),tilt=f[k+4]+f[k+5]*t
    const wave=t*1.3+f[k+1]*.255
    const r=Math.max(.00001,f[k+6]*Math.min(1,32*Math.min(h,1-h)))
    const y=sin(tilt),x=sin(y),z=sin(wave),X=cos(y),Y=cos(tilt),Z=cos(wave)
    m[i]=r*Y*Z;m[i+1]=r*Y*z;m[i+2]=-r*y
    m[i+3]=r*(Z*y*x-X*z);m[i+4]=r*(z*y*x+X*Z);m[i+5]=r*Y*x
    m[i+6]=r*(Z*y*X+z*x);m[i+7]=r*(z*y*X-Z*x);m[i+8]=r*Y*X
    m[i+9]=f[2]+f[k]+z+y*.119+h*1.42;m[i+10]=f[3]+f[k+1]+h*.89;m[i+11]=f[4]+(1-h)*f[5]
  }
}

// The authored camera of a tick, and the regions of the film it can see.
export function shotAt(v,tick){
  const eye=[v[0],v[1],v[2]],l=Math.hypot(v[4],v[5],v[6]),focus=v[7]
  const aim=[0,1,2].map(i=>eye[i]+v[4+i]/l*focus)
  const paddy=tick>=2694&&tick<2858
  const [x,y]=eye
  return {eye,aim,focus,plane:paddy?.119:y>65?-.13:0,
    overWater:paddy||x>-70&&(y<46||y>=62&&y<112&&(y<103||aim[1]<104||x<-5)),
    span:Math.max(2.2,Math.min(85,focus*1.388+1.54))}
}

// List what could be seen by turning round on the spot. The view frustum is
// applied later, at head rate, against the spheres kept here.
function survey(out,items,m,s,sun,pass,view){
  const shadow=pass===1,mirror=pass===2
  const {eye,plane}=s
  const [ex,ey,ez]=eye
  const south=ey<54&&ex>-80,interior=ex<-80
  const screen=view.focal*view.detail*(shadow?.42:mirror?.41:1)
  const least=shadow?view.least*1.6:mirror?view.least*1.5:view.least
  const clip=shadow?s.span*2.1:mirror?68:140
  // The sun map is a box around the subject.
  const h=Math.hypot(sun[0],sun[1])||1e-6
  const ax=-sun[1]/h,ay=sun[0]/h
  const bx=-sun[2]*ay,by=sun[2]*ax,bz=sun[0]*ay-sun[1]*ax
  const {list,spheres}=out
  let n=out.count
  for(let index=0;index<items.length;index++){
    const o=items[index],{kind,ids,x,y,z,r,parts}=o
    const water=kind===2
    if(water&&pass)continue
    if(water&&!s.overWater)continue
    if(shadow&&(kind===3||kind===19||r>86&&kind===9))continue
    if(kind===3&&interior||interior&&kind===19)continue
    if(kind===9&&r>86&&(south&&y>90&&!mirror||!south&&y<0||interior||mirror))continue
    if(mirror&&kind===18&&plane<=0)continue
    let used=false
    for(let j=0;j<ids.length;j++){
      const k=ids[j]*12
      if(m[k+11]<-200)continue
      const scale=Math.sqrt(Math.max(m[k]**2+m[k+1]**2+m[k+2]**2,m[k+3]**2+m[k+4]**2+m[k+5]**2,m[k+6]**2+m[k+7]**2+m[k+8]**2))
      if(r*scale<.0001)continue
      if(!water){
        const X=m[k]*x+m[k+3]*y+m[k+6]*z+m[k+9],reach=r*scale
        const Y=m[k+1]*x+m[k+4]*y+m[k+7]*z+m[k+10]
        if(interior&&X-reach>-75||!interior&&X+reach<-80&&Y>85&&Y<148&&reach<14)continue
        if(kind!==19&&kind!==3&&(south?Y-reach>64:Y+reach<38))continue
      }
      for(let part=0;part<(parts?.length??1);part++){
        const c=parts?parts[part]:o
        const X=m[k]*c.x+m[k+3]*c.y+m[k+6]*c.z+m[k+9]
        const Y=m[k+1]*c.x+m[k+4]*c.y+m[k+7]*c.z+m[k+10]
        const Z=m[k+2]*c.x+m[k+5]*c.y+m[k+8]*c.z+m[k+11]
        const radius=c.r*scale
        if(mirror&&Z+radius<plane)continue
        const d=Math.sqrt((X-ex)**2+(Y-ey)**2+(Z-ez)**2)
        const px=screen*radius/Math.max(.014,d)
        const important=o.morph||kind>=22||kind===5
        // Never lose a hand, a face or a held thing before its sleeve.
        if(px<(important?Math.min(.9,least):least)&&!water)continue
        if(d-radius>(mirror&&(kind===1||kind===7)&&view.detail>=1?105:clip)&&kind!==3&&kind!==19&&!parts)continue
        if(mirror&&kind===4&&d>35+radius)continue
        if(kind===19&&d>view.reeds+radius)continue
        if(kind===18&&d>18+radius)continue
        if(kind===4&&d>(radius<2?view.grass:52)+3*radius)continue
        if(shadow){
          if(kind===4&&d>Math.min(13,s.focus+6)+radius)continue
          const p=X-s.aim[0],q=Y-s.aim[1],u=Z-s.aim[2],reach=s.span+radius
          if(Math.abs(p*ax+q*ay)>reach||Math.abs(p*bx+q*by+u*bz)>reach)continue
        }
        const foliage=kind===1&&r>2&&ids.length>3
        const shown=px*(kind===5?2.6:important?1.51:kind===4?.73:foliage?.76:1)
        const lod=c.coarse?(d-radius<view.ground?0:1):
          shadow||mirror?(shown>210?1:2):o.hair&&shown>40||shown>(important?150:view.fine)?0:shown>(important?44:view.medium)?1:2
        if(n>=out.size)return out.count=n
        const a=4*n
        list[a]=index;list[a+1]=part;list[a+2]=ids[j];list[a+3]=lod
        spheres[a]=X;spheres[a+1]=Y;spheres[a+2]=Z;spheres[a+3]=radius
        n++;used=true
      }
    }
    if(used&&o.morph)out.moving.add(o.id)
  }
  out.count=n
}

export function openMotion(data){
  const {raw,items,ink,buffer}=data
  const tracks=readTracks(buffer,true)
  const m=raw.rest.slice(),wind=ink?openWind(raw):null
  const cuts=raw.cuts,normals=new Map()
  const sizes=new Map(items.filter(o=>o.morph).map(o=>[o.id,o.n]))
  const pool=new Map(),snapshots=[]
  const size=Math.ceil(m.length/12*1.6)
  function recycle(s){
    for(const [id,shape] of s.shapes)pool.get(id)?.push(shape)??pool.set(id,[shape])
    snapshots.push(s)
  }
  return {
    buffer,recycle,
    sample(tick,view){
      const v=raw.cam.slice((tick-1)*32,tick*32)
      tracks.animate(tick,m)
      if(wind)wind(v,tick/24,m)
      else vegetation(raw,m,tick/24)
      const s=snapshots.pop()??{m:new Float32Array(m.length),list:new Int32Array(4*size),spheres:new Float32Array(4*size),size}
      s.tick=tick;s.m.set(m)
      const shot=shotAt(v,tick)
      s.count=0;s.moving=new Set();s.passes=[]
      for(const pass of [0,1,2]){
        const from=s.count
        if((pass!==2||shot.overWater)&&(pass!==1||view.shadows))survey(s,items,m,shot,v.subarray(16,19),pass,view)
        s.passes.push([from,s.count])
      }
      s.shapes=new Map()
      for(const id of s.moving){
        const n=sizes.get(id)
        const shape=pool.get(id)?.pop()??{positions:new Float32Array(3*n),normals:new Int8Array(4*n)}
        let full=normals.get(id)
        if(!full)normals.set(id,full=new Float32Array(3*n))
        tracks.deform(tick,id,shape.positions,full)
        const to=shape.normals
        for(let i=0,a=0,b=0;i<n;i++,a+=3,b+=4){
          to[b]=127*full[a];to[b+1]=127*full[a+1];to[b+2]=127*full[a+2]
        }
        s.shapes.set(id,shape)
      }
      delete s.moving
      s.last=tick>=LAST||cuts.has(tick+1)
      return s
    }
  }
}
export function buffersOf(s){
  const all=[s.m.buffer,s.list.buffer,s.spheres.buffer]
  for(const {positions,normals} of s.shapes.values())all.push(positions.buffer,normals.buffer)
  return all
}

// Keep a few whole ticks ready ahead of the story clock. If the headset falls
// behind, hold the last complete tick. Never show a half-updated figure.
const AHEAD=3
export function openStory(world,source,view){
  const raw=world.raw,ink=!!world.conduct
  const items=world.items.map(({id,kind,tag,morph,n,ids,x,y,z,r,parts})=>
    ({id,kind,morph,n,ids,x,y,z,r,parts,hair:kind===25||!!(tag&1)}))
  const data={ink,items,buffer:source.tracks,raw:{rest:raw.rest,cam:raw.cam,cuts:raw.cuts,
    breeze:raw.breeze,breezeInt:raw.breezeInt,petal:raw.petal,fields:raw.fields}}
  const ready=new Map(),inflight=new Set()
  let worker,local,era=0,shown=null,closing,spent=0,before=1
  const status={mode:'starting',held:0,cost:0}
  function start(){local=openMotion(data);status.mode='local'}
  function receive(s,age){
    if(age===era)ready.set(s.tick,s)
    else give(s)
  }
  function give(s){
    if(worker)worker.postMessage({recycle:s},buffersOf(s))
    else local?.recycle(s)
  }
  if(window.Worker){
    try{
      worker=new Worker(new URL('./motion-worker.mjs?v=5',import.meta.url),{type:'module'})
      const opening=worker
      worker.onerror=e=>{
        // Before 'ready' the film data has not left this thread.
        console.warn('motion worker',e.message)
        if(status.mode==='starting'){opening.terminate();worker=null;start()}
        else status.error=e.message||'worker'
      }
      worker.onmessage=({data:e})=>{
        if(e.ready){
          if(closing){opening.terminate();closing();return}
          status.mode='worker'
          opening.postMessage({open:data},[data.buffer])
        }else if(e.snapshot){
          inflight.delete(e.era+':'+e.snapshot.tick)
          status.cost=e.cost
          receive(e.snapshot,e.era)
        }else if(e.buffer){
          opening.terminate()
          source.keepTracks(e.buffer)
          closing?.()
        }
      }
    }catch(e){console.warn('motion worker',e);worker=null;start()}
  }else start()
  function ask(tick){
    if(tick>LAST||ready.has(tick)||inflight.has(era+':'+tick))return
    if(status.mode==='local'){
      if(spent++)return
      const t=performance.now()
      receive(local.sample(tick,view),era)
      status.cost=performance.now()-t
    }else if(status.mode==='worker'&&inflight.size<2){
      inflight.add(era+':'+tick)
      worker.postMessage({tick,view,era})
    }
  }
  return {
    status,view,
    // Returns the pair of ticks around the requested moment and the exact
    // film time they represent. Null until the first tick has arrived.
    at(seconds){
      const target=Math.max(1,Math.min(LAST,seconds*24+1)),f=Math.floor(target)
      spent=0
      if(target<before-.01||target>before+12){
        // A seek. Drop ticks prepared for the old place in the story.
        era++
        for(const [k,s] of ready)if(s!==shown?.a&&s!==shown?.b){ready.delete(k);give(s)}
      }
      before=target
      // A slow thread aims at the tick it can still reach in time.
      const lead=Math.min(6,Math.floor(status.cost/42))
      for(let k=f+lead;k<f+lead+AHEAD;k++)ask(k)
      let a=ready.get(f)
      // Late: move on to the newest whole tick, if it belongs to this story.
      if(!a)for(const [k,s] of ready)if(k<f&&f-k<12&&(!a||k>a.tick)&&(!shown||k>shown.a.tick||shown.a.tick>f))a=s
      if(a){
        const b=a.tick<f||a.last?null:ready.get(f+1)
        shown={a,b,t:b?target-f:0,target}
        if(a.tick<f||!b&&!a.last&&target>f)status.held++
        for(const [k,s] of ready)if((k<a.tick||k>f+lead+AHEAD)&&s!==a&&s!==b){ready.delete(k);give(s)}
      }else if(shown)status.held++
      if(shown)shown.seconds=(shown.a.tick-1+shown.t)/24
      return shown
    },
    // Hand the film data back before the flat page animates again.
    close(){
      ready.clear();shown=null;era++
      if(status.mode==='worker'&&!status.error)return new Promise(done=>{closing=done;worker.postMessage({close:true})})
      if(status.mode==='starting'&&worker){worker.terminate()}
      local=null
      return Promise.resolve()
    }
  }
}
