// The viewer steers a target. The lens follows it smoothly, so a wheel click,
// a held key and a quick drag all arrive as one continuous movement.
export const focus=()=>({x:0,y:0,yaw:0,pitch:0,zoom:1});
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const STEP=.04,PACE=.62,PITCH=2.05;

export class Camera {
  constructor(still=false){this.still=still;this.held=new Set();this.cut()}
  // A new shot starts at the director's framing, without a visible move.
  cut(){this.aim=focus();this.view=focus();this.spin=[0,0];this.trace=null;this.last=0}
  // The viewer asked to return. Take the short way round.
  home(){
    this.aim=focus();this.spin=[0,0];
    const turn=2*Math.PI;
    this.view.yaw-=turn*Math.round(this.view.yaw/turn);
  }
  zoom(k){this.aim.zoom=clamp(this.aim.zoom*k,.15,2.84)}
  pan(x,y){this.aim.x+=x;this.aim.y+=y}
  turn(yaw,pitch){this.aim.yaw+=yaw;this.aim.pitch=clamp(this.aim.pitch+pitch,-PITCH,PITCH)}
  // Dragging also keeps the last speed for the release.
  drag(yaw,pitch,now){
    this.turn(yaw,pitch);
    const dt=now-(this.trace?.at??now),old=this.trace?.v??[0,0];
    const mix=dt>0?Math.min(1,dt/40):0;
    this.trace={at:now,v:dt>0?[old[0]+mix*(yaw/dt-old[0]),old[1]+mix*(pitch/dt-old[1])]:old};
  }
  grab(){this.spin=[0,0];this.trace=null}
  release(now){
    const {trace}=this;this.trace=null;
    // A pause before letting go means "stay here".
    if(!this.still&&trace&&now-trace.at<60)this.spin=trace.v.map(v=>clamp(v,-.004,.004));
  }
  press(key){
    if(this.held.has(key))return;
    this.held.add(key);
    this.pan(key==='a'?-STEP:key==='d'?STEP:0,key==='s'?-STEP:key==='w'?STEP:0);
    this.heldFor=0;
  }
  lift(key){this.held.delete(key)}
  // Returns true while the lens is still travelling.
  step(now){
    const {aim,view,spin,held}=this;
    const dt=this.last?Math.min(50,now-this.last):16;
    if(held.size){
      this.heldFor+=dt;
      if(this.heldFor>140){
        const d=PACE*dt/1000;
        this.pan(d*(held.has('d')-held.has('a')),d*(held.has('w')-held.has('s')));
      }
    }
    if(spin[0]||spin[1]){
      this.turn(spin[0]*dt,spin[1]*dt);
      const fade=Math.exp(-dt/230);
      spin[0]*=fade;spin[1]*=fade;
      if(Math.hypot(...spin)<.00002)spin[0]=spin[1]=0;
    }
    const k=this.still?1:1-Math.exp(-dt/70);
    let rest=0;
    for(const key of ['x','y','yaw','pitch']){
      const d=aim[key]-view[key];
      view[key]+=d*k;rest=Math.max(rest,Math.abs(d)*(1-k));
    }
    const z=Math.log(aim.zoom/view.zoom);
    view.zoom*=Math.exp(z*k);rest=Math.max(rest,Math.abs(z)*(1-k));
    if(rest<.0004&&!held.size&&!spin[0]&&!spin[1]){
      Object.assign(view,aim);this.last=0;
      return false;
    }
    this.last=now;
    return true;
  }
}
