import * as T from './vendor/three.module.js';
import {buildLandscape,STAGES} from './land.mjs?v=spring-2';
import {controllerMode,isController} from './controller.mjs?v=3';
import {createPalmMenu} from './palm-menu.mjs';
const zh={
 title:'桃花源记',subtitle:'溪沿 · 山隙 · 田园',chapters:['第一景 · 武陵桃溪','第二景 · 山口微明','第三景 · 阡陌桑田'],
 quotes:['忽逢桃花林，夹岸数百步，中无杂树，芳草鲜美，落英缤纷。','林尽水源，便得一山，山有小口，仿佛若有光。','土地平旷，屋舍俨然，有良田、美池、桑竹之属。'],
 prev:'上一景',next:'下一景',exit:'退出全空间',enter:'进入全空间',lang:'English',from:'陶渊明原文 · 独立创作',credit:'感谢宝玉的网页启发',
 support:'可进入全空间。翻掌保持 1 秒；菜单出现后，用系统指向或头部对准按钮停留 1 秒。',noXR:'当前浏览器不支持全空间。可在平面模式用上一景／下一景，拖动环顾。',
 loading:'正在向头显请求全空间…',denied:'没有进入全空间；仍可在平面模式浏览。',noGL:'WebGL 2 未能启动。',waiting:'视线或头部对准按钮，停留 1 秒',
};
const en={
 title:'The Peach Blossom Spring',subtitle:'Peach brook · Mountain gap · Quiet fields',chapters:['I · The peach brook','II · A light in the mountain','III · Fields beyond the gorge'],
 quotes:['Suddenly he came upon a peach grove along both banks. The grass was fresh and petals fell in profusion.','The grove ended at a mountain. A narrow opening seemed to hold a light.','Open land stretched before him: orderly houses, fertile fields, clear ponds, mulberries and bamboo.'],
 prev:'Previous scene',next:'Next scene',exit:'Exit Full Space',enter:'Enter Full Space',lang:'中文',from:'Tao Yuanming · Independent adaptation',credit:'Thanks to Jim Liu for the web inspiration',
 support:'Full Space ready. Hold a palm up for 1 s; then aim with the runtime or your head and dwell 1 s to select.',noXR:'Full Space unavailable here. Switch scenes in the browser and drag to look around.',
 loading:'Requesting Full Space…',denied:'Full Space did not start. You can still explore in the browser.',noGL:'WebGL 2 could not start.',waiting:'Aim at a tab and hold for one second',
};
const $=id=>document.getElementById(id);
let copy=navigator.language.startsWith('zh')?zh:en,i=0,support=false,statusKey='noXR';
let session=null,pending=false;
function text(){
 document.documentElement.lang=copy===zh?'zh-Hans':'en';
 const labels={title:copy.title,subtitle:copy.subtitle,chapter:copy.chapters[i],quote:copy.quotes[i],status:copy[statusKey],
  prev:copy.prev,next:copy.next,enter:copy.enter,lang:copy.lang,from:copy.from,credit:copy.credit};
 for(const [id,value] of Object.entries(labels))$(id).textContent=value;
 $('enter').disabled=!support||pending;$('prev').disabled=i===0;$('next').disabled=i===2;
}
text(); try{boot()}catch(e){statusKey='noGL';text();console.error(e);}
function boot(){
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.45));
 renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');
 renderer.xr.setFramebufferScaleFactor(.78);renderer.xr.setFoveation(.55);
 document.body.prepend(renderer.domElement);
 const scene=new T.Scene(),rig=new T.Group(),camera=new T.PerspectiveCamera(63,1,.035,210);
 rig.add(camera);scene.add(rig);
 scene.background=new T.Color(0xd1cbb3);
 scene.fog=new T.FogExp2(0xd1cbb3,.012);
 scene.add(new T.HemisphereLight(0xfff1d8,0x61737a,2.05));
 const sun=new T.DirectionalLight(0xffe7ae,1.67);sun.position.set(-10,19,7);scene.add(sun);
 const cloudSky=new T.Mesh(new T.SphereGeometry(160,24,12),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 p;void main(){
   vec3 v=normalize(p);float h=smoothstep(-.04,.75,v.y);
   vec3 c=mix(vec3(.69,.67,.51),vec3(.40,.52,.52),h);
   float streak=smoothstep(.6,.95,sin(v.x*14.+v.y*23.+sin(v.z*8.))*.5+.5);
   c+=streak*.041*smoothstep(.07,.32,v.y)*(1.-smoothstep(.37,.74,v.y));
   float glow=pow(max(0.,dot(v,normalize(vec3(-.55,.48,-.67)))),61.);
   gl_FragColor=vec4(c+vec3(.27,.21,.11)*glow,1.);
   #include <colorspace_fragment>
  }`,
 }));
 scene.add(cloudSky);
 const {world,frame:animate}=buildLandscape(T);scene.add(world);
 const screen=document.createElement('canvas');
 screen.width=1080;screen.height=475;
 const ctx=screen.getContext('2d'),tex=new T.CanvasTexture(screen);tex.colorSpace=T.SRGBColorSpace;
 const panel=new T.Mesh(new T.PlaneGeometry(1.13,.50),new T.MeshBasicMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
 panel.visible=false;panel.renderOrder=15;scene.add(panel);
 const RETICLE_DEPTH=1.57;
 const reticleMaterial=new T.ShaderMaterial({
  uniforms:{time:{value:0},focusGlow:{value:0}},transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float time;uniform float focusGlow;varying vec2 p;
   void main(){
    float r=length(p);float bloom=.56+.05*sin(time*2.5);
    float angle=atan(p.y,p.x);
    float flower=bloom+.080*cos(5.*(angle-1.5708))*(.65+.35*focusGlow);
    float petals=1.-smoothstep(.030,.083,abs(r-flower));
    float keyline=1.-smoothstep(.090,.149,abs(r-flower));
    float dotInk=1.-smoothstep(.097,.155,r);
    float halo=1.-smoothstep(.145,.22,r);
    vec3 dark=vec3(.100,.077,.043),paper=vec3(.94,.81,.57),peach=vec3(.99,.45,.32);
    vec3 tint=mix(paper,peach,focusGlow*.63);
    vec3 color=mix(dark,tint,max(petals,dotInk));
    float opacity=max(max(keyline*.85,petals),max(halo*.90,dotInk));
    gl_FragColor=vec4(color,opacity);
    #include <colorspace_fragment>
   }`
 });
 const reticle=new T.Mesh(new T.PlaneGeometry(.091,.091),reticleMaterial);
 reticle.visible=false;reticle.renderOrder=19;scene.add(reticle);
 const reticleEyeDraws={left:0,right:0};
 reticle.onBeforeRender=(_renderer,_scene,eye)=>{
  if(!verify||!session||!eye.viewport)return;
  if(eye.viewport.x===0)reticleEyeDraws.left++;
  else reticleEyeDraws.right++;
 };
 const buttons=[39,380,721].map((x,index)=>({x,y:307,w:319,h:115,index}));

 const counterCanvas=document.createElement('canvas');
 counterCanvas.width=counterCanvas.height=128;
 const counterCtx=counterCanvas.getContext('2d'),counterTex=new T.CanvasTexture(counterCanvas);
 counterTex.colorSpace=T.SRGBColorSpace;
 const counter=new T.Sprite(new T.SpriteMaterial({map:counterTex,transparent:true,depthTest:false,depthWrite:false}));
 counter.scale.setScalar(.125);counter.visible=false;counter.renderOrder=17;scene.add(counter);
 const veil=new T.Mesh(new T.PlaneGeometry(3,3),new T.MeshBasicMaterial({color:0x4b584e,transparent:true,depthTest:false,depthWrite:false,opacity:0}));
 veil.visible=false;veil.renderOrder=25;scene.add(veil);
 const verify=new URLSearchParams(location.search).get('verify')==='1';
 const poseMeter={eyes:0,requested90:false,refreshRate:null,scene:0,panel:false,opening:0,dwell:0,triangles:0,calls:0,aimSource:null,activeButton:-1,headButton:-1};
 const verifyCenter=new T.Vector3(),verifyPose=new T.Vector3(),verifyDelta=new T.Vector3(),verifyInverse=new T.Matrix4();
 if(verify)window.peachXR=()=>({...poseMeter,chapter:i,reticle:reticle.visible,transition:Boolean(transition),reticleReference:verifyCenter.toArray(),reticleOffset:verifyDelta.toArray(),reticleEyeDraws:{...reticleEyeDraws},reticleConfirmHue:reticleMaterial.uniforms.focusGlow.value});
 const controllers=controllerMode(), palms=createPalmMenu(), ray=new T.Raycaster(), mat=new T.Matrix4();
 const pos=new T.Vector3(),forward=new T.Vector3(),center=new T.Vector3(),right=new T.Vector3(),target=new T.Vector3();
 let baseYaw=0,drag=null,yaw=0,pitch=0,hover=-1,hoverAt=0,latched=false,outside=null,painted='',counterStep=-1,transition=null,ending=false,stageAnchored=false,last=0,usingPad=false,selectedPad=null,held=false;
 const stageLook=new T.Vector3(), up=new T.Vector3(0,1,0);
 function placeDesktop(){
  const {position,target:aim}=STAGES[i];
  rig.position.set(...position);rig.rotation.set(0,0,0);
  camera.position.set(0,0,0);camera.lookAt(target.set(...aim));
  baseYaw=camera.rotation.y; yaw=baseYaw;pitch=camera.rotation.x;
  cloudSky.position.copy(rig.position);
 }
 function placeXR(viewer){
  const {position,target:aim}=STAGES[i];
  const targetYaw=Math.atan2(position[0]-aim[0],position[2]-aim[2]);
  mat.fromArray(viewer.matrix);
  forward.set(0,0,-1).transformDirection(mat);
  const eyeYaw=Math.atan2(-forward.x,-forward.z);
  rig.rotation.set(0,targetYaw-eyeYaw,0);
  center.set(viewer.position.x,viewer.position.y,viewer.position.z).applyEuler(rig.rotation);
  rig.position.set(...position).sub(center);rig.updateMatrixWorld(true);
  cloudSky.position.set(...position);
 }
 placeDesktop();
 function resize(){
  if(renderer.xr.isPresenting)return;
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
 }
 resize();addEventListener('resize',resize);
 function pickScene(n,now=performance.now()) {
  if(n<0||n>=STAGES.length||n===i||transition)return;
  if(!session){i=n;placeDesktop();text();return;}
  transition={start:now,next:n,changed:false};closePanel();counter.visible=false;
 }
 function closePanel(){
  panel.visible=false;reticle.visible=false;outside=null;hover=-1;hoverAt=0;latched=false;
  poseMeter.dwell=0;poseMeter.aimSource=null;poseMeter.activeButton=-1;poseMeter.headButton=-1;
 }
 function drawReticle(viewer,now,active,hitDepth=null){
  // Actual XRViewerPose center, independent of stage aiming and target-ray aim.
  worldRay(viewer);reticle.position.copy(pos).addScaledVector(forward,hitDepth===null?RETICLE_DEPTH:Math.max(.55,hitDepth-.012));
  reticle.lookAt(pos);reticle.visible=true;
  reticleMaterial.uniforms.time.value=now*.001;
  reticleMaterial.uniforms.focusGlow.value=active?1:0;
  if(verify){
   verifyInverse.copy(rig.matrixWorld).invert();
   verifyCenter.copy(reticle.position).applyMatrix4(verifyInverse);
   verifyDelta.copy(verifyCenter).sub(verifyPose.set(viewer.position.x,viewer.position.y,viewer.position.z));
  }
 }
 function openPanel(viewer) {
  if(panel.visible||transition||ending)return;
  worldRay(viewer);
  // Spawn in the direction the viewer actually faces, slightly down. After
  // opening the plane is world-fixed: turning the head does not rotate it.
  forward.y=Math.max(-.42,Math.min(.18,forward.y));
  forward.normalize();
  panel.position.copy(pos).addScaledVector(forward,1.57);panel.position.y-=.35;
  panel.lookAt(pos);panel.updateMatrixWorld(true);panel.visible=true;
  outside=null;hover=-1;hoverAt=0;latched=false;painted='';
 }
 function worldRay(transform){
  mat.fromArray(transform.matrix).premultiply(rig.matrixWorld);
  pos.setFromMatrixPosition(mat);forward.set(0,0,-1).transformDirection(mat);
 }
 function actionFor(transform){
  worldRay(transform);ray.set(pos,forward);
  const hitOnPanel=ray.intersectObject(panel)[0],uv=hitOnPanel?.uv;
  if(!uv)return {inside:false,action:-1,depth:null};
  const x=uv.x*1080,y=(1-uv.y)*475;
  if(x<8||x>1072||y<12||y>463)return {inside:false,action:-1,depth:null};
  const hit=buttons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);
  const col=hit?.index??-1;
  return {inside:true,depth:hitOnPanel.distance,action:col===2||col===0&&i>0||col===1&&i<2?col:-1};
 }
 function renderPanel(active=-1,percent=0,source='head'){
  const key=[i,copy.title,active,Math.round(percent*28),source].join('|');if(key===painted)return;painted=key;
  ctx.clearRect(0,0,1080,475);
  // A portable lacquered bamboo folio; pale silk and strokes borrow colors
  // from the river, canopy and blossoms rather than covering the whole view.
  ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(8,12,1064,451,26);ctx.fillStyle='#33483d';ctx.fill();
  ctx.strokeStyle='#a78b62';ctx.stroke();
  const silk=ctx.createLinearGradient(42,10,1010,422);
  silk.addColorStop(0,'#dec799');silk.addColorStop(.38,'#faeed7');silk.addColorStop(1,'#e9d8ab');
  ctx.beginPath();ctx.roundRect(31,34,1018,406,17);ctx.fillStyle=silk;ctx.fill();
  for(const x of [19,1052]){
   ctx.fillStyle='#614638';ctx.fillRect(x,27,11,420);
   ctx.fillStyle='#bc9366';ctx.fillRect(x+2,37,2,400);
  }
  // Distant ink ridges and handmade fine fibers; details do not undercut text contrast.
  ctx.save();ctx.beginPath();ctx.roundRect(31,34,1018,406,17);ctx.clip();
  ctx.globalAlpha=.21;ctx.fillStyle='#708977';ctx.beginPath();
  ctx.moveTo(34,284);ctx.quadraticCurveTo(140,256,224,271);ctx.quadraticCurveTo(378,231,515,275);
  ctx.quadraticCurveTo(719,239,831,264);ctx.quadraticCurveTo(931,207,1048,265);
  ctx.lineTo(1048,440);ctx.lineTo(34,440);ctx.fill();
  for(let j=0;j<32;j++){
   ctx.globalAlpha=.035+(j%4)*.009;ctx.strokeStyle=j%3?'#765f42':'#fff3d0';ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(35,44+j*12);ctx.bezierCurveTo(422,39+j*12,712,52+j*12,1042,43+j*12);ctx.stroke();
  }
  ctx.restore();
  ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.fillStyle='#a0524b';ctx.font='600 29px Georgia,serif';ctx.fillText(copy.title,63,76,836);
  ctx.fillStyle='#30483c';ctx.font='bold 56px Georgia,serif';ctx.fillText(copy.chapters[i],63,137,965);
  ctx.fillStyle='#463f30';ctx.font='35px Georgia,serif';ctx.fillText(copy.quotes[i],64,200,945);
  ctx.fillStyle='#6a523d';ctx.font='26px system-ui';ctx.fillText(source==='controller'?(copy===zh?'手柄指向按钮，按扳机确认':'Aim with the controller and press the trigger'):copy.waiting,65,251,925);
  ctx.fillStyle='#995048';ctx.beginPath();ctx.roundRect(923,55,49,49,10);ctx.fill();
  ctx.fillStyle='#f9e8c2';ctx.textAlign='center';ctx.font='bold 23px Georgia,serif';
  ctx.fillText('桃',947,81);
  ctx.textAlign='left';
  for(const [j,label] of [copy.prev,copy.next,copy.exit].entries()){
   const enabled=j===2||j===0&&i>0||j===1&&i<2, selected=active===j;
   const {x,y,w,h}=buttons[j];
   ctx.fillStyle=!enabled?'#e4d8be':selected?'#425e4d':j===2?'#843f39':'#f4e4bd';
   ctx.strokeStyle=selected?'#f7e2a7':j===2?'#a86655':'#997a57';ctx.lineWidth=selected?5:2;
   ctx.beginPath();ctx.roundRect(x,y,w,h,14);ctx.fill();ctx.stroke();
   ctx.fillStyle=!enabled?'#746858':selected||j===2?'#fff4d6':'#384b3e';
   ctx.textAlign='center';ctx.font='600 36px system-ui';ctx.fillText(label,x+w/2,y+h/2-6,w-42);
   if(selected){
    // Progress remains on the button actually targeted by the active ray,
    // even when the head-center blossom is pointing somewhere else.
    ctx.fillStyle='#203d30';
    ctx.beginPath();ctx.roundRect(x+27,y+h-23,w-54,6,3);ctx.fill();
    if(percent>0){ctx.fillStyle='#ffd9a2';ctx.fillRect(x+27,y+h-23,(w-54)*percent,6);}
   }
  }
  tex.needsUpdate=true;
 }

 function renderCounter(progress,anchor,viewer) {
  counter.visible=progress>0;
  if(!counter.visible)return;
  const step=Math.round(progress*40);
  if(step!==counterStep){
   counterStep=step;
   const c=counterCtx;
   c.clearRect(0,0,128,128);c.beginPath();c.arc(64,64,47,0,2*Math.PI);c.fillStyle='#263a2cce';c.fill();
   c.strokeStyle='#f1d9a493';c.lineWidth=9;c.stroke();
   c.beginPath();c.arc(64,64,47,-Math.PI*.5,-Math.PI*.5+2*Math.PI*progress);c.strokeStyle='#ffebb8';c.stroke();
   counterTex.needsUpdate=true;
  }
  if(anchor){
   counter.position.set(anchor.x,anchor.y+.095,anchor.z).applyMatrix4(rig.matrixWorld);
  }else{
   worldRay(viewer);counter.position.copy(pos).addScaledVector(forward,.67);counter.position.y-=.31;
  }
 }
 function confirm(action,now){
  if(action===0||action===1){pickScene(i+(action===0?-1:1),now);}
  if(action===2&&session&&!ending){ending=true;void session.end().catch(()=>{ending=false;});}
 }
 function updateMenu(now,frame,ref,viewer){
  const {pointer,changed}=controllers.sample(now,frame,ref,Array.from(session.inputSources),selectedPad);
  if(changed){
   palms.reset();hover=-1;latched=false;outside=null;held=false;
  }
  usingPad=!!pointer;
  const down=usingPad&&(selectedPad===pointer.s||pointer.buttons[0]?.pressed);
  const press=down&&!held;
  held=down;selectedPad=null;
  const p=usingPad?{progress:0}:palms.sample(now,frame,ref,session.inputSources,viewer);
  if(!panel.visible){
   reticle.visible=false;
   renderCounter(p.progress,p.anchor,viewer);poseMeter.opening=p.progress;
   if(p.open||press){counter.visible=false;openPanel(viewer);renderPanel();drawReticle(viewer,now,false);}
  }else{
   counter.visible=false;poseMeter.opening=0;
   // A valid continuous runtime aim takes precedence, including misses. WebXR
   // 'gaze' can be head-based; never label it raw eye tracking. Transient
   // runtime targets are accepted through select, not as a continuous ray.
   let aim=pointer?.ray||viewer,sourceMode=usingPad?'controller':'head';
   if(!usingPad)for(const source of session.inputSources)if(source.targetRayMode==='gaze'){
    try{const pose=frame.getPose(source.targetRaySpace,ref);if(pose){aim=pose.transform;sourceMode='runtime-gaze';break;}}
    catch{/* Unsupported runtime ray; retain the labeled head fallback. */}
   }
   const activeHit=actionFor(aim),{inside,action}=activeHit;
   const headHit=sourceMode==='head'?activeHit:actionFor(viewer),headAction=headHit.action;
   poseMeter.aimSource=sourceMode;poseMeter.activeButton=action;poseMeter.headButton=headAction;
   drawReticle(viewer,now,action>=0&&action===headAction,headHit.depth);
   if(!inside){outside??=now;if(now-outside>=1000){closePanel();return;}}
   else outside=null;
   if(action!==hover){hover=action;hoverAt=now;latched=false;}
   const percent=usingPad||action<0?0:Math.min(1,Math.max(0,(now-hoverAt)/1000));
   poseMeter.dwell=percent;
   renderPanel(action,percent,sourceMode);
   if(press&&action>=0)confirm(action,now);
   else if(percent>=1&&!latched){latched=true;confirm(action,now);}
  }
 }
 function scrub(){
  palms.reset();closePanel();counter.visible=false;poseMeter.opening=0;poseMeter.dwell=0;controllers.reset();usingPad=held=false;selectedPad=null;
 }
 $('prev').onclick=()=>pickScene(i-1);$('next').onclick=()=>pickScene(i+1);
 $('lang').onclick=()=>{copy=copy===zh?en:zh;text();painted='';};
 renderer.domElement.addEventListener('pointerdown',e=>{if(session)return;drag={x:e.clientX,y:e.clientY,yaw,pitch};renderer.domElement.setPointerCapture(e.pointerId);});
 renderer.domElement.addEventListener('pointermove',e=>{
  if(!drag||session)return;
  yaw=drag.yaw-(e.clientX-drag.x)*.005;pitch=Math.max(-1.27,Math.min(1.27,drag.pitch-(e.clientY-drag.y)*.005));
  camera.rotation.set(pitch,yaw,0,'YXZ');
 });
 for(const key of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(key,()=>{drag=null;});
 renderer.domElement.addEventListener('dblclick',()=>{if(!session)placeDesktop();});
 addEventListener('keydown',e=>{
  if(session||e.repeat)return;
  if(e.code==='ArrowLeft')pickScene(i-1);
  if(e.code==='ArrowRight')pickScene(i+1);
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)scrub();});
 $('enter').onclick=async()=>{
  if(!support||pending||session)return;
  pending=true;statusKey='loading';text();
  let captured;
  try {
   captured=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['hand-tracking']});
   session=captured;stageAnchored=false;ending=false;transition=null;scrub();
   poseMeter.requested90=false;poseMeter.refreshRate=captured.frameRate??null;
   const clear=()=>{
    if(session!==captured)return;
    session=null;ending=false;transition=null;scrub();veil.visible=false;
    poseMeter.eyes=0;poseMeter.panel=false;placeDesktop();statusKey=support?'support':'noXR';text();requestAnimationFrame(resize);
   };
   captured.addEventListener('end',clear,{once:true});
   captured.addEventListener('visibilitychange',()=>{if(captured.visibilityState!=='visible')scrub();});
   captured.addEventListener('selectstart',ev=>{
    if(session!==captured||ending||transition||captured.visibilityState!=='visible')return;
    if(isController(ev.inputSource)){selectedPad=ev.inputSource;return;}
    if(usingPad||!panel.visible)return;
    const ref=renderer.xr.getReferenceSpace();
    const transform=ref&&ev.frame.getPose(ev.inputSource.targetRaySpace,ref)?.transform;
    if(transform)confirm(actionFor(transform).action,performance.now());
   });
   try{await renderer.xr.setSession(captured);}catch(e){try{await captured.end();}catch{}clear();throw e;}
   if(session===captured&&captured.supportedFrameRates?.includes(90)&&captured.updateTargetFrameRate&&captured.frameRate!==90){
    poseMeter.requested90=true;
    captured.updateTargetFrameRate(90).then(()=>{if(session===captured)poseMeter.refreshRate=captured.frameRate??null;}).catch(()=>{});
   }
   statusKey='support';
  }catch(e){statusKey='denied';console.warn('Peach Blossom Spring XR:',e);}
  finally{pending=false;text();}
 };
 if(isSecureContext&&navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>{support=ok;statusKey=ok?'support':'noXR';text();}).catch(()=>{});
 renderer.setAnimationLoop((now,frame)=>{
  if(document.hidden)return;
  if(session&&frame){
   const ref=renderer.xr.getReferenceSpace(),viewerPose=ref&&frame.getViewerPose(ref);
   if(!viewerPose||session.visibilityState!=='visible'){scrub();poseMeter.panel=false;return;}
   const viewer=viewerPose.transform;
   poseMeter.eyes=viewerPose.views.length;
   if(!stageAnchored){placeXR(viewer);stageAnchored=true;}
   if(transition){
    // Keep observing palm release during the fade, without opening any panel.
    if(!usingPad)palms.sample(now,frame,ref,session.inputSources,viewer);
    const elapsed=now-transition.start;
    if(elapsed>=220&&!transition.changed){
     i=transition.next;placeXR(viewer);transition.changed=true;text();
    }
    if(elapsed>440){transition=null;veil.visible=false;closePanel();}
    else{
     worldRay(viewer);veil.position.copy(pos).addScaledVector(forward,.27);
     veil.lookAt(pos);veil.material.opacity=Math.max(0,Math.min(1,1-Math.abs(elapsed/220-1)));veil.visible=true;
    }
   }else updateMenu(now,frame,ref,viewer);
  }
  if(now-last>30||now<last){animate(now*.001);last=now;}
  renderer.render(scene,camera);
  poseMeter.panel=panel.visible;poseMeter.scene=i;poseMeter.triangles=renderer.info.render.triangles;poseMeter.calls=renderer.info.render.calls;
 });
}
