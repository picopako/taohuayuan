import assert from 'node:assert/strict';
const store=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const {Camera}=await import('../src/live/camera.js'),{Reading}=await import('../src/live/reading.js');

let now=1000;const settle=(c,ms=3000)=>{const end=now+ms;let n=0;while(now<end){now+=16.7;n++;if(!c.step(now))return n}return Infinity};
let c=new Camera();assert.equal(c.step(now),false,'静止时不重绘');
c.zoom(.5);c.step(now+=16);assert.ok(c.view.zoom<1&&c.view.zoom>.5,'推拉有过渡');
assert.ok(settle(c)<60);assert.equal(c.view.zoom,.5);
for(let i=0;i<99;i++)c.zoom(.5);assert.equal(c.aim.zoom,.15);
c=new Camera();for(let i=0;i<8;i++)c.drag(.02,0,now+=16);
const aim=c.aim.yaw;c.release(now+5);settle(c);assert.ok(c.view.yaw>aim+.05&&c.view.yaw<aim+1,'松手后有惯性，且会停');
c=new Camera();for(let i=0;i<8;i++)c.drag(.02,0,now+=16);
const held=c.aim.yaw;c.release(now+200);settle(c);assert.equal(c.view.yaw,held,'停住再松手不滑动');
c.aim.yaw=c.view.yaw=13;c.home();assert.ok(Math.abs(c.view.yaw)<=Math.PI);settle(c);assert.equal(c.view.yaw,0);
c.press('d');c.step(now+=16);c.lift('d');settle(c);assert.ok(Math.abs(c.view.x-.04)<1e-9,'轻点仍是一步');
c.press('d');for(let i=0;i<60;i++)c.step(now+=16.7);c.lift('d');settle(c);assert.ok(c.view.x>.4,'长按连续平移');
c.cut();assert.deepEqual(c.view,{x:0,y:0,yaw:0,pitch:0,zoom:1});
c=new Camera(true);c.zoom(.5);c.step(now+=16);assert.equal(c.view.zoom,.5,'减少动态效果时立即到位');

const sections=[[0,'甲'],[10,'乙'],[20,'丙']];
let r=new Reading(sections,30);assert.equal(r.place,null);
r.keep(12,'ink');assert.equal(r.place,12);assert.equal(JSON.parse(store.get('wuling-place')).name,'乙');
r.keep(3,'ink');assert.equal(r.place,null,'开头不提示继续');
assert.equal(r.step(15,-1),10);assert.equal(r.step(11,-1),0);assert.equal(r.step(15,1),20);assert.equal(r.step(25,1),20);
r.follow(12,'ink');assert.ok(!r.heard.has(1));r.follow(17,'ink');assert.ok(r.heard.has(1));
assert.ok(new Reading(sections,30).heard.has(1));
store.set('wuling-heard','{bad');store.set('wuling-place','"x"');r=new Reading(sections,30);assert.equal(r.heard.size,0);assert.equal(r.place,null);
console.log('viewer ok');
