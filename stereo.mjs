import * as T from './vendor/three.module.js'
import {installXR} from './pico.mjs?v=5'
import {chooseTier,governor,tiers} from './quality.mjs?v=5'

const up=new T.Vector3(0,0,1)
const headline={real:'武陵春',ink:'墨渡',rain:'听雨'}
const themes={
  real:['#162d27','#f5ac9c','#fff1d9'],
  ink:['#233633','#c0cdaf','#fbf6e3'], rain:['#122833','#f2bb80','#ebf7f6']
}

// The original world has Z up. XR has Y up and looks down -Z.
// Use the authored centre of the shot once and transform each physical eye
// independently, including the projection's asymmetric optical centre.
export function stereoViews() {
  const origin=new T.Vector3(), head=new T.Vector3(), centre=new T.Vector3()
  const back=new T.Vector3(), right=new T.Vector3(), top=new T.Vector3()
  const basis=new T.Matrix4(), orient=new T.Matrix4(), reflect=new T.Matrix4()
  const camera=new T.Matrix4(), proj=new T.Matrix4()
  let yaw=0
  return {
    anchor(transform){
      origin.copy(transform.position)
      head.set(0,0,-1).applyQuaternion(transform.orientation)
      yaw=Math.atan2(-head.x,-head.z)
    },
    prepare(world){
      centre.copy(world.eye)
      back.subVectors(centre,world.aim).normalize()
      right.crossVectors(up,back).normalize()
      top.crossVectors(back,right)
      basis.makeBasis(right,top,back).multiply(orient.makeRotationY(this.turn-yaw))
      reflect.makeScale(1,1,-1).setPosition(0,0,2*world.plane)
    },
    project(world,view){
      camera.fromArray(view.transform.matrix)
      camera.elements[12]-=origin.x
      camera.elements[13]-=origin.y
      camera.elements[14]-=origin.z
      camera.premultiply(basis)
      world.eye.setFromMatrixPosition(camera).add(centre)
      camera.setPosition(world.eye)
      proj.fromArray(view.projectionMatrix)
      // Preserve the runtime's asymmetric lens, but use the film's finite
      // clip range for depth reconstruction, even on infinite-far runtimes.
      const [near,far]=world.depth
      proj.elements[10]=-(far+near)/(far-near)
      proj.elements[14]=-2*near*far/(far-near)
      world.vp.multiplyMatrices(proj,camera.invert())
      world.mirror.multiplyMatrices(world.vp,reflect)
      world.mirrorEye.copy(world.eye).applyMatrix4(reflect)
    },
    // One viewpoint between the eyes, wide enough for either lens. Sets each
    // eye's focal length in pixels and its place in the room as well.
    look(world){
      const {views}=this,middle=new T.Vector3(),axes=[0,1,2].map(()=>new T.Vector3())
      const tangents=[Infinity,Infinity,-Infinity,-Infinity]
      for(const view of views){
        const p=view.projectionMatrix
        view.tangent=[(p[8]-1)/p[0],(p[9]-1)/p[5],(p[8]+1)/p[0],(p[9]+1)/p[5]]
        view.focal=p[0]*this.width/2
        const [l,b,r,t]=view.tangent
        tangents[0]=Math.min(tangents[0],l);tangents[1]=Math.min(tangents[1],b)
        tangents[2]=Math.max(tangents[2],r);tangents[3]=Math.max(tangents[3],t)
        const m=view.transform.matrix
        view.seat=[m[0],m[1],m[2],m[4],m[5],m[6],m[8],m[9],m[10]]
        camera.fromArray(m)
        camera.elements[12]-=origin.x;camera.elements[13]-=origin.y;camera.elements[14]-=origin.z
        camera.premultiply(basis)
        middle.add(head.setFromMatrixPosition(camera).add(centre))
        axes.forEach((axis,i)=>axis.add(head.setFromMatrixColumn(camera,i)))
      }
      middle.divideScalar(views.length)
      axes.forEach(axis=>axis.normalize())
      return {eye:middle.toArray(),rotation:axes.map(axis=>axis.toArray()),tangents,
        // The shared reflection covers a little more than both lenses do.
        wide(world,projector,reflected){
          const [near,far]=world.depth
          const [l,b,r,t]=tangents.map(x=>near*Math.tan(Math.atan(x)+Math.sign(x)*.15))
          proj.makePerspective(l,r,t,b,near,far)
          camera.makeBasis(...axes).setPosition(middle)
          projector.multiplyMatrices(proj,camera.invert())
          reflected.multiplyMatrices(projector,reflect)
          world.eye.copy(middle);world.mirrorEye.copy(middle).applyMatrix4(reflect)
        }}
    }
  }
}

