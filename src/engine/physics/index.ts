export type RotationMode = 'clockwise' | 'counterclockwise' | 'alternating' | 'wave' | 'random' | 'spiral' | 'irregular' | 'beat';
export interface PhysicsSettings {
  count: number; seed: number; targetDuration: number; spacing: number; thickness: number;
  gap: number; rotationSpeed: number; rotationMode: RotationMode; ballRadius: number;
  initialSpeed: number; gravity: number; friction: number; restitution: number;
  minSpeed: number; maxSpeed: number; hz: number; finale: number; bpm: number;
}
export const defaults: PhysicsSettings = {
  count: 2000, seed: 7319, targetDuration: 60, spacing: 0.13, thickness: 0.075,
  gap: 2.07, rotationSpeed: 0.634, rotationMode: 'irregular', ballRadius: 1.8,
  initialSpeed: 1, gravity: 0, friction: 0, restitution: 0.999,
  minSpeed: 1, maxSpeed: 2500, hz: 120, finale: 0.75, bpm: 120
};
type NumericKey = Exclude<keyof PhysicsSettings,'rotationMode'>;
export const limits: Record<NumericKey, [number,number]> = {
  count:[10,3000], seed:[0,2147483647], targetDuration:[1,120], spacing:[0.06,1],
  thickness:[0.015,0.9], gap:[0.15,3.6], rotationSpeed:[0,2], ballRadius:[0.4,5],
  initialSpeed:[0.25,4], gravity:[-30,30], friction:[0,0.08], restitution:[0.65,1],
  minSpeed:[0.1,20], maxSpeed:[20,10000], hz:[120,240], finale:[0,2], bpm:[30,300]
};
export const presets: Record<string, Partial<PhysicsSettings>> = {
  '100 Halka':{count:100}, '500 Halka':{count:500}, '1000 Halka':{count:1000},
  '2000 Halka — Original':{...defaults}, '3000 Halka — Extreme':{count:3000},
  'Fast Escape':{count:500,targetDuration:15}, 'Slow Escape':{count:2000,targetDuration:90},
  'Impossible Looking Escape':{count:3000,gap:0.65}, 'Beat Synchronized':{rotationMode:'beat'},
  'Minimal Escape':{count:100,rotationSpeed:0.12}, 'Cinematic Escape':{count:1500,finale:1.5}
};
export function validateSettings(input: Partial<PhysicsSettings>): PhysicsSettings {
  const s = {...defaults,...input};
  for (const key of Object.keys(limits) as NumericKey[]) {
    const [lo,hi] = limits[key];
    if (!Number.isFinite(s[key]) || s[key]<lo || s[key]>hi)
      throw new Error(key+' için geçerli aralık '+lo+' – '+hi+'.');
  }
  if (!Number.isInteger(s.count) || !Number.isInteger(s.seed) || ![120,240].includes(s.hz))
    throw new Error('Halka sayısı ve seed tam sayı, fizik hızı 120 veya 240 Hz olmalıdır.');
  if (s.thickness>=s.spacing || s.minSpeed>s.maxSpeed) throw new Error('Halka kalınlığı aralıktan küçük olmalı ve hız sınırları uyumlu olmalıdır.');
  if (!['clockwise','counterclockwise','alternating','wave','random','spiral','irregular','beat'].includes(s.rotationMode))
    throw new Error('Dönüş modu geçersiz.');
  return s;
}
export interface Ring {
  id:number; radius:number; thickness:number; angle:number; speed:number; gap:number;
  color:number; opacity:number; breakTime:number;
}
export interface PhysicsEvent {time:number; type:'break'|'bounce'|'escape'; ring:number; x:number; y:number}
export interface Timeline {
  settings:PhysicsSettings; rings:Ring[]; events:PhysicsEvent[]; duration:number; escapeTime:number|null;
  ballRadius:number; outerRadius:number; samples:Float32Array; attempts:number;
}
export const ringAngle = (r:Ring,t:number) => r.angle + r.speed*t;
const tau=2*Math.PI;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const wrap=(angle:number)=>angle-tau*Math.floor((angle+Math.PI)/tau);
function random(seed:number) {
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function rotation(s:PhysicsSettings,i:number,jitter:number) {
  const p=i/Math.max(1,s.count-1);
  switch(s.rotationMode) {
    case 'clockwise':return s.rotationSpeed*(0.8+0.2*p);
    case 'counterclockwise':return -s.rotationSpeed*(0.8+0.2*p);
    case 'alternating':return s.rotationSpeed*(i%2===0?1:-1);
    case 'wave':return s.rotationSpeed*Math.cos(tau*p);
    case 'random':return s.rotationSpeed*(2*jitter-1);
    case 'beat':return s.rotationSpeed*s.bpm/120*(0.7+0.3*Math.sin(p*tau));
    case 'irregular':return s.rotationSpeed;
    case 'spiral':return s.rotationSpeed*(0.6+0.4*p);
  }
}
interface Particle {x:number;y:number;vx:number;vy:number}
interface Contact {time:number;nx:number;ny:number;wallVx:number;wallVy:number}
const epsilon=1e-7;
// Positive root for a swept point leaving a disk. Taking this root also works
// when a sweep starts on a wall and travels inward across the entire circle.
function outward(p:Particle,r:number):number {
  const a=p.vx*p.vx+p.vy*p.vy,b=p.x*p.vx+p.y*p.vy;
  const disc=b*b-a*(p.x*p.x+p.y*p.y-r*r);
  return a>0 && disc>=0 ? (-b+Math.sqrt(disc))/a : Infinity;
}
function lowerBound(rings:Ring[],value:number) {
  let lo=0,hi=rings.length;
  while(lo<hi){const m=(lo+hi)>>>1;if(rings[m].radius<value)lo=m+1;else hi=m;}
  return lo;
}
// The distance to the centerline of a circular arc is analytic. Conservative
// advancement includes endpoint motion so a rotating cap cannot tunnel into the ball.
export function sweepArc(p:Particle,r:Ring,ball:number,t:number,dt:number):Contact|null {
  const size=ball+r.thickness/2, speed=Math.hypot(p.vx,p.vy), bound=speed+Math.abs(r.speed)*r.radius;
  const radial=Math.hypot(p.x,p.y);
  if(Math.abs(radial-r.radius)>size+speed*dt+epsilon || bound<epsilon) return null;
  const start=Math.atan2(p.y,p.x),center=ringAngle(r,t);
  const angularTravel= speed*dt/Math.max(epsilon,radial-speed*dt)+Math.abs(r.speed)*dt;
  if(Math.abs(wrap(start-center))+angularTravel+Math.asin(Math.min(1,size/r.radius))<r.gap/2)return null;
  let elapsed=0;
  for(let iteration=0;iteration<96 && elapsed<=dt;iteration++) {
    const x=p.x+p.vx*elapsed,y=p.y+p.vy*elapsed;
    const a=Math.atan2(y,x),mid=center+r.speed*elapsed,offset=wrap(a-mid);
    const cap=Math.abs(offset)<r.gap/2;
    const nearest=cap?mid+(offset>=0?1:-1)*r.gap/2:a;
    const cx=r.radius*Math.cos(nearest),cy=r.radius*Math.sin(nearest);
    const d=Math.hypot(x-cx,y-cy),clear=d-size;
    const nx=(x-cx)/Math.max(epsilon,d),ny=(y-cy)/Math.max(epsilon,d);
    const wallVx=cap?-r.speed*cy:0,wallVy=cap?r.speed*cx:0;
    if(clear<epsilon){
      if((p.vx-wallVx)*nx+(p.vy-wallVy)*ny<-epsilon)
        return {time:elapsed,nx,ny,wallVx,wallVy};
      if(!cap && x*p.vx+y*p.vy<=0 && radial<=r.radius) {
        const next=outward(p,r.radius-size);
        if(next>elapsed+epsilon && next<=dt) {elapsed=next;continue;}
      }
      return null;
    }
    // For solid interior-wall impacts use the exact exit root when the entire
    // angular sweep remains over the arc, even for a grazing contact.
    if(!cap && Math.abs(offset)>r.gap/2+angularTravel && Math.hypot(x,y)<r.radius-size) {
      const hit=outward(p,r.radius-size);
      if(hit>dt || hit<elapsed)return null;
      const hx=p.x+p.vx*hit,hy=p.y+p.vy*hit,n=Math.hypot(hx,hy);
      return {time:hit,nx:-hx/n,ny:-hy/n,wallVx:0,wallVy:0};
    }
    elapsed+=clear/bound;
  }
  return null;
}
function impact(p:Particle,c:Contact,s:PhysicsSettings) {
  const dot=(p.vx-c.wallVx)*c.nx+(p.vy-c.wallVy)*c.ny;
  p.vx-=(1+s.restitution)*dot*c.nx;p.vy-=(1+s.restitution)*dot*c.ny;
  p.x+=c.nx*epsilon*4;p.y+=c.ny*epsilon*4;
}
function forces(p:Particle,s:PhysicsSettings,dt:number) {
  p.vy+=s.gravity*dt;
  const v=Math.hypot(p.vx,p.vy);
  if(v>0){const k=clamp(v*Math.exp(-s.friction*dt),s.minSpeed,s.maxSpeed)/v;p.vx*=k;p.vy*=k;}
}
function makeLayout(s:PhysicsSettings,rng:()=>number) {
  const gates=new Set([Math.floor(s.count*0.08),Math.floor(s.count*0.45),Math.floor(s.count*0.77)]);
  const rings:Ring[]=[];
  let r=75;
  for(let i=0;i<s.count;i++){
    if(gates.has(i))r+=2*s.ballRadius+s.thickness+0.1;
    rings.push({id:i,radius:r,thickness:s.thickness,gap:s.gap,angle:0,
      speed:rotation(s,i,rng()),color:Math.round(145+80*Math.cos(i*0.075)),opacity:0.9,
      breakTime:Infinity});
    r+=s.spacing;
  }
  return {rings,gates};
}
interface Design {rings:Ring[]; initial:Particle; maxTime:number}
function irregularDesign(s:PhysicsSettings,rings:Ring[],rng:()=>number):Design {
  const tempo=60/s.targetDuration;
  const bandSize=Math.max(12,Math.round(s.count/10));
  const launch=rng()*tau;
  const offset=18;
  const speed=clamp(560*tempo*s.initialSpeed,s.minSpeed,s.maxSpeed);
  // Phase the first opening against a trial chord so the shot begins with several rebounds.
  const wallRadius=75-s.ballRadius-s.thickness/2;
  const halfChord=Math.sqrt(wallRadius**2-offset**2);
  const bounces=Math.max(1,Math.round((2.25/tempo*speed/halfChord-1)/2));
  const arrival=(2*bounces+1)*halfChord/speed;
  const hitAngle=launch+Math.asin(offset/wallRadius)-bounces*2*Math.acos(offset/wallRadius);
  let heading=hitAngle-s.rotationSpeed*tempo*arrival, start=0, length=0, width=1, curl=0;
  let radius=75;
  for (const ring of rings) {
    if (ring.id===start+length) {
      start=ring.id;
      length=Math.round(bandSize*(.55+1.05*rng()));
      if (start>0) {
        heading+=(rng()<.5?-1:1)*(.8+1.65*rng());
        radius+=2*s.ballRadius+s.thickness;
      }
      width=.53+.62*rng();
      curl=(rng()-.5)*.9;
    }
    const progress=(ring.id-start)/length;
    const entrance=start===0 ? .22+.78*Math.min(1,progress*6) : 1;
    const left=(rng()-.5)*.36*entrance;
    const right=(rng()-.5)*.36*entrance;
    ring.radius=radius;
    radius+=s.spacing;
    ring.angle=heading+curl*Math.sin(Math.PI*progress)+(left+right)/2;
    ring.gap=clamp(s.gap*width*entrance+right-left,.15,3.6);
    ring.speed=s.rotationSpeed*tempo;
  }
  const initial={x:-offset*Math.sin(launch),y:offset*Math.cos(launch),
    vx:speed*Math.cos(launch),vy:speed*Math.sin(launch)};
  return {rings,initial,maxTime:Math.min(300,Math.max(12,s.targetDuration*2.2))};
}

function design(s:PhysicsSettings,attempt:number):Design {
  const rng=random(s.seed+attempt*10007);
  const {rings,gates}=makeLayout(s,rng);
  if (s.rotationMode==='irregular') return irregularDesign(s,rings,rng);
  if (s.rotationMode==='spiral') {
    // Adjacent arcs share long channels. Each channel bends toward a seeded
    // heading, independently of the previous bend's direction and width.
    let start=rng()*tau, end=start, startWidth=1, endWidth=1;
    let span=0, step=0;
    for(const ring of rings){
      if(step===span){
        start=end; startWidth=endWidth;
        end=start+(rng()-.5)*2.1;
        endWidth=.94+.48*rng();
        span=110+Math.floor(rng()*190); step=0;
      }
      const u=step++/span, blend=u*u*(3-2*u);
      ring.radius=75+ring.id*s.spacing;
      ring.angle=start+(end-start)*blend+(rng()-.5)*.14;
      ring.gap=clamp(s.gap*(startWidth+(endWidth-startWidth)*blend),.15,3.6);
      ring.speed=s.rotationSpeed*60/s.targetDuration;
    }
    const heading=rings[0].angle+1.7+rng()*.4;
    const speed=clamp(535*(60/s.targetDuration)*s.initialSpeed*(1+.04*attempt),s.minSpeed,s.maxSpeed);
    return {rings,initial:{x:8,y:-6,vx:speed*Math.cos(heading),vy:speed*Math.sin(heading)},maxTime:Math.min(300,Math.max(12,s.targetDuration*2.2))};
  }
  const angle=rng()*tau,dir=angle+(0.40+0.22*rng())*(rng()>0.5?1:-1);
  const outer=rings.at(-1)!.radius;
  const path=outer-58+Array.from(gates).reduce((d,i)=>d+1.89*rings[i].radius,0);
  const speed=clamp(path/Math.max(0.2,s.targetDuration-s.finale)*s.initialSpeed*(1.065+0.025*attempt),s.minSpeed,s.maxSpeed);
  const initial={x:Math.cos(angle)*58,y:Math.sin(angle)*58,vx:Math.cos(dir)*speed,vy:Math.sin(dir)*speed};
  const p={...initial},dt=1/s.hz,maxTime=Math.min(300,Math.max(12,s.targetDuration*2.2));
  let first=0;
  const gateContacts = new Map<number,{angle:number; time:number}>();
  // Fit gap phases before simulation by tracing a trial shot off selected gates.
  // The production pass below sees only immutable arc geometry, never this plan.
  function record(length:number,now:number) {
    while(first<rings.length){
      const ring=rings[first];
      const cross=outward(p,ring.radius+s.ballRadius+ring.thickness/2);
      if(cross<0 || cross>length)break;
      const a=Math.atan2(p.y+p.vy*cross,p.x+p.vx*cross);
      const centerAtStart=a-ring.speed*(now+cross);
      let offset=0.17*ring.gap*Math.sin(first*0.012+angle);
      const gateContact=gateContacts.get(first);
      if(gateContact){
        // Favor a closed wall on approach and enough cap clearance on the return.
        const difference=wrap(gateContact.angle-(centerAtStart+ring.speed*gateContact.time));
        const room=Math.max(0,ring.gap*0.48-2*Math.asin(Math.min(1,(s.ballRadius+s.thickness/2)/ring.radius)));
        offset=-Math.sign(difference)*room*0.65;
      }
      ring.angle=centerAtStart+offset;
      first++;
    }
    p.x+=p.vx*length;p.y+=p.vy*length;
  }
  for(let tick=0;tick*dt<maxTime && first<rings.length;tick++) {
    forces(p,s,dt);
    const t=tick*dt;
    let left=dt,elapsed=0;
    for(const gate of gates){
      const r=rings[gate],hit=outward(p,r.radius-s.ballRadius-r.thickness/2);
      if(hit>=0 && hit<=left) {
        record(hit,t+elapsed);
        gateContacts.set(gate,{angle:Math.atan2(p.y,p.x),time:t+elapsed+hit});
        const d=Math.hypot(p.x,p.y);
        impact(p,{time:hit,nx:-p.x/d,ny:-p.y/d,wallVx:0,wallVy:0},s);
        gates.delete(gate);
        left-=hit;elapsed+=hit;
      }
      break;
    }
    record(left,t+elapsed);
  }
  return {rings,initial,maxTime};
}
export function occlusionAt(radius:number,remaining:number,rings:Ring[],time:number,angle:number):number {
  if(remaining<=0)return 0;
  const index=rings.length-remaining;
  const ring=rings[index],outer=rings[rings.length-1].radius;
  const distance=clamp((outer-radius)/Math.max(1,outer-58),0,1);
  const wall=remaining/rings.length;
  const alignment=Math.min(1,Math.abs(wrap(angle-ringAngle(ring,time)))/(ring.gap/2));
  const density=Math.min(1,ring.thickness/Math.max(0.01,outer/rings.length)*3);
  return clamp((0.60*distance+0.4*wall)*(0.91+0.05*alignment+0.04*density),0,1);
}
function run(s:PhysicsSettings,attempt:number):Timeline {
  const {rings,initial,maxTime}=design(s,attempt),p={...initial},dt=1/s.hz;
  const outer=rings.at(-1)!.radius, data=new Float32Array((Math.ceil((maxTime+s.finale)*s.hz)+3)*4);
  const events:PhysicsEvent[]=[];
  let first=0,escapeTime:number|null=null,steps=0,lastTime=0;
  function storeSample(t:number){
    const i=steps++*4;
    data[i]=p.x;data[i+1]=p.y;data[i+2]=s.count-first;
    data[i+3]=occlusionAt(Math.hypot(p.x,p.y),s.count-first,rings,t,Math.atan2(p.y,p.x));
  }
  function travel(length:number,start:number) {
    while(first<rings.length){
      const r=rings[first],hit=outward(p,r.radius+s.ballRadius+r.thickness/2);
      if(hit<0 || hit>length)break;
      const x=p.x+p.vx*hit,y=p.y+p.vy*hit,when=start+hit;
      r.breakTime=when;
      events.push({time:when,type:'break',ring:first++,x,y});
      if(first===rings.length){escapeTime=when;events.push({time:when,type:'escape',ring:-1,x,y});}
    }
    const actualLength = escapeTime===null?length:Math.min(length,Math.max(0,escapeTime+s.finale-start));
    p.x+=p.vx*actualLength;p.y+=p.vy*actualLength;
  }
  storeSample(0);
  for(let tick=0;tick*dt<maxTime+s.finale;tick++) {
    const now=tick*dt;
    if(escapeTime===null && now>=maxTime)break;
    const end=escapeTime===null?now+dt:Math.min(now+dt,escapeTime+s.finale);
    if(end<=now)break;
    let left=end-now,elapsed=0;
    forces(p,s,left);
    if((s.rotationMode==='spiral' || s.rotationMode==='irregular') && first<rings.length){
      const wall=rings[first], radius=Math.hypot(p.x,p.y);
      const clearance=wall.radius-radius;
      const angle=Math.atan2(p.y,p.x);
      const room=wall.gap/2-Math.abs(wrap(angle-ringAngle(wall,now)));
      const outwardMotion=p.x*p.vx+p.y*p.vy>0;
      const immersion=outwardMotion?clamp(1-clearance/(s.ballRadius*3),0,1)*clamp(room*wall.radius/s.ballRadius,0,1):0;
      const irregular=s.rotationMode==='irregular';
      const cruise=Math.hypot(initial.vx,initial.vy)*(irregular?1+.65*(wall.radius/rings[0].radius-1):1);
      const ringsPerSecond=irregular?1.82*s.count/s.targetDuration:64*60/s.targetDuration;
      const channelSpeed=Math.min(cruise,ringsPerSecond*s.spacing*s.initialSpeed);
      const target=cruise+(channelSpeed-cruise)*immersion;
      const speed=Math.hypot(p.vx,p.vy);
      if(speed>0){
        const response=1-Math.exp(-left*(immersion>.1?80:7)*60/s.targetDuration);
        const ratio=clamp(speed+(target-speed)*response,s.minSpeed,s.maxSpeed)/speed;
        p.vx*=ratio; p.vy*=ratio;
      }
    }
    for(let iteration=0;left>epsilon && iteration<12;iteration++) {
      let collision:Contact|null=null,id=-1;
      const dist=Math.hypot(p.x,p.y),span=Math.hypot(p.vx,p.vy)*left+s.ballRadius+s.thickness/2+epsilon;
      for(let i=Math.max(first,lowerBound(rings,dist-span));i<rings.length && rings[i].radius<=dist+span;i++) {
        const contact=sweepArc(p,rings[i],s.ballRadius,now+elapsed,collision?.time??left);
        if(contact && (!collision || contact.time<collision.time)){collision=contact;id=i;}
      }
      if(!collision){travel(left,now+elapsed);left=0;break;}
      travel(collision.time,now+elapsed);
      elapsed+=collision.time;left-=collision.time;
      impact(p,collision,s);
      events.push({time:now+elapsed,type:'bounce',ring:id,x:p.x,y:p.y});
    }
    lastTime=escapeTime===null?end:Math.min(end,escapeTime+s.finale);
    storeSample(lastTime);
    if(escapeTime!==null && lastTime>=escapeTime+s.finale)break;
  }
  return {settings:s,rings,events,samples:data.slice(0,steps*4),ballRadius:s.ballRadius,
    outerRadius:outer,escapeTime,duration:escapeTime===null?lastTime:escapeTime+s.finale,attempts:attempt+1};
}
export function simulate(input:Partial<PhysicsSettings>={}):Timeline {
  const s=validateSettings(input);
  let result=run(s,0);
  for(let attempt=1;attempt<8 && result.escapeTime===null;attempt++)result=run(s,attempt);
  return result;
}
export function sample(line:Timeline,time:number) {
  const t=clamp(time,0,line.duration),data=line.samples,last=data.length/4-1;
  const n=Math.min(last,Math.floor(t*line.settings.hz)),a=4*n,b=4*Math.min(last,n+1);
  const next=Math.min(line.duration,(n+1)/line.settings.hz);
  const f=next>n/line.settings.hz?clamp((t-n/line.settings.hz)/(next-n/line.settings.hz),0,1):0;
  // Exact event lookup keeps the counter correct between physics ticks.
  let lo=line.settings.count-data[a+2],hi=line.settings.count-data[b+2];
  while(lo<hi){const m=(lo+hi)>>>1;if(line.rings[m].breakTime<=t)lo=m+1;else hi=m;}
  const escaped=line.escapeTime!==null && t>=line.escapeTime;
  return {x:data[a]+(data[b]-data[a])*f,y:data[a+1]+(data[b+1]-data[a+1])*f,
    remaining:line.settings.count-lo,occlusion:escaped?0:data[a+3]+(data[b+3]-data[a+3])*f,time:t,escaped};
}

