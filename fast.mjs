// The original terrain has only one index range, even for distant hills.
// Collapse neighbouring vertices of the same material into cells. Keep
// the original vertex buffer and all three original index ranges untouched.
export function terrainLOD(o){
  if(o.morph||o.ranges[2].len<150000||(o.kind!==3&&o.kind!==9))return
  const Index=o.long?Uint32Array:Uint16Array
  const src=new Index(o.indices.buffer,o.indices.byteOffset+o.ranges[2].at,o.ranges[2].len)
  const v=new Uint16Array(o.vertices.buffer,o.vertices.byteOffset,o.n*10)
  const cell=o.kind===3 ? 18 : o.long ? .92 : .58
  const cells=new Map(),remap=new Index(o.n)
  for(let i=0;i<o.n;i++){
    const offset=i*10
    const x=Math.round(v[offset]*o.extent[0]/cell)
    const y=Math.round(v[offset+1]*o.extent[1]/cell)
    const z=Math.round(v[offset+2]*o.extent[2]/(o.kind===3?22:.24))
    const key=((v[offset+3]*1024+z)*1024+y)*1024+x
    if(!cells.has(key))cells.set(key,i)
    remap[i]=cells.get(key)
  }
  const result=new Index(src.length)
  let n=0
  for(let i=0;i<src.length;i+=3){
    const a=remap[src[i]],b=remap[src[i+1]],c=remap[src[i+2]]
    if(a===b||b===c||a===c)continue
    result[n++]=a;result[n++]=b;result[n++]=c
  }
  const extra=new Uint8Array(result.buffer,0,n*Index.BYTES_PER_ELEMENT)
  const merged=new Uint8Array(o.indices.byteLength+extra.length)
  o.mobileRange={at:o.indices.byteLength,len:n}
  merged.set(o.indices);merged.set(extra,o.indices.byteLength)
  o.indices=merged
}

function faceAnimator(world){
  const faces=new Map(),pool=new Map(),meshes=new Map()
  for(const o of world.items){
    if(!o.morph||o.kind!==5||o.n<8000)continue
    const shape=world.tracks.shapes.get(o.id)
    if(!shape)continue
    const local={}
    for(const [key,value] of Object.entries(shape)){
      local[key]=ArrayBuffer.isView(value)?value.slice():value
    }
    faces.set(o.id,local)
    meshes.set(o.id,o)
    pool.set(o.id,[o.id,new Float32Array(o.n*3),new Float32Array(o.n*3)])
  }
  let worker,pending=false,ready
  if(faces.size&&window.Worker){
    try{
      worker=new Worker(new URL('./face-worker.mjs?v=4',import.meta.url),{type:'module'})
      worker.onerror=()=>{worker?.terminate();worker=null}
      worker.onmessage=({data})=>{ready=data;pending=false}
      worker.postMessage({faces})
    }catch{worker=null}
  }
  return {
    dispose(){worker?.terminate()},
    sample(groups,tick){
      if(!worker)return
      if(ready){
        for(const part of ready.parts){
          const o=meshes.get(part[0])
          pool.set(o.id,part)
          if(ready.tick<=tick&&tick-ready.tick<4&&o.stamp!==ready.tick){
            world.uploadShape(o,part[1],part[2])
            o.stamp=ready.tick
          }
        }
        ready=null
      }
      if(pending)return
      const parts=[],buffers=[]
      for(const {o} of groups){
        if(!pool.has(o.id)||o.stamp===tick)continue
        const part=pool.get(o.id)
        pool.delete(o.id)
        parts.push(part);buffers.push(part[1].buffer,part[2].buffer)
      }
      if(parts.length){pending=true;worker.postMessage({tick,parts},buffers)}
    },
    live(o,tick){return worker&&faces.has(o.id)&&o.stamp>=0&&Math.abs(o.stamp-tick)<5}
  }
}

