// Headset tiers, one per generation of hardware. 'scale' is the resolution of
// each eye relative to the runtime's recommendation. The previous edition
// used .49 for the live colours and .65 for ink. 'studio' has the film's
// complete shading, which only a desktop GPU can draw twice in time.
export const tiers={
  smooth:{scale:.75,foveation:.6,lean:true,shadow:1024,every:2,
    view:{detail:.8,least:5,fine:220,medium:120,ground:7,grass:9,reeds:90}},
  balanced:{scale:.92,foveation:.35,lean:true,shadow:1536,every:2,
    view:{detail:1,least:3,fine:200,medium:90,ground:16,grass:15,reeds:150}},
  high:{scale:1.1,foveation:.1,lean:true,shadow:2048,every:1,
    view:{detail:1.2,least:1.8,fine:180,medium:66,ground:30,grass:24,reeds:220}},
  studio:{scale:1.15,foveation:0,lean:false,shadow:2048,every:1,
    view:{detail:1.3,least:1.2,fine:150,medium:50,ground:40,grass:32,reeds:265}}
}

// Known headsets first, then the GPU generation. An unknown one starts low.
export function detectTier(userAgent='',gpu=''){
  if(/PICO\s*Space\s*Pro/i.test(userAgent))return 'high'
  if(/PICO\s*4\s*Ultra|Quest\s*3/i.test(userAgent))return 'balanced'
  if(/PICO\s*(4|Neo|G3)|Quest\s*(2|Pro)/i.test(userAgent))return 'smooth'
  const adreno=+(/Adreno\D*(\d{3})/i.exec(gpu)?.[1]||0)
  if(adreno)return adreno>=800?'high':adreno>=700?'balanced':'smooth'
  return /Android|Mobile|VR\b/i.test(userAgent)?'smooth':'studio'
}
// The page's own quality buttons. 'auto' asks the hardware.
export function chooseTier(level,userAgent='',gpu=''){
  const auto=detectTier(userAgent,gpu)
  if(auto==='studio')return {light:'balanced',high:'high'}[level]??auto
  return {light:'smooth',high:'balanced',ultra:'high'}[level]??auto
}

// Shrink the picture only after two consecutive windows of late frames. Do
// not grow it again in the same session, or it would pump between two sizes.
export function governor(sizes=[1,.88,.78,.7]){
  let period=1000/72,count=0,late=0,strikes=0,level=0,settle=90
  return {
    get size(){return sizes[level]},get level(){return level},
    start(hz){period=1000/(hz||72);count=late=strikes=level=0;settle=90},
    // A cut, a seek or an interruption says nothing about the steady load.
    sample(ms,busy=false){
      if(level===sizes.length-1)return
      if(busy||!(ms>0)||ms>250){settle=45;count=late=0;return}
      if(settle>0){settle--;return}
      count++
      if(ms>period*1.6)late++
      if(count<72)return
      strikes=late>count*.2?strikes+1:0
      count=late=0
      if(strikes===2){level++;strikes=0;settle=60}
    }
  }
}
