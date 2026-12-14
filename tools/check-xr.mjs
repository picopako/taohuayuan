import * as T from '../vendor/three.module.js'
let buttonElement
const ctx=new Proxy({}, {get:()=>()=>({addColorStop(){}})})
globalThis.window={isSecureContext:true}
Object.defineProperty(globalThis,'navigator',{value:{language:'zh-CN'}})
globalThis.Path2D=class {}
globalThis.document={
  body:{append(el){buttonElement=el}},
  createElement:()=>({style:{},setAttribute(){},getContext:()=>ctx}),
  querySelector:()=>buttonElement,
}
const {installXR,pinch}=await import('../pico.mjs')
let session,ref=new EventTarget(),hits=0,renders=0
const checks=[]
const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label)}
Object.defineProperty(navigator,'xr',{value:{isSessionSupported:async()=>true,requestSession:async()=>{
  session=Object.assign(new EventTarget(),{visibilityState:'visible',inputSources:[],end:async()=>{session.dispatchEvent(new Event('end'))}})
  return session
}}})
const r={xr:{setReferenceSpaceType(){},setFramebufferScaleFactor(){},async setSession(){},getReferenceSpace:()=>ref},getRenderTarget(){return null},render(){renders++}}
const scene=new T.Scene(),base=new T.PerspectiveCamera()
const v=installXR(T,r,scene,base,{anchor:()=>{},title:'戏台',hint:'手势',icon:'M-30 30 L0 -20 L30 30 Z',colors:['#221607','#f9dd98','#fff8e8'],actions:[['第一景',()=>hits++],['第二景',()=>{}],['第三景',()=>{}]]})
const start=async()=>{await new Promise(resolve=>setTimeout(resolve,0));await document.querySelector('.pico-enter').onclick({stopPropagation(){}})}
// A hover can request VR when the browser supplies activation. A security
// rejection must leave a usable button for an explicit click.
await new Promise(resolve=>setTimeout(resolve,0))
let pendingFrame,attempts=0
globalThis.requestAnimationFrame=fn=>{pendingFrame=fn;return 1}
globalThis.cancelAnimationFrame=()=>{pendingFrame=null}
buttonElement.isConnected=true
const request=navigator.xr.requestSession
navigator.xr.requestSession=async()=>{attempts++;throw new DOMException('activation required','SecurityError')}
const hoverTime=performance.now()
buttonElement.onpointerenter({pointerType:'mouse'})
pendingFrame(hoverTime+990)
assert(attempts===0,'entry 0.99s')
buttonElement.onpointerleave()
assert(!pendingFrame,'entry leave cancels')
buttonElement.onpointerenter({pointerType:'mouse'})
const warn=console.warn
console.warn=()=>{}
pendingFrame(performance.now()+1001)
await new Promise(resolve=>setTimeout(resolve,0))
console.warn=warn
assert(attempts===1&&!v.active&&buttonElement.textContent.includes('点按'),'browser requires activation')
navigator.xr.requestSession=request
buttonElement.onpointerenter({pointerType:'mouse'})
pendingFrame(performance.now()+1001)
await new Promise(resolve=>setTimeout(resolve,0))
assert(v.active,'entry by dwell when permitted')
const origin=new T.Vector3(),front=new T.Vector3(0,0,-1)
const ray=(x=0,y=0,z=-1)=>({position:origin,orientation:new T.Quaternion().setFromUnitVectors(front,new T.Vector3(x,y,z).normalize())})
const seal=ray(.87,-.56,-1.26),button=ray(-.341,.127,-1.25),exit=ray(.341,-.112,-1.25),center=ray(),away=ray(2)
let target=seal,head=center,now=1000
const frame={getViewerPose:()=>({transform:head}),getPose:()=>({transform:target}),getJointPose:j=>({transform:{position:j}})}
function tick(delta=0){now+=delta;if(v.begin(now,frame))v.draw()}
function hold(ms){tick();while(ms>0){const part=Math.min(100,ms);tick(part);ms-=part}}
const gaze={targetRayMode:'gaze'}
session.inputSources=[gaze]
hold(990);assert(!v.menu,'0.99s seal')
target=center;tick(2);target=seal;hold(990);assert(!v.menu,'cancel seal')
tick(10);assert(v.menu&&v.source==='gaze','gaze open')
target={position:origin,orientation:seal.orientation.clone().multiply(button.orientation)};hold(990);assert(hits===0,'0.99s button');tick(10);hold(1500);assert(hits===1,'button fires once')
target=seal;hold(1500);assert(v.menu,'blank stays open')
target=away;hold(990);assert(v.menu,'0.99s away')
target=seal;tick(2);target=away;hold(990);assert(v.menu,'away cancel')
tick(10);assert(!v.menu,'auto hide')
target=seal;hold(800);session.visibilityState='hidden';tick(2);session.visibilityState='visible';hold(300);assert(!v.menu,'interrupt clears timer')
const joint=(x,z)=>({x,y:-.28,z})
function hand(side){
const sign=side==='right'?1:-1
const joints={'wrist':joint(0,-.23),'middle-finger-phalanx-proximal':joint(0,-.31),'index-finger-phalanx-proximal':joint(.035*sign,-.31),'pinky-finger-phalanx-proximal':joint(-.035*sign,-.31),'middle-finger-tip':joint(0,-.39),'index-finger-tip':joint(.035*sign,-.39),'thumb-tip':joint(.09*sign,-.32)}
return {handedness:side,hand:new Map(Object.entries(joints))}
}
let left=hand('left'),right=hand('right')
session.inputSources=[left];hold(850);assert(!v.menu&&scene.children[0].children.some(o=>o.visible&&o.renderOrder===10010),'palm countdown visible')
session.inputSources=[right];hold(990);assert(!v.menu,'switch hands resets timer')
tick(10);assert(v.menu,'right palm opens')
head=away;hold(1000);head=center;hold(1300);assert(!v.menu,'palm latched')
const tilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/30)
session.inputSources=[];tick(10)
head={...seal,orientation:seal.orientation.clone().multiply(tilt)}
hold(1000);assert(v.menu&&v.source==='head','lower head aim opens panel')
head=center;session.inputSources=[gaze];target=away;hold(1000)
session.inputSources=[left];hold(1000);assert(v.menu,'left palm opens')
session.inputSources=[gaze];target={position:origin,orientation:tilt.clone().invert().multiply(exit.orientation)};hold(1000);assert(!v.active&&scene.children.length===0,'exit and detach')
await start()
const pad={targetRayMode:'tracked-pointer',handedness:'left',gamepad:{buttons:Array.from({length:6},()=>({pressed:false})),axes:[0,0,0,0]}}
session.inputSources=[pad];target=center;tick(10)
pad.gamepad.axes[3]=-1;tick(16);assert(v.y===1,'controller move')
pad.gamepad.buttons[4].pressed=true;tick(16);assert(v.menu&&!v.y,'menu blocks game')
pad.gamepad.axes[3]=0;pad.gamepad.buttons[4].pressed=false;tick(16)
pad.gamepad.buttons[0].pressed=true;target=button;tick(16);assert(hits===2,'controller confirm')
hold(1200);assert(hits===2,'controller latch')
pad.gamepad.buttons[0].pressed=false;tick(16);target=exit;pad.gamepad.buttons[0].pressed=true;tick(16);assert(!v.active,'controller exit')
await start()
let heldRay=center,jointsRead=0,gazeRead=0
pad.targetRaySpace={}
gaze.targetRaySpace={}
frame.getPose=space=>{
 if(space===pad.targetRaySpace)return heldRay&&{transform:heldRay}
 gazeRead++
 return {transform:target}
}
frame.getJointPose=j=>{jointsRead++;return {transform:{position:j}}}
pad.gamepad.buttons[0].pressed=false
session.inputSources=[gaze,pad];target=seal;hold(900)
assert(!v.menu&&v.source==='gaze','idle controller leaves gaze active')
heldRay={...center,position:new T.Vector3(0,.05,0)}
session.inputSources.push(right)
gazeRead=jointsRead=0
hold(1250)
assert(!v.menu&&v.source==='controller'&&!gazeRead&&!jointsRead,'lift suppresses gaze and palm, cancels dwell')
pad.gamepad.buttons[0].pressed=true;tick(16)
assert(v.menu,'trigger opens from outside')
pad.gamepad.buttons[0].pressed=false
target=away;heldRay=button;hold(1150)
assert(v.menu&&hits===2&&!gazeRead&&!jointsRead,'controller hover ignores gaze and requires trigger')
pad.gamepad.buttons[0].pressed=true;tick(16)
assert(hits===3,'only controller confirms')
pad.gamepad.buttons[0].pressed=false
session.inputSources=[gaze,pad];target=exit;heldRay=away;hold(1010)
assert(v.active&&!v.menu,'only controller dismisses')
target=seal;hold(1850)
assert(!v.menu&&v.source==='gaze','stationary controller returns to gaze with a fresh timer')
hold(1000)
assert(v.menu,'dwell works after putting controller down')
heldRay=center;pad.gamepad.buttons[1].touched=true;tick(10)
assert(v.source==='controller','touch resumes controller')
heldRay=null;tick(16)
assert(v.source==='gaze','lost tracking releases controller')
session.inputSources=[right];target=center;hold(1100)
assert(v.source==='head','hand with no gaze uses head')
await session.end()
const handInput=hand('right')
const thumb=handInput.hand.get('thumb-tip')
Object.assign(thumb,joint(.045,-.39))
assert(pinch(frame,handInput,ref,false),'pinch start')
thumb.x=.062
assert(pinch(frame,handInput,ref,true)&&!pinch(frame,handInput,ref,false),'pinch hysteresis')
thumb.x=.09
assert(!pinch(frame,handInput,ref,true),'release')
console.log(checks.length,'checks passed in',renders,'simulated frames')