export function installTour(engine,ui){
  const gl=engine.gl
  // Three copies the page context's settings to the headset layer. The page
  // needs no smoothing, but anything drawn straight into the layer does.
  const settings=gl.getContextAttributes.bind(gl)
  gl.getContextAttributes=()=>({...settings(),antialias:ui.style!=='ink'})
  const renderer=new T.WebGLRenderer({canvas:gl.canvas,context:gl,antialias:false})
  renderer.setSize(gl.canvas.width,gl.canvas.height,false)
  const scene=new T.Scene(), base=new T.PerspectiveCamera(60,1,.045,1720)
  const stereo=stereoViews(), audio=ui.audio
  let pinch=false, stepHeld=false, lastInk=-1
  function skip(delta){
    const i=ui.sections.findLastIndex(([time])=>time<=audio.currentTime+.02)
    const next=Math.max(0,Math.min(ui.sections.length-1,i+delta))
    ui.seek(ui.sections[next][0])
  }
  const info=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER))
  const tierName=()=>chooseTier(ui.level(),navigator.userAgent,gpu)
  const pace=governor()
  let stage=null,lastFrame=0,lastTime=0,thinned=0
  const vr=installXR(T,renderer,scene,base,{
    title:headline[ui.style]+' · 桃花源记|Peach Blossom Spring',
    colors:themes[ui.style], sides:10, resolution:()=>tiers[tierName()].scale, foveation:()=>tiers[tierName()].foveation,
    controllerHint:'侧键播放或暂停 · 扳机确认 · 左摇杆选段|Grip to play · Trigger to select · Stick to skip',
    hint:'右捏播放或暂停 · 左捏下一段|Pinch R to play · L for next',
    actions:[['上一段|Previous',()=>skip(-1)],['播放 / 暂停|Play / pause',ui.toggle],['下一段|Next',()=>skip(1)]],
    anchor:stereo.anchor,
    enter(session){
      ui.onEnter()
      lastInk=-1;pinch=stepHeld=false;lastFrame=thinned=0
      pace.start(session.frameRate)
      engine.openXR(tierName()).then(opened=>{if(vr.active)stage=opened;else engine.releaseXR()})
        .catch(error=>{console.error(error);session.end()})
    },
    leave(){
      stage=null
      const closed=engine.releaseXR()
      renderer.resetState()
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      closed.then(()=>{if(!vr.active&&!vr.disposed)ui.onExit()})
    },
    input(v){
      if((v.rightPinch||v.grip)&&!pinch)ui.toggle()
      if(v.pressed)skip(1)
      if(Math.abs(v.steer)>.7&&!stepHeld)skip(Math.sign(v.steer))
      stepHeld=Math.abs(v.steer)>.4
      pinch=v.rightPinch||v.grip
    }
  })

  // Keep the calligraphy at a readable depth and off the control panel.
  // Update only the glyph band at 8 Hz. Its pose still tracks every frame.
  const band=document.createElement('canvas')
  const ctx=band.getContext('2d')
  const letters=new T.CanvasTexture(band)
  letters.colorSpace=T.SRGBColorSpace
  letters.generateMipmaps=false
  letters.minFilter=T.LinearFilter
  const inkSurface=document.createElement('canvas')
  inkSurface.width=896;inkSurface.height=504
  const ink=window.WulingInk(inkSurface)
  const caption=new T.Mesh(new T.PlaneGeometry(2.35,1),new T.MeshBasicMaterial({
    map:letters,transparent:true,depthTest:false,depthWrite:false,toneMapped:false
  }))
  caption.frustumCulled=false
  caption.renderOrder=-1
  scene.add(caption)
  function subtitle(pose,t){
    caption.visible=ui.subtitles()&&!vr.menu
    if(!caption.visible)return
    if(lastInk!==Math.floor(t*8)){
      ink.draw(t)
      const {width,height}=inkSurface
      const rows=Math.ceil(height*(height>width?.32:.25))
      if(band.width!==width||band.height!==rows){band.width=width;band.height=rows}
      ctx.clearRect(0,0,width,rows)
      ctx.drawImage(inkSurface,0,height-rows,width,rows,0,0,width,rows)
      letters.needsUpdate=true
      lastInk=Math.floor(t*8)
    }
    caption.scale.y=2.35*band.height/band.width
    caption.quaternion.copy(pose.orientation)
    caption.position.set(0,-.54,-1.55).applyQuaternion(caption.quaternion).add(pose.position)
  }
  const check=new URLSearchParams(location.search).has('check')
  const stats={frames:0}
  if(check)window.tourStats=stats
  renderer.xr.setAnimationLoop((now,frame)=>{
    if(!vr.begin(now,frame))return
    const pose=frame.getViewerPose(renderer.xr.getReferenceSpace())
    const cameras=renderer.xr.getCamera().cameras
    const t=audio.currentTime
    // Pauses, cuts and seeks are not the steady load the governor watches.
    pace.sample(now-lastFrame,!stage||vr.menu||audio.paused||Math.abs(t-lastTime)>.3)
    lastFrame=now;lastTime=t
    for(const view of pose.views)view.requestViewportScale?.(pace.size)
    if(stage&&thinned!==pace.level)stage.thin(thinned=pace.level)
    // Without that part of WebXR, ink can still shrink its own plate.
    const scale=pose.views[0].requestViewportScale||ui.style!=='ink'?1:pace.size
    if(pace.level===1&&!pose.views[0].requestViewportScale)renderer.xr.setFoveation(1)
    stereo.width=Math.max(16,Math.round(cameras[0].viewport.z*scale))
    stereo.height=Math.max(16,Math.round(cameras[0].viewport.w*scale))
    stereo.views=pose.views.map((view,i)=>({projectionMatrix:view.projectionMatrix,
      transform:view.transform,viewport:cameras[i].viewport}))
    stereo.turn=vr.turn
    stereo.framebuffer=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
    // Both views share the simulation. Rebind Three's target before drawing UI.
    const result=stage?.frame(t,stereo)
    if(!result){gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}
    renderer.resetState()
    subtitle(pose.transform,t)
    vr.draw()
    if(check)Object.assign(stats,result,{frames:stats.frames+1,views:pose.views.length,
      menu:vr.menu,source:vr.source,time:t,glError:stats.glError||(stats.frames%90===0?gl.getError():0),width:stereo.width,height:stereo.height,size:pace.size,tier:tierName(),waiting:!!result?.waiting||!result})
  })
  vr.dispose=()=>{
    vr.disposed=true
    vr.entry.remove()
    renderer.xr.setAnimationLoop(null)
    engine.releaseXR()
    renderer.dispose()
  }
  return vr
}
