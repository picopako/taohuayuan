// Headset tiers, the frame governor and the story clock, without a browser.
import {detectTier,chooseTier,governor,tiers} from '../quality.mjs'
const checks=[]
const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label)}
assert(detectTier('PICO 4 Ultra Android')==='balanced'&&detectTier('PICO 4 Android')==='smooth','known headsets')
assert(detectTier('Android VR','Adreno (TM) 740')==='balanced'&&detectTier('Android VR','Adreno (TM) 650')==='smooth','headsets by GPU')
assert(detectTier('Android VR','')==='smooth'&&detectTier('Macintosh','Apple M3')==='studio','unknown starts low, desktop high')
assert(chooseTier('ultra','PICO 4 Android')==='high'&&chooseTier('light','PICO 4 Ultra')==='smooth','page buttons override')
assert(Object.values(tiers).every(t=>t.scale>.65),'every tier is sharper than the blurred edition')
const g=governor();g.start(72)
for(let i=0;i<500;i++)g.sample(14)
assert(g.level===0,'steady frames keep full size')
for(let i=0;i<500;i++)g.sample(i%30?14:40)
assert(g.level===0,'rare hitches are ignored')
for(let i=0;i<500;i++)g.sample(28,true)
assert(g.level===0,'menus and cuts are ignored')
for(let i=0;i<500;i++)g.sample(28)
assert(g.level>=1&&g.size<1,'sustained late frames shrink the picture')
const level=g.level
for(let i=0;i<900;i++)g.sample(13)
assert(g.level===level,'no pumping back up')

// A fake thread answers when told to. Every pose must come from whole ticks.
globalThis.location={search:''}
let port,sent=[]
globalThis.window=globalThis
globalThis.Worker=class{constructor(){port=this}postMessage(m){sent.push(m)}terminate(){}}
const {openStory}=await import('../motion.mjs')
const world={items:[],raw:{rest:new Float32Array(12),cam:new Float32Array(32),cuts:new Set([200])}}
let returned
const source={tracks:new ArrayBuffer(8),keepTracks(b){returned=b}}
const story=openStory(world,source,{})
port.onmessage({data:{ready:true}})
const answer=()=>{
  const jobs=sent.filter(m=>m.tick);sent=[]
  for(const {tick,era} of jobs)port.onmessage({data:{era,cost:5,snapshot:{tick,shapes:new Map(),last:world.raw.cuts.has(tick+1),
    m:new Float32Array(1),list:new Int32Array(1),spheres:new Float32Array(1)}}})
}
const at=tick=>story.at((tick-1)/24)
assert(at(100)===null,'nothing is shown before the first whole tick')
answer();at(2000);answer();at(3000)
assert(at(100)!==undefined,'seeking before the first picture is safe')
for(let i=0;i<4;i++){answer();at(100)}
let s=at(100.5)
assert(s.a.tick===100&&s.b.tick===101&&Math.abs(s.t-.5)<1e-6,'both ticks around the moment')
s=at(103.5);const held=s.a.tick
assert(held<=103&&(s.b===null)===(s.t===0),'late work holds a whole pose')
for(let i=0;i<4;i++){answer();s=at(103.5)}
assert(s.a.tick===103&&s.b.tick===104,'catches up')
for(let i=0;i<6;i++){at(199.6);answer()}
s=at(199.6)
assert(s.a.tick===199&&s.b===null&&s.t===0,'never blends across a cut')
const old=at(199.6).a;s=at(50)
assert(s.a===old,'a seek keeps the last picture until the new one is whole')
for(let i=0;i<4;i++){answer();s=at(50)}
assert(s.a.tick===50,'then jumps')
// The thread falls permanently behind: the picture must still move forward.
let last=0,moves=0
for(let i=0;i<60;i++){const n=at(60+i*2.4);if(n.a.tick>last){moves++;last=n.a.tick}if(i%2)answer()}
assert(moves>15,'a slow thread still advances')
const closed=story.close()
port.onmessage({data:{buffer:new ArrayBuffer(3)}})
await closed
assert(returned.byteLength===3,'film data handed back')
console.log(checks.length,'motion checks passed')
