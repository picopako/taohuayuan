import {mobileRenderer} from '../fast.mjs?v=4';
import {loadMaps} from './load.js';
import {World} from './world.js?v=4';
const vert="layout(location=0) in vec4 coord;\nlayout(location=1) in vec4 nrm;\nlayout(location=2) in vec4 tint;\nlayout(location=3) in vec2 rawUV;\nlayout(location=4) in vec3 moved;\nlayout(location=5) in vec3 flex;\nuniform vec4 origin,stepSize;\nuniform highp sampler2D matrices,materials;\nuniform mat4 vp;\nout vec3 P,N,albedo,local;\nout vec2 uv;\nout vec4 layer;\nvoid main(){\n  int id=int(origin.w)+gl_InstanceID;\n  ivec2 k=ivec2(3*(id%512),id/512);\n  vec4 a=texelFetch(matrices,k,0);\n  vec4 b=texelFetch(matrices,k+ivec2(1,0),0);\n  vec4 c=texelFetch(matrices,k+ivec2(2,0),0);\n  mat3 m=mat3(a.xyz,vec3(a.w,b.xy),vec3(b.zw,c.x));\n  local=stepSize.w>.5?moved:origin.xyz+stepSize.xyz*coord.xyz;\n  vec3 normal=stepSize.w>.5?flex:nrm.xyz;\n  P=m*local+c.yzw;\n  N=m*(normal/max(vec3(1.e-18),vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));\n  layer=texelFetch(materials,ivec2(int(coord.w),0),0);\n  albedo=tint.rgb*tint.rgb;\n  uv=rawUV;\n  gl_Position=vp*vec4(P,1.);\n}\n";
import {glPalette} from './palette.js';
const common="uniform vec4 sun,light,weather;\nuniform vec3 eye;\nuniform vec4 soles[4];\nuniform float time,plane;\nuniform mat4 shadowMatrix;\nuniform highp sampler2DShadow shadows;\nuniform highp sampler2DArray maps;\nuniform vec2 resolution,zrange;\nfloat sat(float x){return clamp(x,0.,1.);}\nfloat sq(float x){return x*x;}\nfloat noise2(vec2 a){\n  vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);\n  vec4 s=i.xyxy+vec4(0.,0.,1.,1.);\n  s=mod(s,289.);s=(s*34.+1.)*s;\n  vec4 n=mod(s.xzxz+s.yyww,289.);n=fract(n*(34.*n+1.)/41.);\n  return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);\n}\nfloat fbm(vec2 p){return .59*noise2(p)+.27*noise2(p*2.4)+.14*noise2(p*5.31);}\nfloat distanceZ(float z){return zrange.x*zrange.y/(zrange.y-z*(zrange.y-zrange.x));}\n/*PALETTE*/\nvec3 sky(vec3 ray){return studioSky(ray);}\nvec3 haze(vec3 color,vec3 pos,vec3 d,float len){\n  if(RAIN)return rainAir(color,pos,d,len);\n  if(INK)return inkAir(color,pos,len);\n  if(QICHUN)return springHaze(color,pos,d,len);\n  float damp=sat(1.-sun.w*.215);\n  float density=.0022+damp*.0091;\n  float fog=max(0.,len-1.62)*density*(.141+.859*smoothstep(18.,114.,len));\n  fog*=.65+.35*exp(-.038*max(0.,pos.z));\n  if(len>37.)fog+=smoothstep(38.,167.,len)*(.09+.43*fbm(pos.xy*.016+vec2(.005,-.002)*time))*exp(-.058*max(0.,pos.z));\n  if(time>218.64&&time<224.43&&pos.y<10.)\n    fog+=smoothstep(218.69,224.2,time)*(1.-.273*(1.-smoothstep(14.,30.,len))*(1.-smoothstep(221.8,223.8,time)))*.089*max(0.,len-1.2)*(.44+1.08*fbm((pos.xy-.41*d.xy*len)*.089+vec2(-.113,.041)*time));\n  fog*=1.-.67*(1.-smoothstep(10.,28.,length(pos.xy-vec2(-25.6,97.9))))*smoothstep(23.,40.,len);\n  vec3 air=vec3(.423,.678,.99)*light.w+light.rgb*sun.w*(.021+.21*pow(sat(dot(d,sun.xyz)),3.2));\n  if(pos.x> -65.&&(pos.y<38.||pos.y>67.)){\n    float veil=min(44.,max(0.,len-2.))*(.000105+.00039*sat(dot(d,sun.xyz)))*(.42+.32*exp(-.14*max(0.,pos.z)));\n    color+=veil*light.rgb*sun.w;\n  }\n  return mix(color,air,1.-exp(-fog));\n}\nuniform float eps;\nfloat shadeLight(vec3 p,vec3 n){\n  vec3 q=(shadowMatrix*vec4(p+n*eps*.87,1.)).xyz*.5+.5;\n  if(any(lessThan(q,vec3(.001)))||any(greaterThan(q,vec3(.999))))return 1.;\n  q.z-=eps*(.0028+.0024*(1.-abs(dot(n,sun.xyz))));\n  vec2 delta=vec2(.61/2048.,.29/2048.);\n  return .25*(texture(shadows,q+vec3(delta,0.))+texture(shadows,q-vec3(delta,0.))+\n              texture(shadows,q+vec3(delta.y,-delta.x,0.))+texture(shadows,q-vec3(delta.y,-delta.x,0.)));\n}\n";
const flowers="// Matching blender/web/canopy.py. No camera-facing geometry. UV 0,0 is\n// reserved for unmodified geometry such as the real macro blossoms.\nvec2 bloomCell(vec2 uv) {\n    vec2 p = (fract(uv) - .0625) * (8.0/7.0);\n    if (uv.y > 2.0 && uv.x < 3.0) {\n        p *= uv.y > 3.0 ? 4.0 : 2.0;\n        vec2 k = floor(p);\n        p = fract(p);\n        bool flipCell = p.x + p.y > 1.0;\n        if (flipCell) p = 1.0-p;\n        // The asymmetric lean belongs to the petals. Offsetting a folded\n        // leaf this way would lop off its pointed tip at the cell boundary.\n        if (uv.x < 2.0) {\n            vec2 skew = fract(k*vec2(.61,.34) + k.yx*vec2(.29,.57)) - .5;\n            p += skew * vec2(.19,.16) * (1.6 - 2.4*p.y) * (flipCell ? -1.0 : 1.0);\n        }\n    }\n    return vec2(p.x + .5*p.y - .5,p.y);\n}\n\nfloat petalAxis(vec2 p) {\n    return max(p.y, max(dot(p,vec2(.951057,.309017)),dot(p,vec2(.587785,-.809017))));\n}\n\nfloat forestGrain(vec2 p) {\n    vec2 q = floor(mat2(34.7,-13.65,13.65,34.7)*p);\n    return fract(dot(q,vec2(.06177,.7721))*(.6366+dot(q,vec2(.09374,.1291))));\n}\n\nbool discardBloom(vec2 uv) {\n    if (uv.x < 1.0 || uv.y < 1.0) return false;\n    if (uv.x > 3.0 && (uv.y < 2.0 || uv.y > 3.0)) {\n        // Encoded, object-space boughs. The far hills have a cheaper\n        // boundary and no subpixel pinholes to sparkle under movement.\n        vec2 p = (fract(uv)-vec2(.5,.375))*4.;\n        float rr = dot(p,p);\n        if (rr > 1.) return true;\n        if (uv.y > 3.) return rr > .66+.126*forestGrain(p);\n        float grain = forestGrain(p);\n        float tuft = noise2(p*4.6+vec2(3.49,2.82));\n        return rr > .19+.85*tuft+.20*grain || (grain<.106 && tuft<.51);\n    }\n    if (uv.x > 3.0) {\n        // A distant bamboo spray is a tapered row of curved blades on\n        // a single twig. Coordinates run back from its outermost node.\n        vec2 f = (fract(uv)-.0625)*(8.0/7.0);\n        if (f.y < .024) return false;\n        float d = f.y/max(.01,1.-f.x);\n        float blade = abs(fract(6.35*(f.x+.112*f.y*f.y))-.5);\n        return blade > 1.08*d*(1.-d);\n    }\n    vec2 p = bloomCell(uv);\n    if (uv.x > 2.0) {\n        float u = p.y*(1.-p.y);\n        float arch = .023*u*(1.4-3.*p.y);\n        return abs(p.x-arch) > u*(.14+1.61*(1.-p.y));\n    }\n    p = vec2(abs(p.x),.8660254*(p.y-.3333333)+.022);\n    float s = petalAxis(p);\n    return dot(p,p) - s*s + .56*(s-.145)*(s-.145) > .0125;\n}\n\nvec3 colorBloom(vec2 uv, vec3 rgb) {\n    if (uv.x < 1.0 || uv.y < 1.0) return rgb;\n    if (uv.x > 3.0 && (uv.y < 2.0 || uv.y > 3.0)) {\n        if (uv.y > 3.) return rgb;\n        vec2 p = (fract(uv)-vec2(.5,.375))*4.;\n        return rgb*(.681-.182*dot(p,p)+.283*forestGrain(p)\n                    +.306*noise2(p*4.6+vec2(3.49,2.82)));\n    }\n    // From afar the blades share the darker, downward-facing normal of\n    // the supporting spray. Match the mean light of the separate leaves.\n    if (uv.x > 3.0) return rgb*1.2;\n    vec2 p = bloomCell(uv);\n    if (uv.x > 2.0) {\n        float x = abs(p.x);\n        float rib = max(0.,1.-71.*x);\n        float lateral = abs(fract(6.8*p.y-1.74*x-3.1*x*x)-.5);\n        float vein = .09*max(0.,1.-12.*lateral);\n        float tint = .897 + .392*p.y - .36*x + .119*p.x + .238*rib + vein;\n        return rgb*tint*vec3(1.087,.989,.924);\n    }\n    p = vec2(abs(p.x),.8660254*(p.y-.3333333)+.022);\n    float s = petalAxis(p), r = dot(p,p);\n    float eye = max(0.,1.-r*25.);\n    float ridge = 1.078 - min(.29,19.*(r-s*s));\n    vec3 silk = rgb * (vec3(1.045,1.20,1.15) - eye*vec3(.18,.842,.716));\n    return mix(silk*ridge,vec3(.74,.292,.064),max(0.,1.-r*870.));\n}\n";
const paint="in vec3 P,N,albedo,local;\nin vec2 uv;\nin vec4 layer;\nout vec4 frag;\nuniform int pass;\nvec3 lamp(vec3 pos,vec3 n,vec3 color,float size){\n  vec3 v=pos-P;\n  return color*(.33+.67*sat(dot(normalize(v),n)))/(.01+size*size+dot(v,v));\n}\nvec3 interior(vec3 n){\n  vec3 c=vec3(0);\n  float night=1.-smoothstep(.065,.54,light.w);\n  if(P.x< -140.){\n    c+=lamp(vec3(-151.548,119.917,.835),n,vec3(1.,.437,.083)*.221*(1.-smoothstep(5678.,5693.,time*24.)),.07);\n    c+=lamp(vec3(-149.3,119.18,2.1),n,vec3(.67,.79,1.15)*2.2,1.51);\n  }else if(P.x< -90.)c+=lamp(vec3(-113.8,116.4,4.),n,vec3(1.,.834,.681)*5.,1.6);\n  else if(P.y>38.&&P.y<67.&&abs(P.x+.3)<5.5&&P.z<8.1){\n    c+=lamp(vec3(1.5,39.34,2.67),n,vec3(.724,.904,1.)*2.64,2.);\n    c+=lamp(vec3(-.3,48.4,2.75),n,vec3(.65,.42,.196)*2.,3.8);\n    c+=lamp(vec3(-.24,62.17,5.4),n,vec3(.43,.715,1.04)*3.1,2.5);\n  }else if(P.y>108.&&P.y<160.){\n    c+=lamp(vec3(-9.16,119.65,2.36),n,vec3(1.,.82,.595)*(.25+light.w*3.24),1.45);\n    if(night>.001){\n      float flutter=night*(1.+.045*sin(23.*time)+.025*sin(42.1*time));\n      c+=lamp(vec3(-7.533,121.065,.622),n,vec3(1.,.418,.089)*flutter*.41,.085);\n      c+=lamp(vec3(-7.62,120.31,1.32),n,vec3(1.,.518,.175)*night*.78,.78);\n      c+=lamp(vec3(-6.4,122.96,2.09),n,vec3(.55,.706,.94)*night*2.1,1.4);\n      c+=lamp(vec3(6.759,120.642,2.23),n,vec3(1.,.391,.101)*.75*flutter,.42);\n      c+=lamp(vec3(5.11,123.14,1.43),n,vec3(1.,.316,.063)*.39*flutter,.31);\n    }\n  }\n  return c;\n}\nvoid main(){\n  if(pass==2&&P.z<plane)discard;\n  int k=int(layer.z+.5);\n  if((k==1||k==19||k==4)&&discardBloom(uv))discard;\n  vec3 d=P-eye;\n  float dist=length(d);\n  d/=max(.00001,dist);\n  vec3 norm=normalize(N);\n  vec3 n=dot(d,norm)>0.?-norm:norm;\n  vec3 c=albedo;\n  float rough=layer.x;\n  if(layer.w>0.){\n    float index=layer.w-1.;\n    vec2 st=vec2(uv.x,1.-uv.y);\n    if(layer.y<0.){\n      vec3 v=P*(-layer.y);\n      vec3 w=pow(abs(n),vec3(6.));w/=max(.0001,w.x+w.y+w.z);\n      c*=w.x*texture(maps,vec3(v.y,-v.z,index)).rgb+\n         w.y*texture(maps,vec3(v.x,-v.z,index)).rgb+\n         w.z*texture(maps,vec3(v.x,-v.y,index)).rgb;\n    }else{\n      vec4 tex=texture(maps,vec3(st,index));\n      if(tex.a<.38)discard;\n      c*=tex.rgb;\n    }\n  }\n  vec2 q=local.xy+local.zz*vec2(.393,.822);\n  bool leaf=k==1||k==4||k==19;\n  if(INK){\n    vec3 field=inkSubject(c,P,n,d,layer,interior(n),shadeLight(P,n),local);\n    float airLength=pass==2?dist*sat((P.z-plane)/max(.001,P.z-eye.z)):dist;\n    frag=vec4(inkAir(field,P,airLength),inkEdge(int(layer.z+.5)));\n    return;\n  }\n  if(QICHUN){\n    if(leaf)c=colorBloom(uv,c);\n    vec3 field=springSubject(c,P,n,d,layer,interior(n),shadeLight(P,n),local);\n    float airLength=pass==2?dist*sat((P.z-plane)/max(.001,P.z-eye.z)):dist;\n    frag=vec4(springHaze(field,P,d,airLength),1.);\n    return;\n  }\n  bool skin=k==5;\n  if(k==1)c=colorBloom(uv,c)*(c.r>c.g*1.12?vec3(.97,.756,.839):vec3(.82,.84,.77));\n  if(k==19||k==4)c=colorBloom(uv,c);\n  if(k==4)c*=mix(vec3(.52,.61,.56),vec3(1.04,1.,.89),fbm(P.xy*.61))*(.61+.39*smoothstep(0.,.28,local.z));\n  if(k==3)c=mix(vec3(.017,.042,.024),vec3(.12,.161,.081),fbm(q*.089))*(.61+.8*noise2(q*.88));\n  if(k==8)c*=.71+.38*fbm(uv*72.)+.12*sin(uv.x*921.+17.*noise2(uv*33.));\n  if(k==9){\n    float wet=1.-smoothstep(.014,.22,P.z+.064*(noise2(q*.86)-.41));\n    if(abs(P.x)<14.&&P.y<47.||P.x< -11.&&P.y>84.&&P.y<110.){c*=1.-.27*wet;rough=mix(rough,.29,wet);}\n  }\n  if(k==16)c*=.66+.53*fbm(q*3.1)+.14*noise2(q*231.);\n  if(k==17||k==18||k==10)c*=.72+.48*noise2(q*vec2(236.,47.));\n  if(k==26)c*=.65+.54*fbm(q*1.04);\n  if(k==20||k==21){\n    float foam=noise2(P.xz*31.+vec2(0.,time*3.8));\n    c=mix(vec3(.049,.123,.11),vec3(.396,.539,.476),k==21?1.:foam*.66);\n  }\n  float nd=dot(n,sun.xyz),nv=sat(-dot(n,d));\n  bool flower=k==1&&c.r>c.g*1.12;\n  float diffuse=leaf?.072+.69*sat(nd)+(flower?.62:.45)*sat(-nd):skin?sat((nd+.31)/1.31):sat(nd);\n  float vis=shadeLight(P,n);\n  if(flower)c*=mix(vec3(1.12,.98,.98),vec3(.88,.78,.81),smoothstep(.25,.88,vis));\n  vec2 shadowXY=P.xy-P.z*sun.xy/max(.43,sun.z)+vec2(-.48,.253)*time;\n  float passing=smoothstep(.54,.72,fbm(shadowXY*.043));\n  vec3 direct=light.rgb*sun.w*.3183*vis*mix(1.,1.33-.46*passing,smoothstep(.35,.64,light.w));\n  vec3 indirect=mix(vec3(.237,.196,.144),vec3(.67,.789,.941),.5+.5*n.z)*light.w;\n  indirect*=leaf?.85:mix(.72,1.,vis);\n  if(k==19||k==3)indirect*=.71;\n  if(skin){\n    vec3 key=P.y<118.?vec3(.59,.67,.48):vec3(-.68,-.56,.51);\n    indirect+=(vec3(.132,.083,.055)+vec3(.381,.301,.241)*sat(dot(n,key)))*light.w;\n    if(P.y>118.&&P.x> -13.)indirect+=vec3(.18,.214,.28)*light.w*sat(dot(n,normalize(vec3(-5.96,122.62,2.12)-P)));\n  }\n  if(P.y>38.&&P.y<66.&&abs(P.x)<6.&&P.z<8.)indirect*=.39;\n  if(P.y>86.&&P.x> -48.&&P.z<5.){\n    float side=sat(dot(n,normalize(vec3(.43,-.86,.32))));\n    float shore=1.-smoothstep(4.,7.3,length(P.xy-vec2(-25.73,97.8)));\n    indirect+=(vec3(.239,.321,.478)*light.w+vec3(.51,.46,.351)*side*sun.w*.126)*shore;\n    indirect+=vec3(.162,.135,.097)*light.w*(.33+.67*side)*smoothstep(106.,111.,P.y);\n  }\n  vec3 result=c*(indirect+direct*diffuse+interior(n));\n  float spec=pow(sat(dot(n,normalize(sun.xyz-d))),mix(243.,12.,rough));\n  result+=direct*spec*(leaf?.014:.013+.108*sq(1.-rough));\n  if(k==6||k==25||k==23||k==26){\n    float scale=k==25?1.21:k==23?.63:k==26?.23:.8;\n    result+=scale*light.w*vec3(.82,.91,1.)*pow(sat(dot(n,normalize(vec3(-.45,-.6,.74)-d))),k==25?221.:95.);\n  }\n  if(k==8||k==10||k==18||skin)result+=vec3(.86,.91,1.)*light.w*.046*pow(1.-nv,3.);\n  if(k==27||k==22)result=mix(vec3(.26,.41,.4)*light.w,sky(reflect(d,n)),.2+.8*sq(1.-nv))+direct*spec*.6;\n  if(k==14)result+=c*(.02+.91*(1.-smoothstep(.11,.56,light.w)))*layer.y;\n  else if(k==15)result+=c*(.89+.15*sin(23.*time))*max(2.,layer.y);\n  else result+=c*max(0.,layer.y);\n  if(RAIN)result=stormCoat(result,P,d,n,k,vis);\n  float airDist=pass==2?dist*sat((P.z-plane)/max(.001,P.z-eye.z)):dist;\n  frag=vec4(haze(result,P,d,airDist),1.);\n}\n";
const water="in vec3 P;\nout vec4 frag;\nuniform sampler2D reflection,baseMap,underneath;\nuniform vec4 boat,taps[10];\nvoid main(){\n  vec3 d=normalize(P-eye);\n  vec2 uv=gl_FragCoord.xy/resolution;\n  vec3 flow=currentAt(P,boat);\n  vec2 slope=flow.xy;\n  float foam=flow.z;\n  for(int i=0;i<10;i++){\n    vec4 tap=taps[i];if(tap.z<=0.)continue;\n    vec2 r=P.xy-tap.xy;\n    float dist=length(r),dt=tap.w;\n    float ring=dist-.63*dt+.018*(noise2(P.xy*9.-dt*.08)-.5);\n    float a=tap.z*(1.-smoothstep(.57,1.63,dt));\n    float h=.31*cos(61.*ring)*exp(-sq(ring/(.058+.088*dt)));\n    slope+=r/max(.006,dist)*a*h/(1.+2.23*dt);\n    foam+=a*noise2(P.xy*113.+dt*4.)*exp(-14.*abs(dist-.028)-5.82*dt);\n  }\n\n  if(RAIN)slope+=rainRipples(P.xy,length(eye-P));\n  vec3 n=normalize(vec3(-slope,1.));\n  float angle=sat(dot(-d,n));\n  float F=.022+.978*pow(1.-angle,5.);\n  vec2 delta=vec2(-slope.x,slope.y)*vec2(.19,.36);\n  vec3 refl=texture(reflection,clamp(uv+delta,.001,.999)).rgb;\n  vec2 refr=clamp(uv-delta*.39,.001,.999);\n  float here=distanceZ(gl_FragCoord.z),back=distanceZ(texture(underneath,refr).r);\n  if(back<here){refr=uv;back=distanceZ(texture(underneath,uv).r);}\n  float depth=clamp((back-here)*max(.37,angle),0.,4.);\n  vec3 stone=texture(baseMap,refr).rgb;\n  float shade=shadeLight(P,n);\n  vec3 rgb=studioWater(P,d,n,stone,refl,depth,angle,F,shade,foam);\n  frag=vec4(haze(rgb,P,d,length(eye-P)),INK?.36:1.);\n}\n";
const finish="uniform sampler2D plate,zmap;\nuniform vec4 lens;\nuniform mat4 inv;\nin vec2 st;\nout vec4 frag;\nfloat lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nvoid main(){\n  float z=distanceZ(texture(zmap,st).r);\n  vec4 src=texture(plate,st);\n  vec3 c=src.rgb;\n  float size=sq(.001*lens.x)/max(.01,lens.z*(lens.y-.001*lens.x))*abs(1.-lens.y/z)*resolution.x/.072;\n  float radius=clamp(.683+.72*size,.76,9.);\n  if(INK)radius=clamp(.7+.46*size+.54*(1.-src.a),.77,4.);\n  float weight=1.,ao=0.,edge=0.;\n  float zone=clamp(.12*z,.008,.25);\n  for(int k=0;k<12;k++){\n    float a=float(k)*2.39996;\n    vec2 v=vec2(cos(a),sin(a))*sqrt(float(k+1)/12.)/resolution;\n    vec2 u=st+v*radius;\n    float z1=distanceZ(texture(zmap,u).r);\n    if(INK){\n      float farther=distanceZ(texture(zmap,st+v*clamp(.00076*resolution.x,1.08,2.6)).r);\n      edge+=smoothstep(.028,.154,(farther-z)/z);\n    }\n    float w=1.-.91*smoothstep(.02,.14,abs(z-z1)/z);\n    c+=texture(plate,u).rgb*w;weight+=w;\n    float dd=z-distanceZ(texture(zmap,st+v*10.).r);\n    ao+=smoothstep(zone*.06,zone*.36,dd)*(1.-smoothstep(zone,zone*3.,dd));\n  }\n  if(INK){frag=vec4(inkPrint(c/weight,vec2(st.x,1.-st.y)*resolution,ao,edge,z,src.a,size*1920./resolution.x),1.);return;}\n  vec3 result=c/weight;\n  if(RAIN && weather.x>.008){\n    vec4 pos=inv*vec4(st*2.-1.,.7,1.);\n    vec4 axis=inv*vec4(0.,0.,.7,1.);\n    vec3 ray=normalize(pos.xyz/pos.w-eye);\n    vec3 front=normalize(axis.xyz/axis.w-eye);\n    result=showers(result,ray,z/max(.1,dot(front,ray)),lens,resolution.x);\n  }\n  frag=vec4(studioGrade(result,dot(st-.5,st-.5),lens.w,ao),1.);\n}\n";
const header='#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';
const screen='out vec2 st;void main(){st=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(2.*st-1.,1.,1.);}';
const sky='in vec2 st;out vec4 frag;uniform mat4 inv;void main(){vec4 pos=inv*vec4(st*2.-1.,.7,1.);frag=vec4(sky(normalize(pos.xyz/pos.w-eye)),1.);}';
const shadow='in vec2 uv;in vec4 layer;void main(){if((abs(layer.z-1.)<.4||abs(layer.z-4.)<.4||abs(layer.z-19.)<.4)&&discardBloom(uv))discard;if(abs(layer.z-6.)<.4&&layer.w>.5&&texture(maps,vec3(uv.x,1.-uv.y,layer.w-1.)).a<.38)discard;}';
function program(g,v,f){
  const p=g.createProgram();
  for(const [mode,text] of [[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,common.replace('/*PALETTE*/',glPalette)+flowers+f]]){
    const shader=g.createShader(mode);
    const style=g.canvas.dataset.style;
    g.shaderSource(shader,header+'const bool QICHUN = '+(style==='petal')+';\nconst bool INK = '+(style==='ink')+';\nconst bool RAIN = '+(style==='rain')+';\n'+text);
    g.compileShader(shader);
    if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader));
    g.attachShader(p,shader);
    g.deleteShader(shader);
  }
  g.linkProgram(p);
  if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
  const attrs={id:p};
  for(let j=0;j<g.getProgramParameter(p,g.ACTIVE_UNIFORMS);j++){
    const name=g.getActiveUniform(p,j).name;
    attrs[name.split('[')[0]]=g.getUniformLocation(p,name);
  }
  return new Proxy(attrs,{get:(o,k)=>o[k]??null});
}
function target(g,w,h,depthOnly,hdr){
  const fb=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,fb);
  function add(internal,bind,sample){
    const obj=g.createTexture();
    g.bindTexture(g.TEXTURE_2D,obj);
    g.texStorage2D(g.TEXTURE_2D,1,internal,w,h);
    for(const side of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,side,sample);
    for(const side of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,side,g.CLAMP_TO_EDGE);
    g.framebufferTexture2D(g.FRAMEBUFFER,bind,g.TEXTURE_2D,obj,0);
    return obj;
  }
  const color=depthOnly?null:add(hdr?g.RGBA16F:g.RGBA8,g.COLOR_ATTACHMENT0,g.LINEAR);
  const depth=add(g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT,depthOnly?g.LINEAR:g.NEAREST);
  if(depthOnly){
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);
    g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);
  }
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('浏览器未能建立深度缓冲区');
  return {fb,w,h,color,depth,free:()=>{g.deleteFramebuffer(fb);g.deleteTexture(depth);if(color)g.deleteTexture(color)}};
}
export async function startGL(canvas,source,progress){
  const g=canvas.getContext('webgl2',{powerPreference:'high-performance',antialias:false,alpha:false,preserveDrawingBuffer:false});
  if(!g)throw Error('浏览器尚未启用 WebGL 2');
  const hdr=!!g.getExtension('EXT_color_buffer_float');
  const lit=program(g,vert,paint),sun=program(g,vert,shadow),river=program(g,vert,water);
  const cinema=program(g,screen,finish),dome=program(g,screen,sky);
  // Copy colour and depth together. Depth blits on PICO can lose the
  // river in just one eye even when both framebuffers are complete.
  const copy=program(g,screen,`uniform highp sampler2D plate,zmap;
    out vec4 frag;
    void main(){
      ivec2 pixel=ivec2(gl_FragCoord.xy);
      frag=texelFetch(plate,pixel,0);
      gl_FragDepth=texelFetch(zmap,pixel,0).r;
    }`);
  // In VR the viewer chooses where to focus. Avoid the film's simulated
  // lens blur and its 12-tap depth filter. Ink and rain need their own pass.
  const sharp=['ink','rain'].includes(canvas.dataset.style)?null:program(g,screen,`
    uniform sampler2D plate;
    uniform vec4 lens;
    in vec2 st;
    out vec4 frag;
    void main(){
      vec3 c=texture(plate,st).rgb;
      frag=vec4(studioGrade(c,dot(st-.5,st-.5),lens.w,0.),1.);
    }`);
  const atlas=await loadMaps(g,source.textures);
  progress(.91,'textures');
  const world=new World(g,source);
  let mobile;
  const shade=target(g,2048,2048,true,false);
  let base,wet,mirror;
  const bind=(slot,tex,loc,kind=g.TEXTURE_2D)=>{
    if(loc===null)return;
    g.activeTexture(g.TEXTURE0+slot);g.bindTexture(kind,tex);g.uniform1i(loc,slot);
  };
  function use(p,pass){
    const {v}=world;
    g.useProgram(p.id);
    bind(0,world.material,p.materials);bind(1,world.table,p.matrices);
    bind(2,atlas,p.maps,g.TEXTURE_2D_ARRAY);bind(3,shade.depth,p.shadows);
    g.uniformMatrix4fv(p.shadowMatrix,false,world.light.elements);
    g.uniform1f(p.time,world.time);
    if(p.weather)g.uniform4fv(p.weather,world.weather);
    if(p.soles)g.uniform4fv(p.soles,world.soles);
    g.uniform1f(p.eps,2*world.span/shade.w);
    g.uniform1f(p.plane,world.plane);
    g.uniform1i(p.pass,pass);
    if(p.resolution)g.uniform2f(p.resolution,base.w,base.h);
    g.uniform2fv(p.zrange,world.depth);
    g.uniform3fv(p.eye,(pass===2?world.mirrorEye:world.eye).toArray());
    g.uniform4fv(p.sun,v,16,4);g.uniform4fv(p.light,v,20,4);
  }
  function set(t){
    g.bindFramebuffer(g.FRAMEBUFFER,t?.fb??null);
    g.viewport(0,0,t?.w??canvas.width,t?.h??canvas.height);
    g.clear(g.DEPTH_BUFFER_BIT|g.COLOR_BUFFER_BIT);
  }
  function drawBackground(t,pass){
    set(t);
    use(dome,pass);
    g.uniformMatrix4fv(dome.inv,false,(pass===2?world.mirror:world.vp).clone().invert().elements);
    g.disable(g.DEPTH_TEST);g.drawArrays(g.TRIANGLES,0,3);
    g.enable(g.DEPTH_TEST);use(lit,pass);world.draw(lit,pass);
  }
  function frame(seconds,control,widthLimit=1600,xr=null){
    const cssW=canvas.clientWidth,cssH=canvas.clientHeight;
    const aspect=cssW/cssH;
    const dpr=Math.min(window.devicePixelRatio||1,widthLimit/Math.max(cssW,cssH));
    const w=xr?.width??Math.max(16,Math.round(cssW*dpr)),h=xr?.height??Math.max(16,Math.round(cssH*dpr));
    if(!control.fast&&(!base||w!==base.w||h!==base.h)){
      if(!xr){canvas.width=w;canvas.height=h;}
      if(base){base.free();wet.free();mirror.free()}
      base=target(g,w,h,false,hdr);
      wet=target(g,w,h,false,hdr);
      mirror=target(g,Math.ceil(w*.51),Math.ceil(h*.51),false,hdr);
    }
    world.update(seconds,aspect,control);
    g.disable(g.CULL_FACE);g.disable(g.BLEND);g.disable(g.SCISSOR_TEST);
    g.depthMask(true);g.colorMask(true,true,true,true);
    // Canvas UI uploads flip their source vertically. Never flip the rows of instance matrices.
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    g.bindVertexArray(null);
    const {v,overWater}=world;
    g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);
    if(xr&&control.fast){
      mobile??=mobileRenderer(g,world,program,vert,screen,paint,bind,use,target);
      mobile(xr);
      return {faces:world.faces,calls:world.batches};
    }
    // Head motion does not change the authored sun or animation at a paused time.
    if(!xr || xr.shadowTime!==seconds || xr.shadowDetail!==control.detail){
      set(shade);use(sun,1);world.draw(sun,1);
      if(xr){xr.shadowTime=seconds;xr.shadowDetail=control.detail;}
    }
    if(xr){
      xr.prepare(world);
      for(const view of xr.views){
        xr.project(world,view);
        drawEye(w,h,xr,view.viewport);
      }
    }else drawEye(w,h);
    return {faces:world.faces,calls:world.batches,eye:world.eye.toArray()};
  }
  function drawEye(w,h,xr,viewport){
    const {v,overWater}=world;
    if(overWater)drawBackground(mirror,2);
    drawBackground(base,0);
    if(overWater){
      set(wet);
      g.useProgram(copy.id);
      bind(0,base.color,copy.plate);bind(1,base.depth,copy.zmap);
      g.depthFunc(g.ALWAYS);
      g.drawArrays(g.TRIANGLES,0,3);
      g.depthFunc(g.LEQUAL);
      use(river,0);
      bind(4,mirror.color,river.reflection);bind(5,base.color,river.baseMap);bind(6,base.depth,river.underneath);
      g.uniform4fv(river.boat,v,28,4);
      g.uniform4fv(river.taps,world.waves);
      world.draw(river,0,true);
    }
    if(xr){
      g.bindFramebuffer(g.FRAMEBUFFER,xr.framebuffer);
      g.viewport(viewport.x,viewport.y,viewport.z,viewport.w);
    }else set(null);
    const grade=xr&&sharp?sharp:cinema;
    g.disable(g.DEPTH_TEST);use(grade,0);
    const result=overWater?wet:base;
    bind(4,result.color,grade.plate);bind(5,result.depth,grade.zmap);
    if(grade.inv)g.uniformMatrix4fv(grade.inv,false,world.vp.clone().invert().elements);
    g.uniform4f(grade.lens,v[3],world.focus,v[11],v[15]);
    g.drawArrays(g.TRIANGLES,0,3);
  }
  progress(1,'done');
  return {frame,world,gl:g,name:'WebGL 2',releaseXR(){mobile?.dispose();mobile=null;}};
}
