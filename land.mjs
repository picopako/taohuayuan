// Original procedural geometry; no data or material from JimLiu's project.
export const STAGES=[
 {position:[-.8,1.62,7],target:[-1,1.2,-19]},
 {position:[.9,1.51,-39],target:[-1,1.9,-74]},
 {position:[3,2.1,-68],target:[9,2.8,-98]},
];
const river=z=>1.25*Math.sin((z-1)*.094)+.64*Math.sin((z+2)*.20);
const slope=(x,z)=>.15*Math.sin(x*.28+z*.08)+.18*Math.sin(z*.186)+Math.min(5,Math.max(0,(Math.abs(x)-20)*.25));
const ground=(x,z)=>{
 const edge=Math.abs(x-river(z)), bank=.65*Math.max(0,Math.min(1,(edge-1.8)/2.1));
 return slope(x,z)*Math.min(1,edge*.31)+bank-.22-Math.max(0,1-edge/2.0)*.68;
}
const hash=n=>{const a=Math.sin(n*124.173+8.751)*12727.853;return a-Math.floor(a)};
export function buildLandscape(T){
 const world=new T.Group(), groups=new Map();
 const temp=new T.Object3D();
 const material=(c)=>new T.MeshLambertMaterial({color:c});
 const earth=material(0x9e8260), bark=material(0x6d4550), grass=material(0x798451),white=material(0xffeac4), dark=material(0x383a38);
 const bush=material(0x446049), plaster=material(0xcbb38b), bronze=material(0xb46236), roof=material(0x4d5660);
 const foliage=material(0xffffff), rock=material(0xffffff), leaf=material(0xffffff);
 const sphere=new T.IcosahedronGeometry(1,1), coarse=new T.IcosahedronGeometry(1,0), canopy=new T.SphereGeometry(1,7,4), twig=new T.CylinderGeometry(.65,1,1,6);
 const box=new T.BoxGeometry(1,1,1), groundColors=new T.Color(), q=new T.Quaternion();
 function batch(g,m,z){
  const k=g.uuid+m.uuid+Math.floor(z/26);
  if(!groups.has(k))groups.set(k,{g,m,mats:[],colors:[]});
  return groups.get(k);
 }
 function put(g,m,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,c=null){
  temp.position.set(x,y,z);temp.scale.set(sx,sy,sz);temp.rotation.set(rx,ry,rz);temp.updateMatrix();
  const a=batch(g,m,z);a.mats.push(temp.matrix.clone());a.colors.push(c);
 }
 function limb(m,a,b,r){
  const u=new T.Vector3(...a),v=new T.Vector3(...b);
  const d=v.clone().sub(u),mid=u.clone().addScaledVector(d,.5);
  q.setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());
  temp.position.copy(mid);temp.quaternion.copy(q);temp.scale.set(r,d.length(),r);temp.updateMatrix();
  const p=batch(twig,m,mid.z);p.mats.push(temp.matrix.clone());p.colors.push(null);
 }
 // A sculpted terrain mesh shared between banks, village and terraces.
 const pos=[],colors=[],tri=[];
 const soil=new T.Color(0xb2a077), meadow=new T.Color(0x7d934e), shadows=new T.Color(0x45654e), sand=new T.Color(0xc4aa7c), dz=1.8,nx=71,nz=95;
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const u=(i-(nx-1)/2),x=Math.sign(u)*(.6*Math.abs(u)+.024*u*u),z=28-j*dz,y=ground(x,z),e=Math.abs(x-river(z));
  pos.push(x,y,z);
  const cv=.39+.19*Math.sin(x*.75+z*.5)+.2*hash(i+j*471);
  groundColors.copy(meadow).lerp(shadows,cv).lerp(soil,.13);
  if(e<4.35)groundColors.lerp(sand,Math.max(0,1-(e-2)/2.35)*.6);
  if(z<-63&&x>5.5&&x<22.5)groundColors.lerp(soil,.38);
  colors.push(groundColors.r,groundColors.g,groundColors.b);
  if(i&&j){const d=j*nx+i,b=d-nx;tri.push(b-1,b,d,b-1,d,d-1)}
 }
 const landscape=new T.BufferGeometry();
 landscape.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 landscape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 landscape.setIndex(tri);landscape.computeVertexNormals();
 world.add(new T.Mesh(landscape,new T.MeshLambertMaterial({vertexColors:true})));
 // River follows the generated channel. Waves use world-space coordinates,
 // without a reflection pass or eye-dependent billboard effects.
 const wp=[],ix=[];
 for(let j=0;j<190;j++){
  const z=28-j*.9,x=river(z);
  wp.push(x-2.10,-.145,z,x+2.10,-.145,z);
  if(j){const i=j*2;ix.push(i-2,i-1,i+1,i-2,i+1,i);}
 }
 const wg=new T.BufferGeometry();wg.setAttribute('position',new T.Float32BufferAttribute(wp,3));wg.setIndex(ix);
 const water=new T.ShaderMaterial({
  uniforms:{t:{value:0}},
  vertexShader:`varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 w;uniform float t;
  void main(){
   float wave=sin(w.z*8.4+w.x*3.6-t*.55)+.42*sin(w.z*17.-w.x*9.5+t*.63);
   float thin=smoothstep(.75,1.4,wave)*(.45+.45*sin(w.z*.8+w.x*2.9));
   float strand=.42+.24*sin(w.x*4.3+w.z*.16)+.1*sin(w.z*1.7+w.x*3.);
   vec3 c=mix(vec3(.085,.25,.20),vec3(.33,.56,.44),strand)+thin*vec3(.16,.24,.19);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,
 });
 world.add(new T.Mesh(wg,water));
 const warm=[0xffa9a7,0xd86e88,0xffc6bc,0xf8a4ad,0xf3bf9e,0xe68099];
 function tree(x,z,scale,seed,blossom=true) {
  const y=ground(x,z)-.08,direction=hash(seed)*6.283,h=(2.4+hash(seed+5)*.7)*scale;
  const a=[x,y,z],mid=[x+Math.cos(direction)*.28*scale,y+h*.70,z+Math.sin(direction)*.26*scale];
  limb(bark,a,mid,.16*scale);
  for(let i=0;i<4;i++){
   const ph=direction+i*1.77+hash(i+seed)*.35,rr=(.52+hash(i*7+seed)*.68)*scale;
   const bx=x+Math.cos(ph)*rr,bz=z+Math.sin(ph)*rr,by=y+h*(.75+hash(i+seed*9)*.37);
   const end=[bx,by,bz];
   limb(bark,mid,end,.073*scale);
   for(let k=0;k<(blossom?4:2);k++){
    const hue=blossom?warm[Math.floor(hash(k+seed*3+i*48)*warm.length)]:[0x557e53,0x496f43,0x719355][k%3];
    const r=(.45+hash(seed*5+i*13+k*7)*.38)*scale;
    put(k===0||z>-5?sphere:canopy,foliage,bx+Math.cos(k*1.7)*.38*scale,by+hash(k+seed+i*27)*.55*scale,bz+Math.sin(k*1.7)*.4*scale,r,r*.73,r*.89,.22*i,ph,0,hue);
   }
  }
 }
 for(let i=0;i<59;i++){
  const seed=i*13+20,z=13-hash(seed)*53;
  const s=i%2===0?-1:1,x=river(z)+s*(3.7+7.5*hash(seed+6));
  tree(x,z,.65+hash(seed+4)*.72,seed,true);
 }
 for(let i=0;i<24;i++){
  const seed=i*17+183,z=-58-hash(seed)*55, side=i%2===0?-1:1, x=side*(15+hash(seed+6)*20);
  tree(x,z,.65+hash(seed+4)*.7,seed,i%4===0);
 }
 // River cobbles, fixed cliff walls and tunnel vault: closed solid meshes.
 const stones=[0x566a65,0x757c64,0x626a64,0x8b866c,0x576763];
 for(let i=0;i<140;i++){
  const seed=i*17+4,z=15-hash(seed)*125,side=i%2===0?-1:1,x=river(z)+side*(2.42+hash(seed+6)*2.3);
  const s=.15+hash(seed+8)*.62;
  put(coarse,rock,x,ground(x,z)+s*.26,z,s,s*.62,s*.81,i,i*.7,0,stones[i%stones.length]);
 }
 for(let i=0;i<28;i++) {
  const z=-35-i*.93,edge=river(z),h=3.7+hash(87+i)*3.8;
  for(const s of [-1,1]){
   const n=i*3+s;
   put(sphere,rock,edge+s*(4.5+hash(n)*1.6),2+hash(n+4)*2.9,z,2.75+hash(n)*.84,h,1.85,.13,hash(n+14)*2,.15*s,stones[(n+20)%stones.length]);
  }
  if(i>=2&&i<=19) {
    const h=4.75+hash(i*87)*1.1;
    put(sphere,rock,edge+.4,h,z,4.6,1.5,1.9,0,i*.43,0,0x566361);
  }
 }
 // Mountain massifs in World space, with broad bases and scalloped summits.
 for(let i=0;i<47;i++){
  const seed=i*34+82,z=-14-hash(seed)*130,sign=i%2===0?-1:1;
  const x=sign*(17+hash(seed+5)*32),h=5+hash(seed+2)*17, w=4+hash(seed+9)*12;
  put(sphere,rock,x,.13*h,z,w,h,w*.74,hash(seed+5)*.4,hash(i)*6.2,sign*.15,
   [0x60796e,0x496b62,0x6d836e,0x657c78,0x587776][i%5]);
 }
 // Historic-style village: ridge roof volumes, terraced gardens and hand rails.
 const roofGeometry=new T.BufferGeometry();
 const rp=[-.5,0,-.5,.5,0,-.5,0,.39,-.5,-.5,0,.5,.5,0,.5,0,.39,.5];
 roofGeometry.setAttribute('position',new T.Float32BufferAttribute(rp,3));
 roofGeometry.setIndex([0,2,1,3,4,5,0,1,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,4]);
 roofGeometry.computeVertexNormals();
 const homes=[[8.2,-77,3.7,4.9],[13.3,-82,5.1,4],[8,-90,4.6,3.8],[14.5,-95,4.2,4.4],[22,-93,4.0,4.2],[15,-103,3.9,4.2],[-7.8,-83,4.6,4.6],[-8.8,-94,4.9,4.1]];
 for(const [x,z,w,d] of homes){
  const y=ground(x,z);
  put(box,plaster,x,y+.92,z,w,1.84,d,0,0,0);
  put(roofGeometry,roof,x,y+1.85,z,w+.57,w*.77,d+.55,0,0,0);
  put(box,roof,x,y+1.84+w*.29,z,.14,.13,d+.68);
  put(box,bark,x-.42,y+.70,z+d*.5+.014,.65,1.4,.045);
  put(box,dark,x+.67,y+1.17,z+d*.5+.018,1.1,.58,.04);
  for(let k=0;k<3;k++)put(box,bark,x+.32+k*.34,y+1.17,z+d*.5+.06,.055,.58,.065);
  for(let k=0;k<9;k++){
   const zz=z-d*.55+k*d*1.10/8;
   for(const side of [-1,1])limb(roof,[x,y+1.97+w*.30,zz],[x+side*(w/2+.21),y+1.86,zz],.045);
  }
  put(box,bronze,x-.88,y+1.58,z+d*.5+.20,.24,.38,.24);
 }
 for(let i=0;i<30;i++)for(let j=0;j<16;j++){
  const x=6.5+i*.55,z=-109-j*.65+Math.sin(i*.21)*1.28;
  const y=ground(x,z);
  put(coarse,leaf,x,y+.15,z,.13,.36,.1,.2,hash(i-j)*3,.1,
    [0xbcb660,0x9bab50,0x83973d,0x9aaf62][(i+j)%4]);
 }
 for(let i=0;i<16;i++){
  const x=river(-76)-3.2+i*.42,z=-76,y=1.0+.20*Math.sin(i/15*Math.PI);
  put(box,bark,x,y,z,.45,.13,1.13);
  if(i%3===0)for(const s of [-1,1]){
   put(box,bark,x,y+.41,z+s*.58,.11,.83,.11);
   if(i<15)put(box,bark,x+.65,y+.74,z+s*.57,1.44,.12,.11);
  }
 }
 // Small reed raft at the grove viewpoint and autumnal grasses under trees.
 const raftX=river(.0)+.36;
 for(let i=0;i<5;i++)put(box,bark,raftX+i*.21-.43,-.07,0,.214,.13,3.1,0,.08,0);
 limb(bark,[raftX,.02,1.42],[raftX+.55,.88,.24],.035);
 for(let i=0;i<239;i++){
  const z=10-hash(i*11+19)*119,x=river(z)+(i%2?-1:1)*(2.6+hash(i*3+691)*9.7),y=ground(x,z);
  const h=.16+hash(i*34+1)*.56;
  put(coarse,i%3?leaf:grass,x,y+h*.41,z,.08,h,.12,.1,hash(i)*2,.3,i%3?0x87965a:null);
 }
 for(const {g,m,mats,colors} of groups.values()){
  const mesh=new T.InstancedMesh(g,m,mats.length);
  const hasColor=colors.some(c=>c!==null);
  for(let i=0;i<mats.length;i++){mesh.setMatrixAt(i,mats[i]);if(hasColor)mesh.setColorAt(i,new T.Color(colors[i]??0xffffff));}
  mesh.computeBoundingSphere();world.add(mesh);
 }
 // Falling petals: world-space points, not camera-facing mountain/tree planes. No face tracking.
 const petal=new T.BufferGeometry(), n=135, data=new Float32Array(n*3), seeds=[];
 for(let i=0;i<n;i++){const z=12-hash(i*51+1)*47;seeds.push([river(z)+(hash(i+9)-.5)*16,z,hash(i*9+42)*6,hash(i*41+8)])}
 petal.setAttribute('position',new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage));
 const dust=new T.Points(petal,new T.PointsMaterial({color:0xffc2c5,size:.085,transparent:true,opacity:.82,depthWrite:false}));
 dust.frustumCulled=false;world.add(dust);
 function frame(t){
  water.uniforms.t.value=t;
  for(let i=0;i<n;i++){
   const [x,z,y,seed]=seeds[i];
   data[3*i]=x+Math.sin(t*.9+seed*39)*.48;
   data[3*i+1]=.18+(y-t*(.18+seed*.08)%6+6)%6;
   data[3*i+2]=z+Math.cos(t*.58+seed*17)*.63;
  }
  petal.attributes.position.needsUpdate=true;
 }
 return {world,frame};
}
