import {openStory} from './motion.mjs?v=5'
import {layoutVertex} from './wuling/world.js?v=5'
import {tiers} from './quality.mjs?v=5'

// The renderer of the immersive edition. Both eyes share one visible set, one
// sun map and one reflection. Live colour and rain are drawn straight into the
// headset's multisampled layer. Ink needs neighbouring depths for its outlines,
// so it goes through one half-float plate per eye.

// Replace text that must exist, so a change upstream cannot go unnoticed.
const swap=(text,pairs)=>pairs.reduce((s,[from,to])=>{
  if(!s.includes(from))throw Error('着色器片段已改变 · '+from.slice(0,50))
  return s.replace(from,()=>to)
},text)
const TABLE=1<<16,ROW=512,MARGIN=.17,TURN=.08

export function openStage(kit,source,tierName){
  const {g,world,style}=kit,ink=style==='ink',rain=style==='rain'
  const tier=tiers[tierName],{lean}=tier
  const story=openStory(world,source,{...tier.view,focal:600,shadows:true})

  // One draw call serves both eyes. Every second instance goes to the right
  // eye, and a clip plane keeps it out of the left one. Headsets without that
  // extension draw the list once per eye.
  const pair=!!g.getExtension('WEBGL_clip_cull_distance')
  const CLIP=0x3000

  // ---- programs
  const vert=swap(kit.vert,[
    ['uniform mat4 vp;','uniform mat4 vps[2];\nuniform vec3 eyes[2];\nuniform vec4 lane[2];\nuniform int copies;\nflat out vec3 eye;\n'],
    ['int id=int(origin.w)+gl_InstanceID;','int side=copies==2?gl_InstanceID&1:0;\n  int id=int(origin.w)+gl_InstanceID/copies;'],
    ['gl_Position=vp*vec4(P,1.);',`eye=eyes[side];
  vec4 at=vps[side]*vec4(P,1.);
  ${pair?'gl_ClipDistance[0]=copies==2?at.w-at.x:1.;gl_ClipDistance[1]=copies==2?at.w+at.x:1.;':''}
  gl_Position=vec4(at.x*lane[side].x+at.w*lane[side].y,at.yzw);`],
    ['in vec3 moved;\n','in vec3 moved0;\n'],
    ['in vec3 flex;\n','in vec4 flex0;\nlayout(location=6) in vec3 moved1;\nlayout(location=7) in vec4 flex1;\nuniform float blend;\n'],
    ['stepSize.w>.5?moved:','stepSize.w>.5?mix(moved0,moved1,blend):'],
    ['stepSize.w>.5?flex:','stepSize.w>.5?mix(flex0.xyz,flex1.xyz,blend):']
  ])
  const quick=s=>!lean?s:swap(s,[
    // One hardware-filtered tap still gives a soft 2x2 edge.
    ['  vec2 delta=vec2(.61/2048.,.29/2048.);\n  return .25*(texture(shadows,q+vec3(delta,0.))+texture(shadows,q-vec3(delta,0.))+\n              texture(shadows,q+vec3(delta.y,-delta.x,0.))+texture(shadows,q-vec3(delta.y,-delta.x,0.)));',
     '  return texture(shadows,q);'],
    ['fbm(pos.xy*.016+vec2(.005,-.002)*time)','noise2(pos.xy*.021+vec2(.005,-.002)*time)'],
    ['float g = fbm(ray.xy*.057+vec2(.036,-.023)*time);','float g = noise2(ray.xy*.07+vec2(.036,-.023)*time);']
  ])
  const shared=(s,flat)=>swap(quick(s),[
    ['uniform vec3 eye;',flat?'flat in vec3 eye;':'uniform vec3 eye;'],
    ['/*XR*/','uniform float exposure,focal;\nuniform vec4 lens;\nfloat grainless(vec2 p){return (fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))))-.5)/255.;}\n']
  ])
  const make=(v,f)=>kit.program(g,v,'/*XR*/'+f,s=>shared(s,v===vert),
    v===vert&&pair?'#extension GL_ANGLE_clip_cull_distance : require\n':'')
  // How much of the bed shows through the water. The water pass blends with
  // this, so neither the colour nor the depth of the picture is copied.
  const bed=`
    float under=plane-P.z;
    float clear=1.;
    if(river>.5&&under>0.){
      float a=abs(normalize(P-eye).z);
      float deep=min(4.,under*max(1.,.37/max(.02,a)));
      clear=${ink?.88:.92}*exp(-${ink?'2.73':'2.'}*deep);
      // Water takes red first. The blend itself has only one strength.
      ${ink?'':'frag.rgb*=vec3(.72,.92,.981)*exp(-vec3(.75,-.12,-.3)*min(1.5,deep));'}
    }`
  const finishDirect=`
    vec3 c=frag.rgb;
    ${rain?'if(weather.x>.008)c=showers(c,normalize(P-eye),length(P-eye),lens,focal*36./lens.x);':''}
    frag=vec4(studioGrade(c,0.,exposure,0.)+grainless(gl_FragCoord.xy),clear);`
  function paint(solid){
    let s=swap(kit.paint,[['void main(){','uniform float river;\nvoid scene(){']])
    if(solid)s=swap(s,[['  if(pass==2&&P.z<plane)discard;\n',''],
      ['  if((k==1||k==19||k==4)&&discardBloom(uv))discard;\n',''],['      if(tex.a<.38)discard;\n','']])
    if(lean)s=swap(s,[
      ['      vec3 w=pow(abs(n),vec3(6.));w/=max(.0001,w.x+w.y+w.z);','      vec3 a=abs(n);'],
      ['c*=w.x*texture(maps,vec3(v.y,-v.z,index)).rgb+\n         w.y*texture(maps,vec3(v.x,-v.z,index)).rgb+\n         w.z*texture(maps,vec3(v.x,-v.y,index)).rgb;',
       'c*=texture(maps,vec3(a.z>max(a.x,a.y)?v.xy*vec2(1.,-1.):a.x>a.y?v.yz*vec2(1.,-1.):v.xz*vec2(1.,-1.),index)).rgb;'],
      ['smoothstep(.54,.72,fbm(shadowXY*.043))','smoothstep(.54,.72,noise2(shadowXY*.06))']
    ])
    // The mirror keeps linear light. The eyes are graded as they are drawn.
    return s+`void main(){scene();if(pass==2)return;${bed}${ink?
      'if(clear<1.)frag.a=clear;':finishDirect}}`
  }
  const lit=make(vert,paint(false)),solid=make(vert,paint(true))
  const sun=make(vert,kit.shadow),sunSolid=make(vert,'void main(){}')
  const dome=make(kit.screen,swap(kit.sky,[
    ['frag=vec4(sky(normalize(pos.xyz/pos.w-eye)),1.);',
     `vec3 ray=normalize(pos.xyz/pos.w-eye);vec3 c=sky(ray);
      ${ink?'frag=vec4(c,1.);':`if(pass==2){frag=vec4(c,1.);return;}
      ${rain?'if(weather.x>.008)c=showers(c,ray,1000.,lens,focal*36./lens.x);':''}
      frag=vec4(studioGrade(c,0.,exposure,0.)+grainless(gl_FragCoord.xy),1.);`}`],
    ['uniform mat4 inv;','uniform mat4 inv;uniform int pass;']]))
  const river=make(vert,swap(kit.water,[
    ['uniform sampler2D reflection,baseMap,underneath;','uniform sampler2D reflection;uniform mat4 projector;'],
    ['  vec2 uv=gl_FragCoord.xy/resolution;','  vec4 shown=projector*vec4(P,1.);\n  vec2 uv=.5+.5*shown.xy/max(.001,shown.w);'],
    ['  vec2 refr=clamp(uv-delta*.39,.001,.999);\n  float here=distanceZ(gl_FragCoord.z),back=distanceZ(texture(underneath,refr).r);\n  if(back<here){refr=uv;back=distanceZ(texture(underneath,uv).r);}\n  float depth=clamp((back-here)*max(.37,angle),0.,4.);\n  vec3 stone=texture(baseMap,refr).rgb;\n',''],
    ['vec2(-slope.x,slope.y)*vec2(.19,.36)','vec2(-slope.x,slope.y)*vec2(.11,.18)'],
    ['stone,refl,depth,','vec3(0.),refl,4.,'],
    ...lean?[['vec3 flow=currentAt(P,boat);',`vec2 q=P.xy;
      vec2 wave=.018*sin(q*vec2(9.6,14.)+time*vec2(4.,-3.)+sin(q.yx*3.1))+.013*sin(q.yx*vec2(23.,32.)+time*vec2(6.,4.));
      float wake=abs(abs(q.x-boat.x)-.32*(boat.y-q.y));
      vec3 flow=vec3(wave,(1.-smoothstep(.01,.09,wake))*(1.-smoothstep(0.,4.,length(q-boat.xy)))*.35);`]]:[],
    ['  frag=vec4(haze(rgb,P,d,length(eye-P)),INK?.36:1.);',`  rgb=haze(rgb,P,d,length(eye-P));
      ${ink?'frag=vec4(rgb,.36);':`${rain?'if(weather.x>.008)rgb=showers(rgb,d,length(eye-P),lens,focal*36./lens.x);':''}
      frag=vec4(studioGrade(rgb,0.,exposure,0.)+grainless(gl_FragCoord.xy),1.);`}`]
  ]))
  // The film's print has 12 taps and four texture reads in each. In a headset
  // the wearer focuses, so there is no lens blur to gather. Outlines keep an
  // angular width. The paper is a sheet around the seat with an even grain, at
  // the same place for both eyes. It was a stack of screen rows before.
  const print=ink?kit.program(g,kit.screen,`/*XR*/
    uniform sampler2D plate,zmap;
    uniform mat3 seat;
    uniform vec4 tangent;
    uniform vec2 texel;
    uniform vec4 part;
    in vec2 st;
    out vec4 frag;
    float depthAt(vec2 v){return distanceZ(texture(zmap,part.xy+clamp(st*part.zw+v*texel,.5*texel,part.zw-.5*texel)).r);}
    void main(){
      float z=depthAt(vec2(0.));
      vec4 src=texture(plate,part.xy+st*part.zw);
      float soften=.42+.5*(1.-src.a),edge=0.,ao=0.,weight=1.6;
      vec3 c=src.rgb*weight;
      float line=clamp(focal*.0017,.95,2.4),zone=clamp(.12*z,.008,.25);
      for(int k=0;k<4;k++){
        float a=float(k)*1.5708+.6;
        vec2 v=vec2(cos(a),sin(a));
        c+=texture(plate,part.xy+clamp(st*part.zw+v*soften*texel,.5*texel,part.zw-.5*texel)).rgb;weight+=1.;
        edge+=2.*smoothstep(.028,.154,(depthAt(v*line)-z)/z);
        float dd=z-depthAt(v.yx*focal*.0085);
        ao+=3.*smoothstep(zone*.06,zone*.36,dd)*(1.-smoothstep(zone,zone*3.,dd));
        if(k<2)edge+=2.*smoothstep(.028,.154,(depthAt(vec2(v.x-v.y,v.x+v.y)*(k==0?.42:-.42)*line)-z)/z);
      }
      vec3 d=normalize(seat*vec3(mix(tangent.xy,tangent.zw,st),-1.));
      vec3 a=abs(d);
      vec2 face=a.z>max(a.x,a.y)?d.xy/a.z:a.x>a.y?d.zy/a.x+7.:d.xz/a.y+13.;
      vec3 ink=inkPrint(c/weight,face*230.,d.xy*6.1+d.zz*vec2(3.7,5.2),ao,edge,z,src.a,0.);
      frag=vec4(ink+grainless(gl_FragCoord.xy),1.);
    }`,s=>swap(shared(s,false),[['vec2 q, float occlusion','vec2 q, vec2 cloud, float occlusion'],['fbm(.017*q)','fbm(cloud)']])):null
  const all=[lit,solid,sun,sunSolid,dome,river,print].filter(Boolean)

  // ---- buffers
  const table=g.createTexture()
  g.bindTexture(g.TEXTURE_2D,table)
  g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,3*ROW,TABLE/ROW)
  for(const side of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,side,g.NEAREST)
  const ids=new Int32Array(TABLE),values=new Float32Array(TABLE*12)
  const items=world.items
  const figures=new Map()
  for(const o of items){
    if(!o.morph)continue
    // Two complete poses live on the GPU. The vertex shader moves between
    // them, so motion is as smooth as the headset while uploads stay at 24 Hz.
    const vao=g.createVertexArray(),buffers=[],ticks=[-1,-1]
    g.bindVertexArray(vao)
    g.bindBuffer(g.ARRAY_BUFFER,o.source[0]);layoutVertex(g)
    for(let k=0;k<2;k++){
      for(const [at,n,type,size] of [[4,3,g.FLOAT,12],[5,4,g.BYTE,4]]){
        const b=g.createBuffer()
        g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,o.n*size,g.DYNAMIC_DRAW)
        g.enableVertexAttribArray(at+2*k);g.vertexAttribPointer(at+2*k,n,type,type===g.BYTE,size,0)
        buffers.push(b)
      }
    }
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,o.source[1])
    figures.set(o.id,{vao,buffers,ticks})
  }
  g.bindVertexArray(null)
  const shade=kit.target(g,tier.shadow,tier.shadow,true,false)
  const mirror=kit.target(g,lean?640:1024,lean?560:896,false,kit.hdr)
  let plate
  const own=world.m
  const projector=world.vp.clone(),reflected=world.vp.clone()
  const stats={story:story.status,tier:tierName,refreshes:0}

  // ---- one visible set for both eyes
  let groups=[[],[],[],[]],counts=[0,0,0,0],starts=[0,0,0,0],seen=null
  const front=[0,0,0],from=[0,0,0]
  let shadowTick=-1,mirrorTick=-1,mirrorMoved=true,shadowLight=world.light.clone(),shadowSpan=1
  const planes=new Float32Array(16)
  function lookFrom(xr,flip){
    // The union of both lenses, wider by more than the head can turn before
    // the next refresh. Nothing is missing at the edge of a fast turn.
    const {rotation:r,tangents:t}=xr
    let i=0
    for(const [axis,limit,sign] of [[0,t[0],-1],[0,t[2],1],[1,t[1],-1],[1,t[3],1]]){
      const a=Math.min(1.48,Math.atan(limit*sign)+MARGIN),c=Math.cos(a)*-sign,s=Math.sin(a)
      for(let k=0;k<3;k++)planes[i+k]=c*r[axis][k]-s*r[2][k]
      if(flip)planes[i+2]*=-1
      i+=4
    }
  }
  const slack=.35
  function select(s,pass,wantWater,eye){
    // Entries stay grouped by mesh, so equal levels of detail are contiguous
    // after one bucket pass.
    const [a,b]=s.passes[pass],{list,spheres}=s,draws=[]
    const slot=wantWater?1:pass===0?0:pass===2?2:3
    let cursor=starts[slot]
    const ex=eye[0],ey=eye[1],ez=eye[2]
    for(let i=a;i<b;){
      const item=list[4*i],part=list[4*i+1],o=items[item]
      let end=i+1
      while(end<b&&list[4*end]===item&&list[4*end+1]===part)end++
      if((o.kind===2)===wantWater){
        for(let lod=0;lod<3;lod++){
          const first=cursor
          let near=Infinity
          for(let j=i;j<end;j++){
            const k=4*j
            if(list[k+3]!==lod)continue
            const x=spheres[k]-ex,y=spheres[k+1]-ey,z=spheres[k+2]-ez,r=spheres[k+3]+slack
            if(pass!==1&&(planes[0]*x+planes[1]*y+planes[2]*z<-r||planes[4]*x+planes[5]*y+planes[6]*z<-r||
              planes[8]*x+planes[9]*y+planes[10]*z<-r||planes[12]*x+planes[13]*y+planes[14]*z<-r))continue
            if(cursor>=TABLE)break
            ids[cursor++]=list[k+2]
            near=Math.min(near,Math.hypot(x,y,z)-r)
          }
          if(cursor===first)continue
          const range=o.parts?(lod?o.parts[part].coarse:o.parts[part].fine):o.ranges[lod]
          if(range.len)draws.push({o,count:cursor-first,first,range,near})
        }
      }
      i=end
    }
    counts[slot]=cursor-starts[slot]
    // Solid things first, near to far. Leaves and the sky fill what is left.
    draws.sort((p,q)=>p.o.cut-q.o.cut||p.near-q.near)
    groups[slot]=draws
    return Math.ceil(cursor/ROW)*ROW
  }
  function refresh(s,xr,eye){
    lookFrom(xr,false)
    starts[0]=0
    let next=select(s,0,false,eye)
    starts[1]=next;next=select(s,0,true,eye)
    starts[2]=next
    lookFrom(xr,true)
    next=select(s,2,false,[eye[0],eye[1],2*world.plane-eye[2]])
    starts[3]=next;select(s,1,false,eye)
    stats.refreshes++
  }
  function pose(slot,a,b,t){
    // The exact pose of this instant, for the visible instances alone.
    const start=starts[slot],count=counts[slot]
    if(!count)return
    const m=a.m,n=b?.m
    for(let i=start,j=start*12,end=start+count;i<end;i++){
      const k=12*ids[i]
      if(n&&t>0)for(let c=0;c<12;c++,j++)values[j]=m[k+c]+(n[k+c]-m[k+c])*t
      else for(let c=0;c<12;c++)values[j++]=m[k+c]
    }
    const row=start/ROW,rows=Math.ceil(count/ROW)
    g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,table)
    g.texSubImage2D(g.TEXTURE_2D,0,0,row,3*ROW,rows,g.RGBA,g.FLOAT,values,12*ROW*row)
  }
  function dress(list,a,b,t){
    for(const {o} of list){
      if(!o.morph)continue
      const figure=figures.get(o.id)
      for(const s of t>0?[a,b]:[a]){
        const slot=s.tick&1
        if(figure.ticks[slot]===s.tick)continue
        const shape=s.shapes.get(o.id)
        if(!shape)continue
        g.bindBuffer(g.ARRAY_BUFFER,figure.buffers[2*slot]);g.bufferSubData(g.ARRAY_BUFFER,0,shape.positions)
        g.bindBuffer(g.ARRAY_BUFFER,figure.buffers[2*slot+1]);g.bufferSubData(g.ARRAY_BUFFER,0,shape.normals)
        figure.ticks[slot]=s.tick
      }
    }
  }

  // ---- drawing
  let matrixBlend=0,wetness=0,focal=600
  let eyes=null
  function use(p,pass,vp){
    const {v}=world,bind=kit.bind
    g.useProgram(p.id)
    bind(0,world.material,p.materials);bind(1,table,p.matrices)
    bind(2,kit.atlas,p.maps,g.TEXTURE_2D_ARRAY)
    // The sun map cannot be read while it is being drawn.
    if(pass!==1)bind(3,shade.depth,p.shadows)
    g.uniformMatrix4fv(p.shadowMatrix,false,shadowLight.elements)
    g.uniform1f(p.time,world.time)
    g.uniform4fv(p.weather,world.weather);g.uniform4fv(p.soles,world.soles)
    g.uniform1f(p.eps,2*shadowSpan/shade.w)
    g.uniform1f(p.plane,world.plane);g.uniform1i(p.pass,pass)
    g.uniform2fv(p.zrange,world.depth)
    // Two eyes for the picture, a single point of view for sun and mirror.
    const e=pass===2?world.mirrorEye:world.eye
    g.uniform1i(p.copies,vp?1:2)
    if(vp){
      g.uniform3f(p.eye,e.x,e.y,e.z);g.uniform3f(p.eyes,e.x,e.y,e.z)
      g.uniformMatrix4fv(p.vps,false,vp.elements);g.uniform4f(p.lane,1,0,0,0)
    }else{
      g.uniform3fv(p.eyes,eyes.places);g.uniformMatrix4fv(p.vps,false,eyes.matrices)
      g.uniform4fv(p.lane,eyes.lanes)
    }
    g.uniform4fv(p.sun,v,16,4);g.uniform4fv(p.light,v,20,4)
    g.uniform4f(p.lens,v[3],world.focus,v[11],v[15])
    g.uniform1f(p.exposure,v[15]);g.uniform1f(p.focal,focal)
    g.uniform1f(p.river,wetness);g.uniform1f(p.blend,matrixBlend)
  }
  function draw(list,open,closed,pass,vp){
    let p=null
    const copies=vp?1:2
    for(const {o,count,first,range} of list){
      const next=o.cut||pass===2?open:closed
      if(p!==next)use(p=next,pass,vp)
      g.bindVertexArray(o.morph?figures.get(o.id).vao:o.vao)
      g.uniform4f(p.origin,...o.offset,first)
      g.uniform4f(p.stepSize,...o.extent,+o.morph)
      g.drawElementsInstanced(g.TRIANGLES,range.len,o.type,range.at,count*copies)
      world.batches++;world.faces+=range.len/3*count*copies
    }
    g.bindVertexArray(null)
  }
  function drawSky(pass,vp){
    use(dome,pass,vp)
    g.uniformMatrix4fv(dome.inv,false,vp.clone().invert().elements)
    g.depthMask(false);g.drawArrays(g.TRIANGLES,0,3);g.depthMask(true)
  }
  function open(t){
    g.bindFramebuffer(g.FRAMEBUFFER,t.fb);g.viewport(0,0,t.w,t.h)
    g.clear(g.DEPTH_BUFFER_BIT|g.COLOR_BUFFER_BIT)
  }
  function drawWater(vp){
    if(!groups[1].length)return
    use(river,0,vp)
    kit.bind(4,mirror.color,river.reflection)
    g.uniformMatrix4fv(river.projector,false,projector.elements)
    g.uniform4fv(river.boat,world.v,28,4);g.uniform4fv(river.taps,world.waves)
    g.enable(g.BLEND)
    g.blendFuncSeparate(g.ONE_MINUS_DST_ALPHA,g.DST_ALPHA,g.ONE,g.ZERO)
    const copies=vp?1:2
    for(const {o,count,first,range} of groups[1]){
      g.bindVertexArray(o.vao)
      g.uniform4f(river.origin,...o.offset,first);g.uniform4f(river.stepSize,...o.extent,0)
      g.drawElementsInstanced(g.TRIANGLES,range.len,o.type,range.at,count*copies)
      world.batches++;world.faces+=range.len/3*count*copies
    }
    g.bindVertexArray(null);g.disable(g.BLEND)
  }
  function drawEyes(xr,lanes){
    const {views}=xr,both=pair&&views.length===2&&lanes.every(l=>l[1]===lanes[0][1]&&l[2]===lanes[0][2]&&l[3]===lanes[0][3])
    // 'Lanes' are the eyes' rectangles, in the plate for ink, else in the layer.
    if(both){
      const x=Math.min(lanes[0][0],lanes[1][0]),w=Math.max(lanes[0][0],lanes[1][0])+lanes[0][2]-x
      eyes={places:[],matrices:[],lanes:[]}
      views.forEach((view,i)=>{
        xr.project(world,view)
        eyes.places.push(...world.eye.toArray());eyes.matrices.push(...world.vp.elements)
        eyes.lanes.push(lanes[i][2]/w,(2*(lanes[i][0]-x)+lanes[i][2])/w-1,0,0)
      })
      g.viewport(x,lanes[0][1],w,lanes[0][3])
      g.enable(CLIP);g.enable(CLIP+1)
      draw(groups[0],lit,solid,0,null);drawWater(null)
      g.disable(CLIP);g.disable(CLIP+1)
    }
    views.forEach((view,i)=>{
      xr.project(world,view)
      g.viewport(...lanes[i])
      if(!both){draw(groups[0],lit,solid,0,world.vp);drawWater(world.vp)}
      drawSky(0,world.vp)
    })
  }
  function printInk(xr,lanes){
    g.bindFramebuffer(g.FRAMEBUFFER,xr.framebuffer)
    g.disable(g.DEPTH_TEST)
    xr.views.forEach((view,i)=>{
      const v=view.viewport,[x,,w,h]=lanes[i]
      xr.project(world,view)
      g.viewport(v.x,v.y,v.z,v.w)
      use(print,0,world.vp)
      kit.bind(4,plate.color,print.plate);kit.bind(5,plate.depth,print.zmap)
      g.uniformMatrix3fv(print.seat,false,view.seat);g.uniform4fv(print.tangent,view.tangent)
      g.uniform2f(print.texel,1/plate.w,1/plate.h)
      g.uniform4f(print.part,x/plate.w,0,w/plate.w,h/plate.h)
      g.drawArrays(g.TRIANGLES,0,3)
    })
    g.enable(g.DEPTH_TEST)
  }
  // Update from the story clock. Everything drawn this frame, the film camera
  // included, belongs to the moment 'at' returns.
  function frame(seconds,xr){
    const now=story.at(seconds)
    if(!now){
      g.bindFramebuffer(g.FRAMEBUFFER,xr.framebuffer);g.clearColor(.09,.12,.11,1)
      g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.clearColor(0,0,0,0)
      return {faces:0,calls:0,waiting:true}
    }
    const {a,b,t}=now
    world.m=a.m
    world.update(now.seconds,1,{x:0,y:0,yaw:0,pitch:0,zoom:1,detail:tier.view.detail,story:true})
    if(b&&t>0)for(let i=0;i<Math.min(4,world.footprints.length);i++){
      const k=world.footprints[i]*12+9
      for(let c=0;c<3;c++)world.soles[4*i+c]+=(b.m[k+c]-a.m[k+c])*t
    }
    matrixBlend=a.tick&1?1-t:t
    wetness=+world.overWater
    g.disable(g.CULL_FACE);g.disable(g.BLEND);g.disable(g.SCISSOR_TEST)
    g.depthMask(true);g.colorMask(true,true,true,true);g.clearColor(0,0,0,0)
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
    g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL)
    xr.prepare(world)
    const r=xr.look(world),eye=r.eye
    const forward=r.rotation[2],moved=Math.hypot(eye[0]-from[0],eye[1]-from[1],eye[2]-from[2])
    // Compare the shot as well as the tick. A cut may join neighbouring ticks.
    const stale=!seen||seen!==a&&(a.tick-seen.tick>5||a.tick<seen.tick||world.raw.cuts.has(a.tick)||cutBetween(seen.tick,a.tick))
    const turned=forward[0]*front[0]+forward[1]*front[1]+forward[2]*front[2]<Math.cos(TURN)
    if(stale||turned||moved>.25){
      seen=a;for(let i=0;i<3;i++){from[i]=eye[i];front[i]=forward[i]}
      refresh(a,r,eye)
      mirrorMoved=true
      if(stale)shadowTick=-1
    }
    dress(groups[0],a,b,t);dress(groups[2],a,b,t);dress(groups[3],a,b,t)
    pose(0,a,b,t)
    world.batches=0;world.faces=0
    // A new sun map or reflection per film tick is enough. The low tier
    // alternates them, so no single headset frame has to pay for both.
    const due=(last,phase)=>last<0||a.tick!==last&&(tier.every===1||(a.tick&1)===phase||Math.abs(a.tick-last)>1)
    if(due(shadowTick,0)){
      shadowTick=a.tick
      shadowLight=world.light.clone();shadowSpan=world.span
      pose(3,a,b,t);open(shade)
      draw(groups[3],sun,sunSolid,1,shadowLight)
    }
    if(groups[1].length){
      pose(1,a,b,t)
      if(mirrorMoved||due(mirrorTick,1)){
        mirrorTick=a.tick;mirrorMoved=false
        r.wide(world,projector,reflected)
        pose(2,a,b,t);open(mirror)
        draw(groups[2],lit,lit,2,reflected)
        drawSky(2,reflected)
      }
    }
    let lanes=xr.views.map(({viewport:v})=>[v.x,v.y,v.z,v.w])
    focal=xr.views[0].focal
    if(ink){
      const w=xr.width,h=xr.height,n=lanes.length
      if(!plate||plate.w<w*n||plate.h<h){plate?.free();plate=kit.target(g,w*n,h,false,kit.hdr)}
      lanes=lanes.map((_,i)=>[i*w,0,w,h])
    }
    g.bindFramebuffer(g.FRAMEBUFFER,ink?plate.fb:xr.framebuffer)
    g.clear(g.DEPTH_BUFFER_BIT|g.COLOR_BUFFER_BIT)
    drawEyes(xr,lanes)
    if(ink)printInk(xr,lanes)
    return {faces:world.faces,calls:world.batches,tick:world.tick,held:story.status.held,cost:story.status.cost}
  }
  const cutBetween=(p,q)=>{for(let k=p+1;k<=q;k++)if(world.raw.cuts.has(k))return true;return false}
  return {
    frame,stats,story,groups:()=>groups,
    // A smaller picture alone does not relieve a headset short of vertices.
    // Give up distant leaves and grass as well. Figures keep their detail.
    thin(level){
      const {view}=tier,k=1+.45*level
      Object.assign(story.view,{least:view.least*k,medium:view.medium*k,grass:view.grass/k,ground:view.ground/k})
    },
    async close(){
      const waiting=story.close()
      world.m=own
      for(const p of all)g.deleteProgram(p.id)
      for(const {vao,buffers} of figures.values()){g.deleteVertexArray(vao);buffers.forEach(b=>g.deleteBuffer(b))}
      g.deleteTexture(table);shade.free();mirror.free();plate?.free()
      await waiting
    }
  }
}