// Keep the centre of the authored shot, including when the wearer sits off-axis.
const {stereoViews}=await import('../stereo.mjs')
const stereo=stereoViews()
const seated=new T.Vector3(2.1,1.4,-.7),yaw=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.75)
stereo.anchor({position:seated,orientation:yaw})
stereo.turn=0
const world={eye:new T.Vector3(-2,-34,1.9),aim:new T.Vector3(-3,-24,1.7),
  vp:new T.Matrix4(),mirror:new T.Matrix4(),mirrorEye:new T.Vector3(),plane:.05,depth:[.05,1720]}
const centre=world.eye.clone()
stereo.prepare(world)
const projectionMatrix=new T.Matrix4().makePerspective(-.05,.05,.05,-.05,.05,1720).elements
function projectEye(x){
 const position=new T.Vector3(x,0,0).applyQuaternion(yaw).add(seated)
 const matrix=new T.Matrix4().makeRotationFromQuaternion(yaw).setPosition(position).elements
 stereo.project(world,{transform:{matrix},projectionMatrix})
 return world.eye.clone()
}
const l=projectEye(-.032),rightEye=projectEye(.032)
assert(Math.abs(l.distanceTo(rightEye)-.064)<1e-6,'eye separation')
assert(l.clone().lerp(rightEye,.5).distanceTo(centre)<1e-6,'authored centre')
assert(Math.abs(world.mirrorEye.z+world.eye.z-2*world.plane)<1e-6,'water plane')
projectEye(0)
const projected=world.aim.clone().applyMatrix4(world.vp)
assert(Math.hypot(projected.x,projected.y)<1e-6,'target at optical centre')
assert(Math.abs(world.depth[0]-.05)<1e-6&&Math.abs(world.depth[1]-1720)<1e-4,'depth range')
projectionMatrix[10]=-1
projectionMatrix[8]=.13
projectEye(0)
assert(world.vp.elements.every(Number.isFinite)&&Math.abs(world.aim.clone().applyMatrix4(world.vp).x+.13)<1e-5,'infinite far, asymmetric lens')
console.log('Stereo geometry passed')