// Mobile stereo path. Build one conservative visible set for both eyes.
// Keep the mesh transforms live between visibility updates.
export function mobileRenderer(g,world,program,vert,screen,paint,bind,use,target){
  const grade=`
    uniform float exposure;
    vec3 grade(vec3 c){
      vec3 v=max(c*exposure,vec3(.0));
      if(QICHUN)return studioGrade(c,0.,log2(exposure),0.);
      return sqrt(clamp(v*(1.65*v+.039)/(v*(1.74*v+.69)+.132),0.,1.));
    }
  `
  const lit=program(g,vert,grade+paint.slice(0,paint.indexOf('void main()'))+`
    void main(){
      if(pass==2&&P.z<plane)discard;
      int k=int(layer.z+.5);
      bool leaf=k==1||k==4||k==19;
      if(leaf&&discardBloom(uv))discard;
      vec3 c=albedo;
      vec3 n=normalize(N),d=normalize(P-eye);
      n=faceforward(n,d,n);
      if(layer.w>0.){
        vec2 st=vec2(uv.x,1.-uv.y);
        if(layer.y<0.){
          vec3 a=abs(n),p=P*(-layer.y);
          st=a.z>max(a.x,a.y)?p.xy:(a.x>a.y?p.yz:p.xz);
          st.y=-st.y;
        }
        vec4 tex=texture(maps,vec3(st,layer.w-1.));
        if(tex.a<.38)discard;
        c*=tex.rgb;
      }
      if(k==3)c=vec3(.052,.089,.044);
      if(k==4)c*=.72;
      if(k==1)c*=c.r>c.g*1.12?vec3(.99,.77,.85):vec3(.82,.84,.77);
      float nd=dot(n,sun.xyz);
      float diffuse=leaf?.072+.69*max(nd,0.)+.46*max(-nd,0.):max(nd,0.);
      vec3 indirect=mix(vec3(.237,.196,.144),vec3(.67,.789,.941),.5+.5*n.z)*light.w;
      float distanceToEye=length(P-eye);
      vec3 lighting=indirect*(leaf?.81:.87)+light.rgb*(sun.w*.26*diffuse);
      if(P.y>38.&&P.y<66.&&abs(P.x)<6.&&P.z<8.)lighting*=.43;
      if(P.x< -65.||P.y>38.&&P.y<66.||P.y>108.)lighting+=interior(n);
      if(k==5){
        // Broad, warm fill on skin and a soft highlight across the cheeks.
        float wrap=sat((nd+.4)/1.4);
        vec3 key=normalize(vec3(.49,-.63,.58));
        vec3 viewDir=-d;
        float rim=pow(1.-sat(dot(n,viewDir)),3.);
        vec3 diffuseSkin=indirect+light.rgb*sun.w*.21*wrap;
        diffuseSkin+=light.w*vec3(.24,.162,.119)*(.36+.64*sat(dot(n,key)));
        lighting=mix(lighting,diffuseSkin,.72);
        c*=vec3(1.025,1.012,.994);
        c+=vec3(.049,.029,.021)*rim;
        c+=vec3(.032,.025,.021)*pow(sat(dot(n,normalize(key+viewDir))),27.);
      }
      if(k==6&&layer.x<.35){
        float catchlight=pow(sat(dot(n,normalize(vec3(-.35,-.46,.82)-d))),92.);
        c+=vec3(.79,.86,.91)*catchlight;
      }
      if(k==25||k==23)c+=vec3(.58,.61,.64)*pow(sat(dot(n,normalize(vec3(-.45,-.6,.74)-d))),112.);
      c*=lighting+max(0.,layer.y);
      vec3 air=vec3(.423,.678,.99)*light.w;
      c=mix(c,air,1.-exp(-.007*max(0.,distanceToEye-9.)));
      frag=vec4(grade(c),1.);
    }
  `)
  const sky=program(g,screen,grade+`
    in vec2 st;out vec4 frag;uniform mat4 inv;
    void main(){
      vec4 p=inv*vec4(st*2.-1.,.7,1.);
      frag=vec4(grade(sky(normalize(p.xyz/p.w-eye))),1.);
    }`)
  const river=program(g,vert,grade+`
    in vec3 P;out vec4 frag;uniform vec4 boat;
    uniform sampler2D reflection;
    uniform mat4 projector;
    void main(){
      vec3 d=normalize(P-eye);
      vec2 q=P.xy;
      vec2 slope=.018*sin(q*vec2(9.6,14.)+time*vec2(4.,-3.)+sin(q.yx*3.1))+
        .013*sin(q.yx*vec2(23.,32.)+time*vec2(6.,4.));
      float wake=abs(abs(q.x-boat.x)-.32*(boat.y-q.y));
      float foam=(1.-smoothstep(.01,.09,wake))*(1.-smoothstep(0.,4.,length(q-boat.xy)));
      vec3 flow=vec3(slope,foam);
      vec3 n=normalize(vec3(-flow.xy,1.));
      float a=sat(dot(-d,n));
      vec3 water=vec3(.025,.179,.214)*light.w;
      vec3 reflected=mix(vec3(.15,.21,.19),vec3(.42,.68,.99),smoothstep(.05,.58,reflect(d,n).z))*light.w;
      vec4 projected=projector*vec4(P,1.);
      vec2 st=.5+.5*projected.xy/max(.001,projected.w)+slope*vec2(.29,.46);
      vec3 bank=texture(reflection,clamp(st,.002,.998)).rgb;
      float edge=max(abs(st.x-.5),abs(st.y-.5));
      vec3 c=mix(water,reflected,.09+.72*pow(1.-a,4.));
      c+=light.rgb*sun.w*pow(sat(dot(reflect(d,n),sun.xyz)),700.);
      vec3 surface=grade(c+flow.z*.35);
      float fresnel=.29+.66*pow(1.-a,3.);
      frag=vec4(mix(surface,bank,fresnel*(1.-smoothstep(.42,.5,edge))),1.);
    }`)
  const animator=faceAnimator(world)
  const ids=new Int32Array(world.capacity)
  const {mtx,m}=world
  const front=world.eye.clone(),lastDirection=front.clone(),origin=front.clone()
  let groups,water,then=-1,faces=0,lastTick=-1,reflectionDirty=true
  function collect(xr){
    const view=xr.views[0]
    front.set(0,0,-1).applyQuaternion(view.transform.orientation)
    const cut=lastTick!==world.tick&&world.raw.cuts.has(world.tick)
    const refresh=!groups||cut||origin.distanceTo(world.eye)>.86||front.dot(lastDirection)<.988||
      Math.abs(world.time-then)>.29||xr.turn!==xr.lastTurn||world.overWater!==!!water
    if(refresh){
      reflectionDirty=true
      origin.copy(world.eye);lastDirection.copy(front);then=world.time;xr.lastTurn=xr.turn
      // Allow for asymmetric optics, IPD and head movement until the next cull.
      const a=world.vp.elements
      for(let i=0;i<16;i+=4){a[i]*=.76;a[i+1]*=.82}
      world.stream=ids
      const main=world.gather(0)
      groups=main.draws
      water=null
      if(world.overWater){
        world.stream=ids.subarray(main.cursor/12)
        water=world.gather(0,true).draws
        for(const x of water)x.first+=main.cursor/12
      }
      world.stream=null
      faces=world.faces
    }
    animator.sample(groups,world.tick)
    if(!refresh&&lastTick===world.tick)return
    lastTick=world.tick
    let count=0
    for(const list of [groups,water]){
      if(!list)continue
      for(const b of list){
        const o=b.o
        if(o.morph&&o.stamp!==world.tick&&!animator.live(o,world.tick)){
          const close=world.focus<5&&b.range!==o.ranges[2]
          const interval=close?1:o.kind===5?12:4
          if(o.stamp>=0&&Math.floor((o.stamp+o.id)/interval)===Math.floor((world.tick+o.id)/interval)){
            count+=b.count
            continue
          }
          world.tracks.deform(world.tick,o.id,o.arrays[0],o.arrays[1])
          world.uploadShape(o);o.stamp=world.tick
        }
        count+=b.count
      }
    }
    for(let i=0,j=0;i<count;i++){
      const start=ids[i]
      for(let k=0;k<12;k++)mtx[j++]=m[start+k]
    }
    g.activeTexture(g.TEXTURE1)
    g.bindTexture(g.TEXTURE_2D,world.table)
    g.texSubImage2D(g.TEXTURE_2D,0,0,0,1536,Math.ceil(count/512),g.RGBA,g.FLOAT,mtx)

  }
  const mirror=target(g,416,384,false,false)
  const projector=world.vp.clone(),reflectedVP=world.vp.clone()
  let lastReflection=-Infinity
  function setup(p,pass=0){
    use(p,pass)
    g.uniform1f(p.exposure,2**world.v[15])
    g.uniformMatrix4fv(p.vp,false,(pass===2?reflectedVP:world.vp).elements)
  }
  function draw(p,list,pass=0){
    setup(p,pass)
    if(p===river){
      bind(4,mirror.color,p.reflection)
      g.uniformMatrix4fv(p.projector,false,projector.elements)
      g.uniform4fv(p.boat,world.v,28,4)
    }
    for(const {o,count,first,range} of list){
      g.bindVertexArray(o.vao)
      g.uniform4f(p.origin,...o.offset,first)
      g.uniform4f(p.stepSize,...o.extent,+o.morph)
      g.drawElementsInstanced(g.TRIANGLES,range.len,o.type,range.at,count)
    }
    g.bindVertexArray(null)
  }
  const render=xr=>{
    xr.prepare(world)
    xr.project(world,xr.views[0])
    collect(xr)
    world.faces=faces*xr.views.length
    world.batches=(groups.length+(water?.length||0)+1)*xr.views.length
    // Project a shared low-resolution reflection into each eye. Only
    // reflection updates are decimated. Geometry and water are drawn every frame.
    if(water&&(reflectionDirty||Math.abs(world.time-lastReflection)>.13)){
      xr.project(world,xr.views[0])
      projector.copy(world.vp)
      reflectedVP.copy(world.mirror)
      g.bindFramebuffer(g.FRAMEBUFFER,mirror.fb)
      g.viewport(0,0,mirror.w,mirror.h)
      g.clear(g.DEPTH_BUFFER_BIT|g.COLOR_BUFFER_BIT)
      draw(lit,groups,2)
      world.faces+=faces;world.batches+=groups.length+1
      setup(sky,2)
      g.uniformMatrix4fv(sky.inv,false,reflectedVP.clone().invert().elements)
      g.drawArrays(g.TRIANGLES,0,3)
      reflectionDirty=false;lastReflection=world.time
    }
    g.bindFramebuffer(g.FRAMEBUFFER,xr.framebuffer)
    g.clear(g.DEPTH_BUFFER_BIT|g.COLOR_BUFFER_BIT)
    for(const view of xr.views){
      xr.project(world,view)
      const v=view.viewport
      g.viewport(v.x,v.y,v.z,v.w)
      draw(lit,groups)
      if(water)draw(river,water)
      setup(sky)
      g.uniformMatrix4fv(sky.inv,false,world.vp.clone().invert().elements)
      g.drawArrays(g.TRIANGLES,0,3)
    }
  }
  render.dispose=()=>{
    animator.dispose()
    mirror.free()
    for(const shader of [lit,sky,river])g.deleteProgram(shader.id)
  }
  return render
}
