// WebGPU uses the same assets and sampled lens as the WebGL2 renderer. Each
// mesh has one base vertex and three index ranges. Across thousands of model
// instances, changing the lens never requires re-uploading static geometry.
import { Matrix4 } from '../vendor/three.module.js';
import { Scene } from './scene.js';
import { mapLayers } from './load.js';
const vertex="// Camera block. All matrices have depth in [0,1], y up, Z is world up.\nstruct Scene {\n    vp: mat4x4f,\n    shadowMatrix: mat4x4f,\n    inv: mat4x4f,\n    eye: vec4f,\n    sun: vec4f,\n    light: vec4f,\n    boat: vec4f,\n    lens: vec4f,\n    viewport: vec4f,\n    other: vec4f,\n    taps: array<vec4f,10>,\n    weather: vec4f,\n    soles: array<vec4f,4>,\n}\nstruct Model {\n    a: vec4f, b: vec4f, c: vec4f,\n    origin: vec4f, extent: vec4f,\n}\nstruct Varying {\n    @builtin(position) clip: vec4f,\n    @location(0) P: vec3f,\n    @location(1) N: vec3f,\n    @location(2) albedo: vec3f,\n    @location(3) local: vec3f,\n    @location(4) uv: vec2f,\n    @location(5) @interpolate(flat) layer: vec4f,\n}\nstruct Quad {\n    @builtin(position) clip: vec4f,\n    @location(0) st: vec2f,\n}\n@group(0) @binding(0) var<uniform> u: Scene;\n@group(0) @binding(1) var<storage,read> model: array<Model>;\n@group(0) @binding(2) var<storage,read> materials: array<vec4f>;\n@group(0) @binding(3) var<storage,read> steps: array<f32>;\n@group(0) @binding(4) var maps: texture_2d_array<f32>;\n@group(0) @binding(5) var linearSampler: sampler;\n@group(1) @binding(0) var shadows: texture_depth_2d;\n@group(1) @binding(1) var comparison: sampler_comparison;\n@group(2) @binding(0) var reflection: texture_2d<f32>;\n@group(2) @binding(1) var baseMap: texture_2d<f32>;\n@group(2) @binding(2) var underneath: texture_depth_2d;\n@group(2) @binding(3) var clamped: sampler;\n\n@vertex fn vertex(\n    @location(0) coord: vec4u,\n    @location(1) nrm: vec4f,\n    @location(2) tint: vec4f,\n    @location(3) rawUV: vec2f,\n    @builtin(vertex_index) v: u32,\n    @builtin(instance_index) instance: u32\n) -> Varying {\n    let o = model[instance];\n    let m = mat3x3f(o.a.xyz, vec3f(o.a.w,o.b.xy), vec3f(o.b.zw,o.c.x));\n    var local = o.origin.xyz + o.extent.xyz * vec3f(coord.xyz);\n    var normal = nrm.xyz;\n    if (o.extent.w >= 1.) {\n        let j = (v-u32(o.origin.w))*6u + u32(o.extent.w)-1u;\n        local = vec3f(steps[j],steps[j+1u],steps[j+2u]);\n        normal = vec3f(steps[j+3u],steps[j+4u],steps[j+5u]);\n    }\n    let p = m*local+o.c.yzw;\n    let n = m*(normal/max(vec3f(1e-18),vec3f(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));\n    return Varying(u.vp*vec4f(p,1.),p,n,tint.rgb*tint.rgb,local,rawUV,materials[coord.w]);\n}\n\n@vertex fn screen(@builtin(vertex_index) id: u32) -> Quad {\n    let st = vec2f(f32((id<<1u)&2u), f32(id&2u));\n    return Quad(vec4f(st*vec2f(2.,-2.)+vec2f(-1.,1.),1.,1.), st);\n}\n";
import {palette} from './palette.js';
const fragments="// Fragment stages for the live Blender scene. Inputs are supplied by the\n// vertex module. Colours remain linear until the final photographic pass.\nfn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }\nfn sq(x: f32) -> f32 { return x*x; }\nfn unit3(v: vec3f) -> vec3f { return v * inverseSqrt(max(1e-18, dot(v,v))); }\n\nfn wrap289(a: vec4f) -> vec4f {\n    // The lattice must wrap the same way on both banks, including x < 0.\n    return a - floor(a / 289.) * 289.;\n}\n\nfn noise2(a: vec2f) -> f32 {\n    let cell = floor(a);\n    let t = fract(a);\n    let f = t*t*(vec2f(3.) - 2.*t);\n    var s = wrap289(cell.xyxy + vec4f(0., 0., 1., 1.));\n    s = (s*34. + vec4f(1.))*s;\n    var n = wrap289(s.xzxz + s.yyww);\n    n = fract(n * (34.*n + vec4f(1.)) / 41.);\n    return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y);\n}\n\nfn fbm(p: vec2f) -> f32 {\n    return .59*noise2(p) + .27*noise2(p*2.4) + .14*noise2(p*5.31);\n}\n\nfn distanceZ(z: f32) -> f32 {\n    let near = u.viewport.z;\n    let far = u.viewport.w;\n    return near*far / (far - z*(far-near));\n}\n\nfn readDepth(uv: vec2f) -> f32 {\n    let pixel = clamp(vec2i(uv * u.viewport.xy), vec2i(0), vec2i(u.viewport.xy)-vec2i(1));\n    return distanceZ(textureLoad(underneath, pixel, 0));\n}\n\nfn sky(ray: vec3f) -> vec3f {\n    return studioSky(ray);\n}\n@fragment fn dome(i: Quad) -> @location(0) vec4f {\n    let xy = i.st * vec2f(2., -2.) + vec2f(-1., 1.);\n    let pos = u.inv * vec4f(xy, .85, 1.);\n    return vec4f(sky(unit3(pos.xyz/pos.w - u.eye.xyz)), 1.);\n}\n\nfn haze(color: vec3f, p: vec3f, d: vec3f, dist: f32) -> vec3f {\n    let time = u.eye.w;\n    if(RAIN){return rainAir(color,p,d,dist);}\n    if(INK){return inkAir(color,p,dist);}\n    if(QICHUN){return springHaze(color,p,d,dist);}\n    let density = .0022 + sat(1.-u.sun.w*.215)*.0091;\n    var fog = max(0., dist-1.62) * density * (.141 + .859*smoothstep(18.,114.,dist));\n    fog *= .65+.35*exp(-.038*max(0.,p.z));\n    if (dist > 38.) {\n        fog += smoothstep(38.,167.,dist) * (.09 + .43*fbm(p.xy*.016 + vec2f(.005,-.002)*time))\n             * exp(-.058*max(0.,p.z));\n    }\n    if (time > 218.64 && time < 224.43 && p.y < 10.) {\n        fog += smoothstep(218.69,224.2,time)*(1.-.273*(1.-smoothstep(14.,30.,dist))*(1.-smoothstep(221.8,223.8,time)))*.089*max(0.,dist-1.2)\n             * (.44 + 1.08*fbm((p.xy-.41*d.xy*dist)*.089 + vec2f(-.113,.041)*time));\n    }\n    fog*=1.-.67*(1.-smoothstep(10.,28.,length(p.xy-vec2f(-25.6,97.9))))*smoothstep(23.,40.,dist);\n    let air = vec3f(.423,.678,.99)*u.light.w +\n              u.light.rgb*u.sun.w*(.021 + .21*pow(sat(dot(d,u.sun.xyz)),3.2));\n    let grazing = sat(dot(d,u.sun.xyz));\n    let veil = min(44.,max(0.,dist-2.)) * (.000105+.00039*grazing)\n             * (.42+.32*exp(-.14*max(0.,p.z)));\n    let warm = select(0.,veil, p.x > -65. && (p.y < 38. || p.y > 67.));\n    return mix(air, color + warm*u.light.rgb*u.sun.w, exp(-fog));\n}\n\nfn shadeLight(p: vec3f, n: vec3f) -> f32 {\n    let eps = u.other.y;\n    // Orthographic shadow camera. Its clip z already spans [0,1]. Screen\n    // space and sampled render targets both use a top-left origin.\n    let clip = u.shadowMatrix * vec4f(p + n*(eps*.87), 1.);\n    let uv = clip.xy * vec2f(.5,-.5) + vec2f(.5);\n    if (any(uv < vec2f(.001)) || any(uv > vec2f(.999)) || clip.z < .001 || clip.z > .999) {\n        return 1.;\n    }\n    let z = clip.z - eps*(.0028 + .0024*(1.-abs(dot(n,u.sun.xyz))));\n    let a = vec2f(.61, -.29) / u.other.w;\n    let b = vec2f(-a.y, a.x);\n    return .25 * (textureSampleCompareLevel(shadows, comparison, uv+a, z)\n                + textureSampleCompareLevel(shadows, comparison, uv-a, z)\n                + textureSampleCompareLevel(shadows, comparison, uv+b, z)\n                + textureSampleCompareLevel(shadows, comparison, uv-b, z));\n}\n\n// Tagged canopy UVs come from blender/web/canopy.py. The shadow map and\n// the colour pass must cut exactly the same petals and leaves.\nfn bloomCell(uv: vec2f) -> vec2f {\n    var p = (fract(uv) - vec2f(.0625)) * (8./7.);\n    if (uv.y > 2. && uv.x < 3.) {\n        p *= select(2., 4., uv.y > 3.);\n        let k = floor(p);\n        p = fract(p);\n        let flipCell = p.x + p.y > 1.;\n        if (flipCell) { p = vec2f(1.)-p; }\n        // Offset folded blossoms only. The leaf tip stays on the stem.\n        if (uv.x < 2.) {\n            let skew = fract(k*vec2f(.61,.34) + k.yx*vec2f(.29,.57)) - vec2f(.5);\n            p += skew * vec2f(.19,.16) * (1.6 - 2.4*p.y) * select(1., -1., flipCell);\n        }\n    }\n    return vec2f(p.x+.5*p.y-.5, p.y);\n}\n\nfn petalAxis(p: vec2f) -> f32 {\n    return max(p.y, max(dot(p,vec2f(.951057,.309017)), dot(p,vec2f(.587785,-.809017))));\n}\n\nfn forestGrain(p: vec2f) -> f32 {\n    let q = floor(mat2x2f(34.7,-13.65,13.65,34.7) * p);\n    return fract(dot(q,vec2f(.06177,.7721))*(.6366+dot(q,vec2f(.09374,.1291))));\n}\n\nfn isFoliage(k: i32) -> bool {\n    return k == 1 || k == 4 || k == 19;\n}\n\nfn discardBloom(uv: vec2f) -> bool {\n    if (uv.x < 1. || uv.y < 1.) { return false; }\n    if (uv.x > 3.) {\n        if (uv.y < 2. || uv.y > 3.) {\n            let bough = (fract(uv) - vec2f(.5,.375))*4.;\n            let rr = dot(bough,bough);\n            if (rr > 1.) { return true; }\n            let grain = forestGrain(bough);\n            if (uv.y > 3.) { return rr > .66+.126*grain; }\n            let tuft = noise2(bough*4.6+vec2f(3.49,2.82));\n            return rr > .19+.85*tuft+.20*grain || (grain < .106 && tuft < .51);\n        }\n        // A bamboo spray is a row of curved blades on one narrow twig.\n        let f = (fract(uv)-vec2f(.0625))*(8./7.);\n        if (f.y < .024) { return false; }\n        let d = f.y/max(.01,1.-f.x);\n        let blade = abs(fract(6.35*(f.x+.112*f.y*f.y))-.5);\n        return blade > 1.08*d*(1.-d);\n    }\n    var p = bloomCell(uv);\n    if (uv.x > 2.) {\n        let area = p.y*(1.-p.y);\n        let arch = .023*area*(1.4-3.*p.y);\n        return abs(p.x-arch) > area*(.14+1.61*(1.-p.y));\n    }\n    p = vec2f(abs(p.x), .8660254*(p.y-.3333333)+.022);\n    let s = petalAxis(p);\n    return dot(p,p) - s*s + .56*sq(s-.145) > .0125;\n}\n\nfn colorBloom(uv: vec2f, rgb: vec3f) -> vec3f {\n    if (uv.x < 1. || uv.y < 1.) { return rgb; }\n    if (uv.x > 3.) {\n        if (uv.y >= 3.) { return rgb; }\n        if (uv.y >= 2.) { return rgb*1.2; }\n        let bough = (fract(uv)-vec2f(.5,.375))*4.;\n        return rgb*(.681-.182*dot(bough,bough)+.283*forestGrain(bough)\n                         +.306*noise2(bough*4.6+vec2f(3.49,2.82)));\n    }\n    var p = bloomCell(uv);\n    if (uv.x > 2.) {\n        let x = abs(p.x);\n        let rib = max(0.,1.-71.*x);\n        let lateral = abs(fract(6.8*p.y-1.74*x-3.1*x*x)-.5);\n        let vein = .09*max(0.,1.-12.*lateral);\n        let tint = .897 + .392*p.y - .36*x + .119*p.x + .238*rib + vein;\n        return rgb*tint*vec3f(1.087,.989,.924);\n    }\n    p = vec2f(abs(p.x), .8660254*(p.y-.3333333)+.022);\n    let s = petalAxis(p);\n    let r = dot(p,p);\n    let core = max(0.,1.-r*25.);\n    let ridge = 1.078 - min(.29,19.*(r-s*s));\n    let silk = rgb * (vec3f(1.045,1.20,1.15) - core*vec3f(.18,.842,.716));\n    return mix(silk*ridge, vec3f(.74,.292,.064), max(0.,1.-r*870.));\n}\n\n@fragment fn shade(i: Varying) {\n    let uv = vec2f(i.uv.x, 1.-i.uv.y);\n    let dx = dpdx(uv);\n    let dy = dpdy(uv);\n    if (isFoliage(i32(i.layer.z+.5)) && discardBloom(i.uv)) { discard; }\n    if (abs(i.layer.z-6.) < .4 && i.layer.w > .5) {\n        let alpha = textureSampleGrad(maps, linearSampler, uv, i32(i.layer.w)-1, dx, dy).a;\n        if (alpha < .38) { discard; }\n    }\n}\n\nfn lamp(v: vec3f, n: vec3f, color: vec3f, size: f32) -> vec3f {\n    let r2 = dot(v,v);\n    let cosine = sat(dot(v,n) * inverseSqrt(max(1e-18,r2)));\n    return color * ((.33 + .67*cosine) / (.01 + size*size + r2));\n}\n\nfn interior(p: vec3f, n: vec3f) -> vec3f {\n    let time = u.eye.w;\n    var c = vec3f(0.);\n    if (p.x < -140.) {\n        c += lamp(vec3f(-151.548,119.917,.835)-p, n, vec3f(1.,.437,.083)*.221*\n                  (1.-smoothstep(5678.,5693.,time*24.)), .07);\n        c += lamp(vec3f(-149.3,119.18,2.1)-p, n, vec3f(.67,.79,1.15)*2.2, 1.51);\n    } else if (p.x < -90.) {\n        c += lamp(vec3f(-113.8,116.4,4.)-p, n, vec3f(1.,.834,.681)*5., 1.6);\n    } else if (p.y > 38. && p.y < 67. && abs(p.x+.3) < 5.5 && p.z < 8.1) {\n        c += lamp(vec3f(1.5,39.34,2.67)-p, n, vec3f(.724,.904,1.)*2.64, 2.);\n        c += lamp(vec3f(-.3,48.4,2.75)-p, n, vec3f(.65,.42,.196)*2., 3.8);\n        c += lamp(vec3f(-.24,62.17,5.4)-p, n, vec3f(.43,.715,1.04)*3.1, 2.5);\n    } else if (p.y > 108. && p.y < 160.) {\n        let night = 1.-smoothstep(.065,.54,u.light.w);\n        c += lamp(vec3f(-9.16,119.65,2.36)-p, n, vec3f(1.,.82,.595)*(.25+u.light.w*3.24), 1.45);\n        if (night > .001) {\n            let flutter = night*(1.+.045*sin(23.*time)+.025*sin(42.1*time));\n            c += lamp(vec3f(-7.533,121.065,.622)-p, n, vec3f(1.,.418,.089)*flutter*.41, .085);\n            c += lamp(vec3f(-7.62,120.31,1.32)-p, n, vec3f(1.,.518,.175)*night*.78, .78);\n            c += lamp(vec3f(-6.4,122.96,2.09)-p, n, vec3f(.55,.706,.94)*night*2.1, 1.4);\n            c += lamp(vec3f(6.759,120.642,2.23)-p, n, vec3f(1.,.391,.101)*.75*flutter, .42);\n            c += lamp(vec3f(5.11,123.14,1.43)-p, n, vec3f(1.,.316,.063)*.39*flutter, .31);\n        }\n    }\n    return c;\n}\n\n@fragment fn paint(i: Varying) -> @location(0) vec4f {\n    let p = i.P;\n    let k = i32(i.layer.z+.5);\n    let st = vec2f(i.uv.x, 1.-i.uv.y);\n    // Derivatives are defined across the entire quad, before either discard\n    // or per-material control flow. Explicit gradients retain mip filtering.\n    let dx = dpdx(st);\n    let dy = dpdy(st);\n    let px = dpdx(p);\n    let py = dpdy(p);\n    if (u.other.z == 2. && p.z < u.other.x) { discard; }\n    let leaf = isFoliage(k);\n    if (leaf && discardBloom(i.uv)) { discard; }\n\n    let ray = p-u.eye.xyz;\n    let dist = length(ray);\n    let d = ray / max(.00001,dist);\n    let norm = unit3(i.N);\n    let n = select(norm, -norm, dot(d,norm)>0.);\n    var c = i.albedo;\n    var rough = i.layer.x;\n    if (i.layer.w > 0.) {\n        let index = i32(i.layer.w)-1;\n        if (i.layer.y < 0.) {\n            // World-space triplanar rock textures. n^6 without a vector pow.\n            let factor = vec3f(-i.layer.y, i.layer.y, i.layer.y);\n            let v = p*factor;\n            let gx = px*factor;\n            let gy = py*factor;\n            let n2 = n*n;\n            let n6 = n2*n2*n2;\n            let w = n6 / max(.0001,n6.x+n6.y+n6.z);\n            c *= w.x*textureSampleGrad(maps, linearSampler, vec2f(-v.y,v.z), index, vec2f(-gx.y,gx.z), vec2f(-gy.y,gy.z)).rgb\n               + w.y*textureSampleGrad(maps, linearSampler, v.xz, index, gx.xz, gy.xz).rgb\n               + w.z*textureSampleGrad(maps, linearSampler, v.xy, index, gx.xy, gy.xy).rgb;\n        } else {\n            let tex = textureSampleGrad(maps, linearSampler, st, index, dx, dy);\n            if (tex.a < .38) { discard; }\n            c *= tex.rgb;\n        }\n    }\n\n    if(INK){\n        let field=inkSubject(c,p,n,d,i.layer,interior(p,n),shadeLight(p,n),i.local);\n        let airLength=select(dist,dist*sat((p.z-u.other.x)/max(.001,p.z-u.eye.z)),u.other.z==2.);\n        return vec4f(inkAir(field,p,airLength),inkEdge(i32(i.layer.z+.5)));\n    }\n    if(QICHUN){\n        if(leaf){c=colorBloom(i.uv,c);}\n        let field=springSubject(c,p,n,d,i.layer,interior(p,n),shadeLight(p,n),i.local);\n        let airLength=select(dist,dist*sat((p.z-u.other.x)/max(.001,p.z-u.eye.z)),u.other.z==2.);\n        return vec4f(springHaze(field,p,d,airLength),1.);\n    }\n    let q = i.local.xy + i.local.zz*vec2f(.393,.822);\n    let skin = k == 5;\n    switch k {\n        case 1: {\n            c = colorBloom(i.uv,c) * select(vec3f(.82,.84,.77), vec3f(.97,.756,.839), c.r > c.g*1.12);\n        }\n        case 4: {\n            c = colorBloom(i.uv,c);\n            c *= mix(vec3f(.52,.61,.56), vec3f(1.04,1.,.89), fbm(p.xy*.61)) *\n                 (.61+.39*smoothstep(0.,.28,i.local.z));\n        }\n        case 19: { c = colorBloom(i.uv,c); }\n        case 3: {\n            c = mix(vec3f(.017,.042,.024), vec3f(.12,.161,.081), fbm(q*.089)) * (.61+.8*noise2(q*.88));\n        }\n        case 8: {\n            c *= .71 + .38*fbm(i.uv*72.) + .12*sin(i.uv.x*921.+17.*noise2(i.uv*33.));\n        }\n        case 9: {\n            if ((abs(p.x)<14. && p.y<47.) || (p.x < -11. && p.y>84. && p.y<110.)) {\n                let wet = 1. - smoothstep(.014,.22,p.z+.064*(noise2(q*.86)-.41));\n                c *= 1.-.27*wet;\n                rough = mix(rough,.29,wet);\n            }\n        }\n        case 16: { c *= .66+.53*fbm(q*3.1)+.14*noise2(q*231.); }\n        case 17, 18, 10: { c *= .72+.48*noise2(q*vec2f(236.,47.)); }\n        case 26: { c *= .65+.54*fbm(q*1.04); }\n        case 20, 21: {\n            var foam = 1.;\n            if (k == 20) { foam = .66*noise2(p.xz*31. + vec2f(0.,u.eye.w*3.8)); }\n            c = mix(vec3f(.049,.123,.11), vec3f(.396,.539,.476), foam);\n        }\n        default: {}\n    }\n\n    let nd = dot(n,u.sun.xyz);\n    let nv = sat(-dot(n,d));\n    let flower = k==1 && c.r>c.g*1.12;\n    let transmit = select(.45,.62,flower);\n    let diffuse = select(select(sat(nd), sat((nd+.31)/1.31), skin),\n                         .072+.69*sat(nd)+transmit*sat(-nd), leaf);\n    let vis = shadeLight(p,n);\n    if (flower) {\n        c *= mix(vec3f(1.12,.98,.98),vec3f(.88,.78,.81),smoothstep(.25,.88,vis));\n    }\n    let shadowXY = p.xy-p.z*u.sun.xy/max(.43,u.sun.z)+vec2f(-.48,.253)*u.eye.w;\n    let passing = smoothstep(.54,.72,fbm(shadowXY*.043));\n    let direct = u.light.rgb * (u.sun.w*.3183*vis)*mix(1.,1.33-.46*passing,smoothstep(.35,.64,u.light.w));\n    var indirect = mix(vec3f(.237,.196,.144), vec3f(.67,.789,.941), .5+.5*n.z)*u.light.w;\n    indirect *= select(mix(.72,1.,vis), .85, leaf);\n    if (k == 19 || k == 3) { indirect *= .71; }\n    if (skin) {\n        let key = select(vec3f(-.68,-.56,.51),vec3f(.59,.67,.48),p.y<118.);\n        indirect += (vec3f(.132,.083,.055)+vec3f(.381,.301,.241)*sat(dot(n,key)))*u.light.w;\n        if (p.y>118. && p.x> -13.) {\n            let edge=unit3(vec3f(-5.96,122.62,2.12)-p);\n            indirect += vec3f(.18,.214,.28)*u.light.w*sat(dot(n,edge));\n        }\n    }\n    if (p.y > 38. && p.y < 66. && abs(p.x) < 6. && p.z < 8.) { indirect *= .39; }\n    if (p.y>86. && p.x> -48. && p.z<5.){\n        let side = sat(dot(n,normalize(vec3f(.43,-.86,.32))));\n        let shore = 1.-smoothstep(4.,7.3,length(p.xy-vec2f(-25.73,97.8)));\n        indirect += (vec3f(.239,.321,.478)*u.light.w + vec3f(.51,.46,.351)*side*u.sun.w*.126)*shore;\n        indirect += vec3f(.162,.135,.097)*u.light.w*(.33+.67*side)*smoothstep(106.,111.,p.y);\n    }\n    var result = c * (indirect + direct*diffuse + interior(p,n));\n    let spec = pow(sat(dot(n,unit3(u.sun.xyz-d))), mix(243.,12.,rough));\n    result += direct * spec * select(.013+.108*sq(1.-rough), .014, leaf);\n    if (k == 6 || k == 25 || k == 23 || k == 26) {\n        let scale = select(select(select(.8,.23,k==26),.63,k==23),1.21,k==25);\n        let catchlight = sat(dot(n,unit3(vec3f(-.45,-.6,.74)-d)));\n        result += scale*u.light.w*vec3f(.82,.91,1.)*pow(catchlight,select(95.,221.,k==25));\n    }\n    if (k == 8 || k == 10 || k == 18 || skin) {\n        result += vec3f(.86,.91,1.)*u.light.w*.046*sq(1.-nv)*(1.-nv);\n    }\n    if (k == 27 || k == 22) {\n        result = mix(vec3f(.26,.41,.4)*u.light.w, sky(reflect(d,n)), .2+.8*sq(1.-nv)) + direct*spec*.6;\n    }\n    if (k == 14) { result += c*(.02+.91*(1.-smoothstep(.11,.56,u.light.w)))*i.layer.y; }\n    else if (k == 15) { result += c*(.89+.15*sin(23.*u.eye.w))*max(2.,i.layer.y); }\n    else { result += c*max(0.,i.layer.y); }\n    if(RAIN){result=stormCoat(result,p,d,n,k,vis);}\n    // The mirror ray only travels through air between the surface and\n    // the reflected object. 'water' accounts for the other segment.\n    let airDist = select(dist,dist*sat((p.z-u.other.x)/max(.001,p.z-u.eye.z)),u.other.z==2.);\n    return vec4f(haze(result,p,d,airDist),1.);\n}\n\n@fragment fn water(i: Varying) -> @location(0) vec4f {\n    let p = i.P;\n    let time = u.eye.w;\n    let boat = u.boat;\n    let ray = p - u.eye.xyz;\n    let dist = length(ray);\n    let d = ray / max(.00001, dist);\n    let uv = i.clip.xy / u.viewport.xy;\n    let flow = currentAt(p,boat);\n    var slope = flow.xy;\n    var foam = flow.z;\n    for (var j = 0u; j < 10u; j++) {\n        let tap = u.taps[j];\n        let dt = tap.w;\n        if (tap.z <= 0. || dt >= 1.63) { continue; }\n        let r = p.xy-tap.xy;\n        let r2 = dot(r,r);\n        // At the end of the tap lifetime the wavefront is still within\n        // 1.03 m. Omit only the negligible outer tail of the Gaussian.\n        if (r2 > 3.61) { continue; }\n        let radius = sqrt(r2);\n        let ring = radius - .63*dt + .018*(noise2(p.xy*9.-vec2f(dt*.08))-.5);\n        let a = tap.z*(1.-smoothstep(.57,1.63,dt));\n        let h = .31*cos(61.*ring)*exp(-sq(ring/(.058+.088*dt)));\n        slope += r/max(.006,radius)*a*h/(1.+2.23*dt);\n        foam += a*noise2(p.xy*113.+vec2f(dt*4.))*exp(-14.*abs(radius-.028)-5.82*dt);\n    }\n    if(RAIN){slope+=rainRipples(p.xy,dist);}\n    let n = unit3(vec3f(-slope,1.));\n    let angle = sat(dot(-d,n));\n    let edge = 1.-angle;\n    let fresnel = .022+.978*sq(sq(edge))*edge;\n    // Both captures have their first row at the top. The mirror view\n    // already flips world Z, so only the displacement's Y sign changes.\n    let delta = -slope*vec2f(.19,.36);\n    let reflectedUV = clamp(uv+delta, vec2f(.001), vec2f(.999));\n    let reflected = textureSampleLevel(reflection,clamped,reflectedUV,0.).rgb;\n    var refr = clamp(uv-delta*.39, vec2f(.001), vec2f(.999));\n    let here = distanceZ(i.clip.z);\n    var back = readDepth(refr);\n    if (back < here) {\n        refr = uv;\n        back = readDepth(uv);\n    }\n    let depth = clamp((back-here)*max(.37,angle),0.,4.);\n    let stone = textureSampleLevel(baseMap,clamped,refr,0.).rgb;\n    let vis = shadeLight(p,n);\n    let rgb = studioWater(p,d,n,stone,reflected,depth,angle,fresnel,vis,foam);\n    return vec4f(haze(rgb,p,d,dist),select(1.,.36,INK));\n}\n\nfn lum(c: vec3f) -> f32 { return dot(c,vec3f(.2126,.7152,.0722)); }\n\n// Precomputed 12-point golden-angle spiral, with screen Y reversed.\n// The depth-aware focus kernel and contact occlusion share the same taps.\nconst aperture = array<vec2f,12>(\n    vec2f(.28867513, 0.),\n    vec2f(-.30102869, -.27576873),\n    vec2f(.04370964, .49808580),\n    vec2f(.35128678, -.45818220),\n    vec2f(-.63563127, .11242575),\n    vec2f(.59661896, .37953368),\n    vec2f(-.19826177, -.73758091),\n    vec2f(-.37634539, .72459010),\n    vec2f(.81348378, -.29705915),\n    vec2f(-.84379806, -.34833628),\n    vec2f(.40577364, .86718765),\n    vec2f(.29931776, -.95415349),\n);\n\n@fragment fn finish(i: Quad) -> @location(0) vec4f {\n    let st = i.st;\n    let z = readDepth(st);\n    let source = textureSampleLevel(baseMap,clamped,st,0.);\n    var c = source.rgb;\n    let lens = u.lens;\n    let focal = .001*lens.x;\n    let size = sq(focal)/max(.01,lens.z*(lens.y-focal))*abs(1.-lens.y/z)*u.viewport.x/.072;\n    let radius = select(clamp(.683+.72*size,.76,9.),clamp(.7+.46*size+.54*(1.-source.a),.77,4.),INK);\n    let zone = clamp(.12*z,.008,.25);\n    let invSize = vec2f(1.) / u.viewport.xy;\n    let invZ = 1./z;\n    var weight = 1.;\n    var ao = 0.;\n    var edge = 0.;\n    for (var k = 0u; k < 12u; k++) {\n        let v = aperture[k]*invSize;\n        let sampleUV = st + v*radius;\n        let z1 = readDepth(sampleUV);\n        if(INK){\n            let farther = readDepth(st+v*clamp(.00076*u.viewport.x,1.08,2.6));\n            edge+=smoothstep(.028,.154,(farther-z)*invZ);\n        }\n        let w = 1.-.91*smoothstep(.02,.14,abs(z-z1)*invZ);\n        c += textureSampleLevel(baseMap,clamped,sampleUV,0.).rgb*w;\n        weight += w;\n        let dd = z-readDepth(st+v*10.);\n        ao += smoothstep(zone*.06,zone*.36,dd)*(1.-smoothstep(zone,zone*3.,dd));\n    }\n    if(INK){return vec4f(inkPrint(c/weight,st*u.viewport.xy,ao,edge,z,source.a,size*1920./u.viewport.x),1.);}\n    let center = st-vec2f(.5);\n    var plate = c/weight;\n    if(RAIN && u.weather.x>.008){\n        let pos = u.inv * vec4f(center*vec2f(2.,-2.),.85,1.);\n        let axis = u.inv * vec4f(0.,0.,.85,1.);\n        let ray = unit3(pos.xyz/pos.w-u.eye.xyz);\n        let front = unit3(axis.xyz/axis.w-u.eye.xyz);\n        plate=showers(plate,ray,z/max(.1,dot(front,ray)),lens,u.viewport.x);\n    }\n    return vec4f(studioGrade(plate,dot(center,center),lens.w,ao),1.);\n\n}\n";

