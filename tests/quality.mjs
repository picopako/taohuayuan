import assert from 'node:assert/strict';
import {Governor,levels,startLevel} from '../src/live/quality.js';

assert.equal(startLevel({}),3);
assert.equal(startLevel({width:390,touch:true}),1);
assert.equal(startLevel({width:1180,touch:true}),2);
assert.equal(startLevel({cores:4}),2);
assert.equal(startLevel({gpu:'intel gen-12lp'}),2);
assert.equal(startLevel({gpu:'Intel(R) Arc(TM) A770'}),3);
assert.equal(startLevel({gpu:'apple metal-3'}),3);
assert.equal(startLevel({gpu:'ANGLE (Google, Vulkan, SwiftShader)'}),0);
assert.ok(levels.every((l,i)=>!i||l.width>levels[i-1].width&&l.detail>levels[i-1].detail));

const run=(g,fps,seconds)=>{for(let i=0;i<fps*seconds;i++)g.sample(1000/fps)};
let g=new Governor(3);run(g,60,4);assert.equal(g.level,3,'短暂流畅不升档');
run(g,60,3);assert.equal(g.level,4,'持续流畅才升档');
run(g,60,60);assert.equal(g.level,4,'自动不进入精细');
g=new Governor(3);run(g,28,1.2);assert.equal(g.level,2,'持续掉帧降一档');
g=new Governor(3);run(g,15,1.2);assert.equal(g.level,1,'严重掉帧降两档');
g=new Governor(3);run(g,40,2);assert.equal(g.level,3);run(g,40,2);assert.equal(g.level,2,'长时间 40 帧降一档');
// A machine that holds rung 2 at 60 but rung 3 only at 30 must not pump.
g=new Governor(3);let changes=0,last=3;
for(let spent=0;spent<240000;){const dt=g.level>=3?33:16.7;spent+=dt;g.sample(dt);if(g.level!==last){changes++;last=g.level}}
assert.ok(changes<=7,'四分钟内最多三次试探，实际 '+changes);
g=new Governor(2);for(let i=0;i<50;i++)g.sample(500);assert.equal(g.level,2,'加载停顿不计入');
g=new Governor(0);run(g,10,10);assert.equal(g.level,0);
console.log('quality ok, changes',changes);
