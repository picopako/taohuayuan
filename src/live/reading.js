// Where the viewer left off and which passages were heard. This browser only.
const PLACE='wuling-place',HEARD='wuling-heard';
const load=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
const save=(key,value)=>{try{value===null?localStorage.removeItem(key):localStorage.setItem(key,JSON.stringify(value))}catch{}};

export class Reading {
  constructor(sections,length){
    this.sections=sections;this.length=length;this.at=-Infinity;
    const heard=load(HEARD);
    this.heard=new Set(Array.isArray(heard)?heard.filter(i=>Number.isInteger(i)&&i>=0&&i<sections.length):[]);
  }
  index(t){return Math.max(0,this.sections.findLastIndex(row=>row[0]<=t+.0001))}
  name(t){return this.sections[this.index(t)][1]}
  // Too near either end there is nothing to resume.
  get place(){
    const saved=load(PLACE),t=Number(saved?.t);
    return t>=8&&t<this.length-5?t:null;
  }
  keep(t,style){this.at=t;save(PLACE,{t:+t.toFixed(2),style,name:this.name(t)})}
  forget(){save(PLACE,null)}
  // Called on every frame of playback, but writes at most every two seconds.
  follow(t,style){
    if(Math.abs(t-this.at)>2)this.keep(t,style);
    const i=this.index(t),from=this.sections[i][0],to=this.sections[i+1]?.[0]??this.length;
    if(!this.heard.has(i)&&t>from+.6*(to-from)){this.heard.add(i);save(HEARD,[...this.heard])}
  }
  // Back to the head of this passage first, then to the one before.
  step(t,by){
    const i=this.index(t);
    if(by<0)return this.sections[t-this.sections[i][0]>2?i:Math.max(0,i-1)][0];
    return this.sections[Math.min(this.sections.length-1,i+1)][0];
  }
}