const depthRemap=new Matrix4().set(1,0,0,0, 0,1,0,0, 0,0,.5,.5, 0,0,0,1);
const projection=m=>depthRemap.clone().multiply(m);
const colorFormat='rgba16float',depthFormat='depth32float';
const kernel=`
  struct Blit {
    @builtin(position) clip: vec4f,
    @location(0) st: vec2f,
  }
  @vertex fn main(@builtin(vertex_index) i:u32) -> Blit {
    let st=vec2f(f32((i<<1u)&2u),f32(i&2u));
    return Blit(vec4f(st*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),st);
  }
  @group(0) @binding(0) var source:texture_2d<f32>;
  @group(0) @binding(1) var filterTex:sampler;
  @fragment fn downsample(i:Blit) -> @location(0) vec4f {
    return textureSample(source,filterTex,i.st);
  }`;

async function atlas(device,bytes){
  const layers=mapLayers(bytes);
  const imgFormat='rgba8unorm-srgb';
  const levels=10;
  const array=device.createTexture({
    label:'染料与纹理',size:[768,768,Math.max(1,layers.length)],format:imgFormat,mipLevelCount:levels,
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT
  });
  const module=device.createShaderModule({code:kernel});
  const pipeline=await device.createRenderPipelineAsync({
    layout:'auto',vertex:{module,entryPoint:'main'},
    fragment:{module,entryPoint:'downsample',targets:[{format:imgFormat}]}
  });
  const sampling=device.createSampler({magFilter:'linear',minFilter:'linear'});
  const view=(layer,level)=>array.createView({dimension:'2d',baseArrayLayer:layer,
                      arrayLayerCount:1,baseMipLevel:level,mipLevelCount:1});
  for(let b=0;b<layers.length;b+=6){
    const images=await Promise.all(layers.slice(b,b+6).map(blob=>createImageBitmap(blob,
      {premultiplyAlpha:'none',colorSpaceConversion:'none'})));
    const encoder=device.createCommandEncoder();
    for(const [j,img] of images.entries()){
      const layer=b+j;
      device.queue.copyExternalImageToTexture({source:img},{texture:array,origin:[0,0,layer]},[768,768]);
      img.close();
      let last=view(layer,0);
      for(let m=1;m<levels;m++){
        const next=view(layer,m);
        const pass=encoder.beginRenderPass({colorAttachments:[{view:next,loadOp:'clear',storeOp:'store'}]});
        pass.setPipeline(pipeline);
        pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
          {binding:0,resource:last},{binding:1,resource:sampling}
        ]}));
        pass.draw(3);pass.end();
        last=next;
      }
    }
    device.queue.submit([encoder.finish()]);
  }
  return array.createView({dimension:'2d-array'});
}

