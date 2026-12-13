import * as T from '../vendor/three.module.js'
let buttonElement
const ctx=new Proxy({}, {get:()=>()=>{}})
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
await start()
const origin=new T.Vector3(),front=new T.Vector3(0,0,-1)
const ray=(x=0,y=0,z=-1)=>({position:origin,orientation:new T.Quaternion().setFromUnitVectors(front,new T.Vector3(x,y,z).normalize())})
const seal=ray(.61,-.19,-1.26),button=ray(-.341,.127,-1.25),exit=ray(.341,-.112,-1.25),center=ray(),away=ray(2)
let target=seal,head=center,now=1000
const frame={getViewerPose:()=>({transform:head}),getPose:()=>({transform:target}),getJointPose:j=>({transform:{position:j}})}
function tick(delta=0){now+=delta;if(v.begin(now,frame))v.draw()}
function hold(ms){tick();while(ms>0){const part=Math.min(100,ms);tick(part);ms-=part}}
const gaze={targetRayMode:'gaze'}
session.inputSources=[gaze]
hold(990);assert(!v.menu,'0.99s seal')
target=center;tick(2);target=seal;hold(990);assert(!v.menu,'cancel seal')
tick(10);assert(v.menu&&v.source==='gaze','gaze open')
target=button;hold(990);assert(hits===0,'0.99s button');tick(10);hold(1500);assert(hits===1,'button fires once')
target=center;hold(1500);assert(v.menu,'blank stays open')
target=away;hold(990);assert(v.menu,'0.99s away')
target=center;tick(2);target=away;hold(990);assert(v.menu,'away cancel')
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
session.inputSources=[];tick(10);head=seal;hold(1000);assert(v.menu&&v.source==='head','head dwell')
head=center;session.inputSources=[gaze];target=away;hold(1000)
session.inputSources=[left];hold(1000);assert(v.menu,'left palm opens')
session.inputSources=[gaze];target=exit;hold(1000);assert(!v.active&&scene.children.length===0,'exit and detach')
await start()
const pad={targetRayMode:'tracked-pointer',handedness:'left',gamepad:{buttons:Array.from({length:6},()=>({pressed:false})),axes:[0,0,0,0]}}
session.inputSources=[pad];target=away;tick(10)
pad.gamepad.axes[3]=-1;tick(16);assert(v.y===1,'controller move')
pad.gamepad.buttons[4].pressed=true;tick(16);assert(v.menu&&!v.y,'menu blocks game')
pad.gamepad.axes[3]=0;pad.gamepad.buttons[4].pressed=false;tick(16)
pad.gamepad.buttons[0].pressed=true;target=button;tick(16);assert(hits===2,'controller confirm')
hold(1200);assert(hits===2,'controller latch')
pad.gamepad.buttons[0].pressed=false;tick(16);target=exit;pad.gamepad.buttons[0].pressed=true;tick(16);assert(!v.active,'controller exit')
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
  vp:new T.Matrix4(),mirror:new T.Matrix4(),mirrorEye:new T.Vector3(),plane:.05}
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
console.log('Stereo geometry passed')
