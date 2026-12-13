// Original procedural geometry; no data or material from JimLiu's project.
export const STAGES=[
 {position:[-1.07,1.57,7.25],target:[.76,1.35,-15]},
 {position:[1.45,1.63,-44],target:[-.9,2.25,-76]},
 {position:[3.7,3.18,-70.2],target:[9.9,1.85,-94]},
];
const river=z=>1.25*Math.sin((z-1)*.094)+.64*Math.sin((z+2)*.20);
const creekWidth=z=>1.82+.32*Math.sin(z*.093)+.19*Math.cos(z*.204);
const smooth=(a,b,n)=>{const t=Math.min(1,Math.max(0,(n-a)/(b-a)));return t*t*(3-2*t);}
const slope=(x,z)=>.15*Math.sin(x*.28+z*.08)+.18*Math.sin(z*.186)+Math.min(5,Math.max(0,(Math.abs(x)-20)*.25));
const ground=(x,z)=>{
 const edge=Math.abs(x-river(z)), w=creekWidth(z), k=edge-w;
 const shelf=.69*smooth(-.29,1.46,k)+.28*smooth(1.5,9,k)-.88;
 return slope(x,z)*smooth(-.1,2,k)+shelf-.30*(1-smooth(-1.5,0,k));
}
const hash=n=>{const a=Math.sin(n*124.173+8.751)*12727.853;return a-Math.floor(a)};
export function buildLandscape(T){
 const world=new T.Group(), groups=new Map(), treeShade=[];
 const temp=new T.Object3D();
 const material=(c)=>new T.MeshLambertMaterial({color:c});
 const earth=material(0xa18a64), bark=material(0x665747), grass=material(0x84935d),white=material(0xffeac4), dark=material(0x38382f);
 const bush=material(0x446049), plaster=material(0xd9c49e), bronze=material(0xb46236), roof=material(0x414d52);
 const foliage=material(0xffffff), rock=material(0xffffff), leaf=material(0xffffff);
 const sphere=new T.IcosahedronGeometry(1,1), coarse=new T.IcosahedronGeometry(1,0), canopy=new T.SphereGeometry(1,7,4), twig=new T.CylinderGeometry(.65,1,1,6);
 const fineTwig=new T.CylinderGeometry(.58,1,1,4);
 const box=new T.BoxGeometry(1,1,1), groundColors=new T.Color(), q=new T.Quaternion();
 function grain(seed,mode) {
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#e8e8e8';ctx.fillRect(0,0,128,128);
  for(let i=0;i<2300;i++){
   const n=i*17+seed,x=hash(n)*128,y=hash(n+7)*128,a=.06+hash(n+2)*.24;
   ctx.fillStyle=hash(n+8)>.48?'rgba(31,37,31,'+a+')':'rgba(255,255,250,'+a+')';
   const r=(.3+hash(n+11)*1.95);
   ctx.fillRect(x,y,mode==='stone'?r*(2+hash(n+3)*6):r, mode==='wood'?3*r:r*.8);
  }
  const t=new T.CanvasTexture(canvas);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;
  return t;
 }
 // Paint and grain are locally authored, repeatable and mip-mapped.
 bark.map=grain(11,'wood'); rock.map=grain(24,'stone'); roof.map=grain(87,'stone');
 plaster.map=grain(51,'dust');
 const rgeo=new T.SphereGeometry(1,12,7);
 const rp0=rgeo.attributes.position;
 for(let i=0;i<rp0.count;i++){
  const x=rp0.getX(i),y=rp0.getY(i),z=rp0.getZ(i),phi=Math.atan2(z,x);
  const factor=(1.03+.11*Math.sin(phi*5+y*5)+.055*Math.cos(phi*9-y*12))* (1-.35*Math.max(0,y));
  rp0.setXYZ(i,x*factor+.33*y+.06*Math.sin(y*7),y*(1+.06*Math.cos(phi*4)),z*factor+.12*y);
 }
 rgeo.computeVertexNormals();
 const ridge=new T.SphereGeometry(1,13,8);
 const rr=ridge.attributes.position;
 for(let i=0;i<rr.count;i++){
  const y=(rr.getY(i)+1)*.5,x=rr.getX(i),z=rr.getZ(i),a=Math.atan2(z,x);
  const squeeze=(1-y*.43)*(1+.22*Math.cos(a*3+y*3.1)+.10*Math.cos(a*7-y*4.8));
  rr.setXYZ(i,x*squeeze+(y*y*.35),y*(.91+.07*Math.cos(a*2)*Math.sin(Math.PI*y)),z*squeeze+.12*y);
 }
 ridge.computeVertexNormals();
 // Small true five-petal meshes, reserved for foreground branches.
 const flower=new T.BufferGeometry(),fp=[0,.015,0], fi=[];
 for(let i=0;i<5;i++){
  const theta=i*Math.PI*.4,a=1+i*3,c=Math.cos(theta),d=Math.sin(theta);
  for(const [u,v,h] of [[.31,-.38,.13],[.96,0,.24],[.31,.38,.13]])fp.push(u*c-v*d,h,u*d+v*c);
  fi.push(0,a+1,a,0,a+2,a+1);
 }
 flower.setAttribute('position',new T.Float32BufferAttribute(fp,3));flower.setIndex(fi);flower.computeVertexNormals();
 const petalsMat=new T.MeshLambertMaterial({color:0xffffff,side:T.DoubleSide,forceSinglePass:true});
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
  const p=batch(r<.059?fineTwig:twig,m,mid.z);p.mats.push(temp.matrix.clone());p.colors.push(null);
 }
 // A sculpted terrain mesh shared between banks, village and terraces.
 const pos=[],colors=[],tri=[],uv=[];
 const soil=new T.Color(0xa99a76), meadow=new T.Color(0x99a971), shadows=new T.Color(0x63825e), sand=new T.Color(0xcfba98), dz=1.8,nx=71,nz=95;
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const u=(i-(nx-1)/2),x=Math.sign(u)*(.6*Math.abs(u)+.024*u*u),z=28-j*dz,y=ground(x,z),e=Math.abs(x-river(z));
  pos.push(x,y,z);uv.push(x*.8,z*.8);
  const d=e-creekWidth(z);
  const cv=.36+.22*Math.sin(x*.47+z*.42)*Math.sin(x*.11-z*.23)+.2*hash(i+j*471);
  groundColors.copy(meadow).lerp(shadows,cv).lerp(soil,.13);
  if(d<2.6)groundColors.lerp(sand,(1-smooth(.04,2.45,d))*.78);
  const track=6.0+Math.sin(z*.16)*2.5;
  if(z<-64)groundColors.lerp(soil,(1-smooth(.4,1.7,Math.abs(track-x)))*.66);
  if(z<-35&&z>-62)groundColors.lerp(shadows,.36*(1-smooth(2.9,7,d)));
  groundColors.multiplyScalar(.84+.16*smooth(-.12,.89,y)+.045*Math.sin(z*4+x*7));
  colors.push(groundColors.r,groundColors.g,groundColors.b);
  if(i&&j){const d=j*nx+i,b=d-nx;tri.push(b-1,b,d,b-1,d,d-1)}
 }
 const landscape=new T.BufferGeometry();
 landscape.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 landscape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 landscape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 landscape.setIndex(tri);landscape.computeVertexNormals();
 world.add(new T.Mesh(landscape,new T.MeshLambertMaterial({vertexColors:true,map:grain(79,'dust')})));
 // River follows the generated channel. Waves use world-space coordinates,
 // without a reflection pass or eye-dependent billboard effects.
 const wp=[],ix=[],ws=[];
 for(let j=0;j<190;j++){
  const z=28-j*.9,x=river(z),r=creekWidth(z)+1.10;
  wp.push(x-r,-.39,z,x+r,-.39,z);ws.push(-r,r);
  if(j){const i=j*2;ix.push(i-2,i-1,i+1,i-2,i+1,i);}
 }
 const wg=new T.BufferGeometry();wg.setAttribute('position',new T.Float32BufferAttribute(wp,3));wg.setIndex(ix);wg.setAttribute('stream',new T.Float32BufferAttribute(ws,1));
 const water=new T.ShaderMaterial({
  uniforms:{t:{value:0}},
  vertexShader:`attribute float stream; varying vec3 w; varying float edge;void main(){edge=stream;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 w;varying float edge;uniform float t;
  void main(){
   vec3 view=normalize(cameraPosition-w);
   float z=w.z, x=w.x;
   float rv=sin(z*4.3+x*19.+t*.51)+sin(z*12.1-x*3.5+t*.89)*.35;
   float flutter=sin(z*2.2-x*15.2+rv*.42-t*.20);
   float streak=sin(z*8.2 + flutter*.78 + x*2.6 + .58*sin(z*2.17+x*13.1))*.5+.5;
   float reflectance=.28+.72*pow(1.-abs(view.y),3.);
   float margin=smoothstep(.95,2.45,abs(edge));
   float blossomWash=(.5+.5*sin(z*.47+edge*3.6+flutter*.36))*margin*smoothstep(-36.,-15.,z);
   float gleam=pow(streak,7.)*(.55+.45*sin(z*.68+x*4.+rv))*.086;
   vec3 c=mix(vec3(.074,.17,.135),vec3(.30,.434,.365),reflectance);
   c=mix(c,vec3(.25,.172,.14),margin*(.22+.38*blossomWash));
   c+=gleam*vec3(.42,.57,.55);
   float under=(1.-smoothstep(-62.,-35.,z))*smoothstep(-70.,-56.,z);
   c*=1.-.51*under;
   float d=length(cameraPosition-w);
   c=mix(c,vec3(.55,.60,.50),1.-exp(-d*.008));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,
 });
 world.add(new T.Mesh(wg,water));
 const warm=[0xf0b6b3,0xcf8993,0xffd7c5,0xf8bdba,0xf5cfb6,0xe4a4b2,0xd198a3];
 function tree(x,z,scale,seed,blossom=true) {
  const y=ground(x,z)-.12,d=hash(seed)*6.283,h=(2.95+hash(seed+5)*1.42)*scale;
  const shift=(.28+hash(seed+14)*.55)*scale,ax=Math.cos(d),az=Math.sin(d);
  treeShade.push([x+.38*scale,z-.28*scale,scale]);
  const a=[x,y,z],base=[x+ax*shift*.27,y+h*.31,z+az*shift*.27];
  const mid=[x+ax*shift,y+h*.57,z+az*shift], top=[x+ax*shift*1.16,y+h*.81,z+az*shift*.95];
  limb(bark,a,base,.17*scale);limb(bark,base,mid,.124*scale);limb(bark,mid,top,.081*scale);
  const nearby=z>-16;
  for(let i=0;i<(nearby?5:4);i++){
   const ph=d+i*2.38+hash(i+seed)*.35,rr=(.92+hash(i*7+seed)*.75)*scale;
   const dx=Math.cos(ph),dz=Math.sin(ph),bx=x+dx*rr,bz=z+dz*rr,by=y+h*(.72+hash(i+seed*9)*.30);
   const node=[bx-dx*.35*scale,by-.36*scale,bz-dz*.35*scale];
   limb(bark,i%3===0?mid:top,node,.046*scale);
   for(let k=0;k<3;k++){
    const spin=ph+k*1.57, offset=(.26+k*.18)*scale;
    const tx=bx+Math.cos(spin)*offset,ty=by+(.13*hash(i+seed+k*33)-.1+k*.16)*scale,tz=bz+Math.sin(spin)*offset;
    limb(bark,node,[tx,ty,tz],.020*scale);
    const r=(.24+hash(seed*5+i*13+k*7)*.34)*scale;
    const tint=blossom?warm[(k+i)%warm.length]:[0x507654,0x5d8054,0x779261][k];
    if(blossom&&nearby){
     // Small overlapping crowns leave open gaps between the individual branch tips.
     for(let m=0;m<(z>-5?5:4);m++){
      const phi=m*2.4+i*1.2+k*.78, rad=m===0?0:r*(.38+.34*hash(m+seed+k*23));
      const r2=r*(.30+.27*hash(seed+m*19+i*11));
      put(coarse,foliage,tx+Math.cos(phi)*rad,ty+.07*scale+r*.39*hash(seed+m*3),tz+Math.sin(phi)*rad,r2,r2*.48,r2*.76,m*.44,phi,.27,warm[(k+i+m)%warm.length]);
     }
    }else put(canopy,foliage,tx,ty+.06*scale,tz,r,r*.53,r*.75,.22*i,spin,.22,tint);
    if(blossom&&z>-13)for(let j=0;j<(z>-4?5:3);j++){
     const theta=j*2.40+k*1.05+i*.27,fx=tx+Math.cos(theta)*r*.97,fz=tz+Math.sin(theta)*r*.84;
     const fy=ty+r*(.14+hash(seed+j*3+i*83+k*8)*.67), sz=(.074+hash(seed+j*31+k*8)*.06)*scale;
     put(flower,petalsMat,fx,fy,fz,sz,sz,sz,.2+hash(j+i*8)*2.8,theta,theta*.38,warm[(i+j+k*2)%warm.length]);
    }
   }
  }
 }
 // Intentionally frame an open, bending waterway with close branches. Further
 // crowns stay smaller and are layered at irregular depths, not in two rows.
 tree(-4.15,4.05,1.19,571,true);tree(4.5,-1.2,1.14,658,true);tree(-5.5,-9.6,1.07,603,true);
 for(let i=0;i<44;i++){
  const seed=i*13+20,z=11-hash(seed)*51;
  const sign=i%2===0?-1:1,x=river(z)+sign*(4.45+10.8*hash(seed+6));
  tree(x,z,.61+hash(seed+4)*.65,seed,true);
 }
 for(let i=0;i<24;i++){
  const seed=i*17+183,z=-58-hash(seed)*55, side=i%2===0?-1:1, x=side*(15+hash(seed+6)*20);
  tree(x,z,.65+hash(seed+4)*.7,seed,i%4===0);
 }
 // River cobbles, fixed cliff walls and tunnel vault: closed solid meshes.
 const stones=[0x626f65,0x777e70,0x6b7266,0x8e8877,0x646f66];
 for(let i=0;i<140;i++){
  const seed=i*17+4,z=15-hash(seed)*125,side=i%2===0?-1:1,x=river(z)+side*(2.42+hash(seed+6)*2.3);
  const s=.15+hash(seed+8)*.62;
  put(coarse,rock,x,ground(x,z)+s*.26,z,s,s*.62,s*.81,i,i*.7,0,stones[i%stones.length]);
 }
 // The opening is a textured split rock sill. Columns are interlocked
 // individual solids, with smaller strata and moss breaking their edges.
 for(let i=0;i<24;i++){
  const z=-35-i*1.16,edge=river(z),h=2.3+hash(87+i)*2.2;
  const end=smooth(-66,-58,z)*smooth(-34,-42,z);
  for(const side of [-1,1]){
   const n=i*3+side, x=edge+side*(3.66+hash(n)*1.52),y=1.8+hash(n+4)*1.91;
   put(rgeo,rock,x,y,z,1.88+hash(n)*.94,h,1.67,.19,hash(n+14)*1.8,.18*side,stones[(n+20)%stones.length]);
   if(i%2===0){
    put(rgeo,rock,x+side*.27,y-1.6,z-.47,1.70,.52,1.1,.41,hash(n)*1.3,0,0x6f7866);
    put(coarse,bush,x-side*1.30,ground(x-side*1.30,z)+.12,z,.68,.34,.58,0,hash(n)*6,0,0x77895d);
   }
  }
  if(i>1&&i<19) {
    const h=4.62+hash(i*87)*.76+.3*(1-end);
    put(rgeo,rock,edge+.18,h,z,3.43,1.48,1.48,.12,i*.37,0,0x606963);
    if(i%3===0)put(coarse,rock,edge-1.2,h-.63,z+.3,1.02,.68,1.15,.3,i,0,0x747d71);
  }
 }
 // Volumetric peaks: serrated hill groups and misty far ridges; no billboards.
 for(let i=0;i<34;i++){
  const seed=i*34+82,z=-22-hash(seed)*122,sign=i%2===0?-1:1;
  const x=sign*((z<-64?28:20)+hash(seed+5)*33),h=(z<-64?8:10)+hash(seed+2)*22,w=4+hash(seed+9)*13;
  put(ridge,rock,x,-2.5,z,w,h,w*.79,hash(seed+5)*.1,hash(i)*6.2,sign*.055,
   [0x789083,0x5c766a,0x71806f,0x7c908b,0x657f76][i%5]);
 }
 for(let i=0;i<9;i++){
  const x=(i-4)*21,z=-120-17*hash(i+17),w=16+13*hash(i*12);
  put(ridge,rock,x,-4,z,w,19+22*hash(i*45+9),w*.52,0,hash(i)*6,0,0x869b97);
 }
 // Historic-style village: ridge roof volumes, terraced gardens and hand rails.
 function eaveY(u,v) {
  const a=Math.abs(u)*2,b=Math.abs(v)*2;
  return .33*(1-Math.pow(a,1.47))+.058*Math.pow(a,6)+.064*Math.pow(a,3)*Math.pow(b,7);
 }
 const roofGeometry=new T.BufferGeometry(), rp=[],ri=[],ru=[];
 const nU=25,nV=21;
 for(let j=0;j<nV;j++)for(let i=0;i<nU;i++){
  const u=i/(nU-1)-.5,v=j/(nV-1)-.5;
  rp.push(u,eaveY(u,v)+.008*Math.cos(j*Math.PI),v);ru.push(u*2+.5,v*3+.5);
  if(i&&j){const d=j*nU+i,b=d-nU;ri.push(b-1,d,b,b-1,d-1,d);}
 }
 roofGeometry.setAttribute('position',new T.Float32BufferAttribute(rp,3));
 roofGeometry.setAttribute('uv',new T.Float32BufferAttribute(ru,2));
 roofGeometry.setIndex(ri);roofGeometry.computeVertexNormals();
 const gable=new T.BufferGeometry(),gp=[],gi=[];
 for(const sign of [-1,1]){
  const start=gp.length/3;
  for(let i=0;i<=20;i++){
   const u=(i/20-.5)*.91;
   gp.push(u,-.018,sign*.455,u,eaveY(u,sign*.455)-.008,sign*.455);
   if(i){const b=start+(i-1)*2;gi.push(b,b+1,b+2,b+2,b+1,b+3);}
  }
 }
 gable.setAttribute('position',new T.Float32BufferAttribute(gp,3));gable.setIndex(gi);gable.computeVertexNormals();
 const gableWall=new T.MeshLambertMaterial({color:0xb9a381,side:T.DoubleSide,forceSinglePass:true});
 const roofSurface=new T.MeshLambertMaterial({color:0x48535a,map:roof.map,side:T.DoubleSide,forceSinglePass:true});
 const clay=material(0xa39070), trim=material(0x71573e), faded=material(0xa98653);
 const homes=[[8.6,-78,3.7,4.9],[14.2,-83,5.0,4],[8.8,-90,4.6,3.8],[16.1,-96,4.2,4.4],[22,-93,4.0,4.2],[15,-103,3.9,4.2],[-7.8,-83,4.6,4.6],[-8.8,-94,4.9,4.1]];
 for(const [x,z,w,d] of homes){
  const y=ground(x,z)-.04, yh=y+2.01, gy=y+.39, rw=w+.8, rd=d+.79, rh=w*.76;
  put(box,earth,x,y+.25,z,w+.25,.48,d+.24);
  put(box,plaster,x,y+1.19,z,w,1.68,d);
  put(box,trim,x,y+1.95,z,w+.16,.13,d+.15);
  put(gable,gableWall,x,yh,z,rw,rh,rd);
  put(roofGeometry,roofSurface,x,yh,z,rw,rh,rd,0,0,0);
  for(const side of [-1,1]){
   const zz=z+side*rd*.458;
   put(box,trim,x,yh+rh*.10,zz,.075,rh*.23,.058);
   for(const sx of [-1,1]){
    const p1=[x+.048*sx,yh+rh*.22,zz],p2=[x+.29*rw*sx,yh+rh*.025,zz];
    limb(trim,p1,p2,.038);
   }
  }
  limb(roof,[x,yh+.36*rh,z-rd*.53],[x,yh+.36*rh,z+rd*.53],.105);
  for(const s of [-1,1]){
   const fz=z+s*d*.51;
   for(const xx of [-.47,-.16,.17,.47])put(box,trim,x+xx*w,y+1.13,fz,.11,1.62,.11);
   put(box,trim,x,y+.46,fz,w,.10,.09);
   put(box,trim,x,y+1.75,fz,w,.10,.09);
   put(box,dark,x-.14*w,y+1.08,fz,.92,1.46,.09);
   put(box,dark,x+.27*w,y+1.26,fz,1.00,.66,.094);
   put(box,faded,x-.14*w+.03,y+1.05,fz+s*.021,.72,1.36,.105);
   for(const o of [-.32,0,.32])put(box,trim,x+.27*w+o,y+1.26,fz+s*.035,.07,.66,.092);
   for(const o of [-.24,0,.24])put(box,trim,x+.27*w,y+1.26+o,fz+s*.035,1.0,.051,.09);
   for(const k of [-1,1]){
    put(box,bark,x+k*w*.5,y+1.13,z,.104,1.6,d,.01);
    const ex=x+k*rw*.495;
    limb(roof,[ex,yh+.06*rh,z-rd*.46],[ex,yh+.06*rh,z+rd*.46],.065);
    limb(roof,[ex,yh+.124*rh,z-rd*.5],[ex,yh+.06*rh,z-rd*.43],.051);
    limb(roof,[ex,yh+.124*rh,z+rd*.5],[ex,yh+.06*rh,z+rd*.43],.051);
   }
  }
  for(let k=0;k<3;k++){
   put(box,clay,x-.14*w,y+.10+k*.13,z+d*.51+(2-k)*.18,.95,.24,.43);
  }
  put(box,bronze,x-.88,y+1.78,z+d*.5+.23,.17,.31,.20);
  put(box,clay,x-.92,y+1.58,z+d*.5+.23,.21,.08,.23);
 }
 // Paddy ridges and shallow beds set off the roofs in separate layers.
 for(const [cx,z,angle] of [[13.9,-76,.13],[8.9,-85,.07],[12.4,-104,.12],[5.85,-94,.28],[14.8,-111,-.04]]){
  for(let j=0;j<8;j++){
   const px=cx+j*.54,y=ground(px,z)+.016;
   put(box,earth,px,y,z,.16,.10,4.4,0,angle,0);
   for(let k=0;k<12;k++){
    const zz=z+(k-6)*.35,xx=px+(zz-z)*angle,yy=ground(xx,zz);
    put(coarse,leaf,xx,yy+.085,zz,.084,.195,.107,0,k,0,[0x929a56,0x9eac5a,0x72874d,0xc0ad60][(j+k)%4]);
   }
  }
 }
 for(let i=0;i<7;i++){
  const x=4.6+i*.42,z=-75,cH=ground(x,z);
  put(rgeo,rock,x,cH+.026,z,.22,.10,.28,0,i,0,0x8c8d76);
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
 for(let i=0;i<7;i++){
  const x=raftX+i*.14-.44, len=2.90-Math.abs(i-3)*.11;
  limb(trim,[x,-.34,-len*.45],[x+.11,-.33,len*.52],.075);
 }
 for(const z of [-.91,.84])limb(earth,[raftX-.48,-.244,z],[raftX+.50,-.244,z+.09],.064);
 limb(bark,[raftX-.12,-.33,1.42],[raftX+.58,.79,.24],.028);
 put(sphere,clay,raftX+.14,-.14,-.48,.17,.17,.16,.17,.25,0);
 const reedsGeometry=new T.BufferGeometry(), blade=[],blades=[],bi=[];
 function makeBlade(x,z,h,w,dx,dz,turn) {
  const c=Math.cos(turn),s=Math.sin(turn),a=blade.length/3;
  blade.push(x-w*c,0,z-w*s,x+w*c,0,z+w*s,x+dx*.41+w*.63*c,h*.58,z+dz*.41+w*.63*s,x+dx*.41-w*.63*c,h*.58,z+dz*.41-w*.63*s,x+dx,h,z+dz);
  blades.push(.44,.55,.37,.50,.58,.37,.82,.83,.59,.70,.76,.54,.90,.88,.64);
  bi.push(a,a+1,a+2,a,a+2,a+3,a+3,a+2,a+4);
 }
 for(let i=0;i<8;i++){
  const a=i*2.41,r=.035+hash(i+7)*.12,h=.28+hash(i+3)*.39;
  makeBlade(Math.cos(a)*r,Math.sin(a)*r,h,.014+hash(i+8)*.018,Math.cos(a)*h*.38,Math.sin(a)*h*.38,a+.87);
 }
 reedsGeometry.setAttribute('position',new T.Float32BufferAttribute(blade,3));
 reedsGeometry.setAttribute('color',new T.Float32BufferAttribute(blades,3));
 reedsGeometry.setIndex(bi);reedsGeometry.computeVertexNormals();
 const reeds=new T.MeshLambertMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide,forceSinglePass:true});
 const thinBlooms=new T.MeshLambertMaterial({color:0xf3cfaa,side:T.DoubleSide,forceSinglePass:true});
 for(let i=0;i<325;i++){
  const z=11-hash(i*11+19)*118,bank=creekWidth(z),sign=i%2?-1:1;
  const x=river(z)+sign*(bank+.55+hash(i*3+691)*(i%4===0?11:2.9)),y=ground(x,z);
  const h=.55+hash(i*34+1)*.7;
  put(reedsGeometry,reeds,x,y-.04,z,h,h*(i%6?.65:1.45),h,0,hash(i)*6,0,[0xb2aa66,0x9bac6b,0xacba77,0xc9b674][i%4]);
  if(i<115&&z>-9&&i%2===0){
   for(let j=0;j<3;j++){
    const bx=x+(hash(i+j*39)-.5)*.75,bz=z+(hash(i*31+j)-.5)*.86,by=ground(bx,bz);
    put(flower,thinBlooms,bx,by+.03,bz,.039,.055,.048,.2*j,hash(i-j)*4,.1);
   }
  }
 }
 // Low-frequency contact and canopy shadow in the same terrain vertex buffer.
 // Work is done once during generation; no real-time shadow maps or extra draw passes.
 const terrainColor=landscape.attributes.color;
 for(let i=0;i<pos.length;i+=3){
  const x=pos[i],z=pos[i+2];
  let shade=0;
  for(const [sx,sz,count] of treeShade){
   const d=((x-sx)/1.48)**2+(z-sz)**2;
   if(d<count*count*4)shade=Math.max(shade,.30*(1-smooth(.025*count*count,4*count*count,d)));
  }
  if(shade>0)terrainColor.setXYZ(i/3,colors[i]*(1-shade),colors[i+1]*(1-shade*.82),colors[i+2]*(1-shade*.79));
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
 const moteMap=typeof document!=='undefined'?(()=>{
  const cv=document.createElement('canvas');cv.width=cv.height=32;
  const c=cv.getContext('2d');c.fillStyle='#fff9ec';c.beginPath();
  c.ellipse(16,16,5.4,10,.56,0,Math.PI*2);c.fill();
  return new T.CanvasTexture(cv);
 })():null;
 const dust=new T.Points(petal,new T.PointsMaterial({color:0xffcdc9,size:.074,map:moteMap,transparent:true,opacity:.84,depthWrite:false}));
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