function resources(d) {
  const {VERTEX:V,FRAGMENT:F}=GPUShaderStage;
  const layout=entries=>d.createBindGroupLayout({entries:entries.map(([visibility,spec],binding)=>({binding,visibility,...spec}))});
  const read={buffer:{type:'read-only-storage'}},depth={texture:{sampleType:'depth'}};
  const scene=layout([[F|V,{buffer:{type:'uniform'}}],[V,read],[V,read],[V,read],
    [F,{texture:{viewDimension:'2d-array'}}],[F,{sampler:{}}]]);
  const light=layout([[F,depth],[F,{sampler:{type:'comparison'}}]]);
  const plate=layout([[F,{texture:{}}],[F,{texture:{}}],[F,depth],[F,{sampler:{}}]]);
  const group=(layout,items)=>d.createBindGroup({layout,entries:items.map((resource,binding)=>({resource,binding}))});
  const clamp=d.createSampler({magFilter:'linear',minFilter:'linear'});
  const wrap=d.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',
    addressModeU:'repeat',addressModeV:'repeat'});
  const compare=d.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'});
  return {scene,light,plate,group,wrap,compare,clamp};
}

async function pipelines(d,b,format,style) {
  const module=d.createShaderModule({label:'武陵春 · 水光与材质',code:'const QICHUN = '+(style==='petal')+';\nconst INK = '+(style==='ink')+';\nconst RAIN = '+(style==='rain')+';\n'+vertex+'\n'+fragments+'\n'+palette});
  const info=await module.getCompilationInfo();
  const errors=info.messages.filter(m=>m.type==='error');
  if(errors.length)throw Error(errors.map(e=>e.lineNum+' '+e.message).join('\n'));
  const packed=[{arrayStride:20,attributes:[
    {shaderLocation:0,format:'uint16x4',offset:0},
    {shaderLocation:1,format:'snorm8x4',offset:8},
    {shaderLocation:2,format:'unorm8x4',offset:12},
    {shaderLocation:3,format:'float16x2',offset:16},
  ]}];
  const make=(id,groups,screen=false,z=true)=>{
    const output=id==='finish'?format:colorFormat;
    return d.createRenderPipelineAsync({
      label:id,layout:d.createPipelineLayout({bindGroupLayouts:groups}),
      vertex:{module,entryPoint:screen?'screen':'vertex',buffers:screen?[]:packed},
      fragment:{module,entryPoint:id,targets:id==='shade'?[]:[{format:output}]},
      depthStencil:z?{format:depthFormat,depthCompare:'less-equal',depthWriteEnabled:!screen}:undefined,
      primitive:{topology:'triangle-list',cullMode:'none'}
    });
  };
  const common=[b.scene,b.light],layers=[...common,b.plate];
  const [shade,paint,sky,river,grade]=await Promise.all([
    make('shade',[b.scene]),make('paint',common),make('dome',common,true),
    make('water',layers),make('finish',layers,true,false)
  ]);
  return {shade,paint,sky,river,grade};
}

