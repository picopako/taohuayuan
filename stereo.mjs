import * as T from './vendor/three.module.js'
import {installXR} from './pico.mjs?v=3'

const up=new T.Vector3(0,0,1)
const headline={real:'武陵春',petal:'绮春',ink:'墨渡',rain:'听雨'}
const themes={
  real:['#162d27','#f5ac9c','#fff1d9'], petal:['#45212a','#ffae9d','#fff5df'],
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
    }
  }
}

export function installTour(engine,ui){
  const gl=engine.gl
  const renderer=new T.WebGLRenderer({canvas:gl.canvas,context:gl,antialias:false})
  renderer.setSize(gl.canvas.width,gl.canvas.height,false)
  const scene=new T.Scene(), base=new T.PerspectiveCamera(60,1,.045,1720)
  const stereo=stereoViews(), audio=ui.audio
  const control={x:0,y:0,yaw:0,pitch:0,zoom:1}
  let pinch=false, stepHeld=false, lastInk=-1
  function skip(delta){
    const i=ui.sections.findLastIndex(([time])=>time<=audio.currentTime+.02)
    const next=Math.max(0,Math.min(ui.sections.length-1,i+delta))
    ui.seek(ui.sections[next][0])
  }
  const vr=installXR(T,renderer,scene,base,{
    title:headline[ui.style]+' · 桃花源记|Peach Blossom Spring',
    colors:themes[ui.style], sides:10, resolution:.72,
    controllerHint:'侧键播放或暂停 · 扳机确认 · 左摇杆选段|Grip to play · Trigger to select · Stick to skip',
    hint:'右捏播放或暂停 · 左捏下一段|Pinch R to play · L for next',
    actions:[['上一段|Previous',()=>skip(-1)],['播放 / 暂停|Play / pause',ui.toggle],['下一段|Next',()=>skip(1)]],
    anchor:stereo.anchor,
    enter(){ui.onEnter();stereo.shadowTime=-1;lastInk=-1;pinch=stepHeld=false},
    leave(){
      renderer.resetState()
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      ui.onExit()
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
  // Upload only the band containing the calligraphy, at the film's 24 Hz.
  const band=document.createElement('canvas')
  const ctx=band.getContext('2d')
  const letters=new T.CanvasTexture(band)
  letters.colorSpace=T.SRGBColorSpace
  letters.generateMipmaps=false
  letters.minFilter=T.LinearFilter
  const caption=new T.Mesh(new T.PlaneGeometry(2.35,1),new T.MeshBasicMaterial({
    map:letters,transparent:true,depthTest:false,depthWrite:false,toneMapped:false
  }))
  caption.frustumCulled=false
  caption.renderOrder=-1
  scene.add(caption)
  function subtitle(pose,t){
    caption.visible=ui.subtitles()&&!vr.menu
    if(!caption.visible)return
    if(lastInk!==Math.floor(t*24)){
      ui.ink.draw(t)
      const {width,height}=ui.inkCanvas
      const rows=Math.ceil(height*(height>width?.32:.25))
      if(band.width!==width||band.height!==rows){band.width=width;band.height=rows}
      ctx.clearRect(0,0,width,rows)
      ctx.drawImage(ui.inkCanvas,0,height-rows,width,rows,0,0,width,rows)
      letters.needsUpdate=true
      lastInk=Math.floor(t*24)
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
    const scale={light:.67,auto:.9,high:1,ultra:1.12}[ui.level()]
    control.detail={light:.39,auto:.74,high:1.21,ultra:1.51}[ui.level()]
    stereo.width=Math.max(16,Math.round(cameras[0].viewport.z*scale))
    stereo.height=Math.max(16,Math.round(cameras[0].viewport.w*scale))
    stereo.views=pose.views.map((view,i)=>({projectionMatrix:view.projectionMatrix,
      transform:view.transform,viewport:cameras[i].viewport}))
    stereo.turn=vr.turn
    stereo.framebuffer=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
    // A single simulation and shadow map feed the two independent water,
    // colour and grading passes. Rebind Three's target before drawing UI.
    const result=engine.frame(t,control,0,stereo)
    renderer.resetState()
    subtitle(pose.transform,t)
    vr.draw()
    if(check)Object.assign(stats,result,{frames:stats.frames+1,views:pose.views.length,
      menu:vr.menu,source:vr.source,time:t,glError:gl.getError(),width:stereo.width,height:stereo.height})
  })
  vr.dispose=()=>{
    vr.disposed=true
    vr.entry.remove()
    renderer.xr.setAnimationLoop(null)
    renderer.dispose()
  }
  return vr
}
