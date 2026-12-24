// Six rungs shared by both renderers. 'shadow' is the side of the sun map.
export const levels=[
  {width:896,detail:.39,shadow:1024},{width:1152,detail:.56,shadow:1536},
  {width:1440,detail:.74,shadow:2048},{width:1664,detail:1.0,shadow:2048},
  {width:1920,detail:1.21,shadow:2048},{width:2400,detail:1.51,shadow:2048}
];
export const settings={light:1,high:4,ultra:5};
const TOP=4;

// First guess, before a single frame has been timed.
export function startLevel({width=1280,touch=false,cores=8,memory=8,gpu=''}={}){
  if(/swiftshader|llvmpipe|softpipe|basic render/i.test(gpu))return 0;
  if(width<720)return 1;
  const integrated=/intel/i.test(gpu)&&!/\barc\b|xe-?hpg|xe2-?hpg/i.test(gpu);
  if(touch||cores<=4||memory<=4||integrated)return 2;
  return 3;
}

// Drop detail before the viewer notices sustained judder. Raise it slowly,
// and remember a rung that could not be held, so that quality never pumps.
export class Governor {
  constructor(level){this.level=level;this.fps=0;this.now=0;this.blocked=new Map();this.fresh()}
  // Call after a seek, a page switch or a change of quality.
  fresh(){this.span=this.count=this.good=this.weak=this.skip=0}
  sample(dt){
    this.now+=dt;
    // Loading, seeking and hidden tabs say nothing about the renderer.
    if(dt<3||dt>350)return false;
    // The first frames on a new rung also allocate its render targets.
    if(this.skip<4){this.skip++;return false}
    this.span+=dt;this.count++;
    if(this.span<760)return false;
    this.fps=1000*this.count/this.span;this.span=this.count=0;
    const {fps,level}=this;
    if(fps<34)return this.move(level-(fps<21?2:1));
    // 34 to 48 is watchable, but a steady 40 is worth one step down.
    this.weak=fps<48?this.weak+1:0;
    if(this.weak>=4)return this.move(level-1);
    this.good=fps>=55?this.good+1:0;
    if(this.good<6||level>=TOP||(this.blocked.get(level+1)?.until??0)>this.now)return false;
    return this.move(level+1);
  }
  move(next){
    next=Math.max(0,Math.min(TOP,next));
    if(next===this.level){this.weak=this.good=0;return false}
    if(next<this.level){
      // One minute at first, then two, four, eight.
      const wait=Math.min(480000,2*(this.blocked.get(this.level)?.wait??30000));
      this.blocked.set(this.level,{wait,until:this.now+wait});
    }
    this.level=next;this.fresh();
    return true;
  }
}