function geometry(device,world) {
  let nv=0,ni=0,nf=0;
  for(const item of world.items){
    item.baseVertex=nv;
    nv+=item.n;
    item.baseIndex=ni;
    ni+=item.indices.byteLength/(item.long?4:2);
    item.deformOffset=item.morph?nf+1:0;
    if(item.morph)nf+=item.n*6;
  }
  const vert=device.createBuffer({size:nv*20,usage:GPUBufferUsage.VERTEX,mappedAtCreation:true});
  const elem=device.createBuffer({size:ni*4,usage:GPUBufferUsage.INDEX,mappedAtCreation:true});
  const vertices=new Uint8Array(vert.getMappedRange());
  const indices=new Uint32Array(elem.getMappedRange());
  for(const item of world.items){
    const {long,indices:index}=item;
    const Index=long?Uint32Array:Uint16Array;
    vertices.set(item.vertices,item.baseVertex*20);
    indices.set(new Index(index.buffer,index.byteOffset,index.byteLength/(long?4:2)),item.baseIndex);
    for(const range of item.ranges)range.start=item.baseIndex+range.at/(long?4:2);
    item.vertices=item.indices=null;
  }
  elem.unmap();vert.unmap();
  const storage=size=>device.createBuffer({size:Math.max(16,size),usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
  const shape=storage(nf*4), materials=storage(world.raw.material.byteLength);
  device.queue.writeBuffer(materials,0,world.raw.material);
  const poses=new Float32Array(nf);
  world.uploadShape=o=>{
    const [pos,norm]=o.arrays;
    const offset=o.deformOffset-1;
    for(let i=0,j=offset;i<pos.length;i+=3,j+=6){
      poses[j]=pos[i];poses[j+1]=pos[i+1];poses[j+2]=pos[i+2];
      poses[j+3]=norm[i];poses[j+4]=norm[i+1];poses[j+5]=norm[i+2];
    }
    device.queue.writeBuffer(shape,offset*4,poses,offset,o.n*6);
  };
  const data=new Float32Array(world.capacity*20);
  function layer(tex,b) {
    const camera=device.createBuffer({size:544,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const models=storage(data.byteLength);
    const bind=b.group(b.scene,[...[camera,models,materials,shape].map(buffer=>({buffer})),tex,b.wrap]);
    return {camera,models,bind};
  }
  function draw(pass,layer,mode,water=false){
    const {draws,cursor}=world.gather(mode,water);
    if(!cursor)return;
    const {mtx}=world;
    pass.setVertexBuffer(0,vert);
    pass.setIndexBuffer(elem,'uint32');
    for(const {o,count,first,range} of draws){
      for(let j=first;j<first+count;j++){
        const k=j*20;
        for(let r=0;r<12;r++)data[k+r]=mtx[j*12+r];
        data[k+12]=o.offset[0];data[k+13]=o.offset[1];data[k+14]=o.offset[2];
        data[k+15]=o.baseVertex;
        data[k+16]=o.extent[0];data[k+17]=o.extent[1];data[k+18]=o.extent[2];
        data[k+19]=o.deformOffset;
      }
      pass.drawIndexed(range.len,count,range.start,o.baseVertex,first);
    }
    device.queue.writeBuffer(layer.models,0,data,0,cursor/12*20);
  }
  return {draw,layer};
}

function target(device,width,height,depthOnly=false) {
  const size=[width,height];
  const make=format=>device.createTexture({size,format,usage:GPUTextureUsage.COPY_SRC|
    GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
  const color=depthOnly?null:make(colorFormat);
  const depth=make(depthFormat);
  const rgb=color?.createView(),z=depth.createView();
  function pass(encoder,loadOp='clear'){
    return encoder.beginRenderPass({
      colorAttachments:rgb?[{view:rgb,loadOp,storeOp:'store'}]:[],
      depthStencilAttachment:{view:z,depthLoadOp:loadOp,depthStoreOp:'store',depthClearValue:1}
    });
  }
  function copy(encoder,dest) {
    encoder.copyTextureToTexture({texture:color},{texture:dest.color},size);
    encoder.copyTextureToTexture({texture:depth},{texture:dest.depth},size);
  }
  return {color,depth,rgb,z,pass,copy,dispose(){color?.destroy();depth.destroy()}};
}
function renderLoop(canvas,ctx,d,tex,program,b,world){
  const size=world.shadowSize;
  const shadow=target(d,size,size,true);
  const shadowGroup=b.group(b.light,[shadow.z,b.compare]);
  const mesh=geometry(d,world);
  const layers=Array.from({length:4},()=>mesh.layer(tex,b));
  const uniform=new Float32Array(136);
  let width=0,height=0,base,wet,mirror,post,postWet;
  function resize(w,h) {
    if(w===width&&h===height)return;
    width=w;height=h;
    canvas.width=w;canvas.height=h;
    base?.dispose();wet?.dispose();mirror?.dispose();
    base=target(d,w,h);
    wet=target(d,w,h);
    mirror=target(d,Math.ceil(w*.53),Math.ceil(h*.53));
    post=b.group(b.plate,[mirror.rgb,base.rgb,base.z,b.clamp]);
    postWet=b.group(b.plate,[mirror.rgb,wet.rgb,wet.z,b.clamp]);
  }
  function setScene(pass,mode){
    const {v}=world;
    const matrix=projection(mode===1?world.light:mode===2?world.mirror:world.vp);
    uniform.set(matrix.elements,0);
    uniform.set(projection(world.light).elements,16);
    uniform.set(matrix.invert().elements,32);
    (mode===2?world.mirrorEye:world.eye).toArray(uniform,48);
    uniform[51]=world.time;
    uniform.set(v.subarray(16,24),52);
    uniform.set(v.subarray(28,32),60);
    uniform.set([v[3],world.focus,v[11],v[15],width,height,...world.depth,world.plane,2*world.span/size,mode,size],64);
    uniform.set(world.waves,76);
    uniform.set(world.weather,116);
    uniform.set(world.soles,120);
    const layer=layers[mode];
    d.queue.writeBuffer(layer.camera,0,uniform);
    pass.setBindGroup(0,layer.bind);
    if(mode!==1)pass.setBindGroup(1,shadowGroup);
    return layer;
  }
  function background(encoder,target,mode) {
    const pass=target.pass(encoder);
    const layer=setScene(pass,mode);
    pass.setPipeline(program.sky);pass.draw(3);
    pass.setPipeline(program.paint);
    mesh.draw(pass,layer,mode);
    pass.end();
  }
  return (seconds,control,widthLimit=1600)=>{
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
    const ratio=Math.min(devicePixelRatio||1,widthLimit/Math.max(w,h));
    resize(Math.max(16,Math.round(w*ratio)),Math.max(16,Math.round(h*ratio)));
    world.update(seconds,w/h,control);
    const encoder=d.createCommandEncoder({label:'武陵春 · 一帧'});
    const sun=shadow.pass(encoder);
    const sunCam=setScene(sun,1);
    sun.setPipeline(program.shade);
    mesh.draw(sun,sunCam,1);
    sun.end();
    if(world.overWater)background(encoder,mirror,2);
    background(encoder,base,0);
    if(world.overWater){
      base.copy(encoder,wet);
      const waves=wet.pass(encoder,'load');
      const main=setScene(waves,3);
      waves.setBindGroup(2,post);
      waves.setPipeline(program.river);mesh.draw(waves,main,0,true);
      waves.end();
    }
    const out=encoder.beginRenderPass({colorAttachments:[{
      view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'
    }]});
    out.setPipeline(program.grade);
    out.setBindGroup(0,layers[0].bind);
    out.setBindGroup(1,shadowGroup);
    out.setBindGroup(2,world.overWater?postWet:post);
    out.draw(3);
    out.end();
    d.queue.submit([encoder.finish()]);
    return {faces:world.faces,calls:world.batches,eye:world.eye.toArray()};
  };
}

export async function startGPU(canvas,source,progress) {
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter || adapter.info?.isFallbackAdapter)throw Error('没有可用的 WebGPU 硬件');
  const d=await adapter.requestDevice();
  try{
    const warnings=[];
    d.onuncapturederror=e=>{
      if(warnings.length<3){warnings.push(e.error.message);console.error(e.error.message)}
    };
    d.pushErrorScope('validation');
    const fmt=navigator.gpu.getPreferredCanvasFormat();
    const b=resources(d);
    const [pipeline,tex]=await Promise.all([pipelines(d,b,fmt,source.style),atlas(d,source.textures)]);
    progress(.91,'textures');
    const world=new Scene(source);
    const ctx=canvas.getContext('webgpu');
    if(!ctx)throw Error('浏览器无法建立 WebGPU 画布');
    ctx.configure({device:d,format:fmt,alphaMode:'opaque'});
    const frame=renderLoop(canvas,ctx,d,tex,pipeline,b,world);
    const error=await d.popErrorScope();
    if(error)throw Error(error.message);
    progress(1,'done');
    return {world,device:d,frame,name:'WebGPU',warnings};
  }catch(e){
    d.destroy();
    throw e;
  }
}
