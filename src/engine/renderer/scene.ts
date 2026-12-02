import {ringAngle,sample,type Timeline} from '../physics';
import {type VisualSettings} from './themes';

type Surface=HTMLCanvasElement|OffscreenCanvas;
type Brush=CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D;
const TAU=Math.PI*2;
const vertex=`#version 300 es
layout(location=0) in vec2 segment;
layout(location=1) in vec4 geometry;
layout(location=2) in vec2 material;
uniform vec4 view;
uniform vec2 size;
out float arc;
out float phase;
out float intensity;
void main(){
 float angle=geometry.z+geometry.w*.5+segment.x*(6.2831853-geometry.w);
 float radius=geometry.x+segment.y*geometry.y;
 vec2 point=view.xy+vec2(cos(angle),sin(angle))*radius*view.z;
 gl_Position=vec4(point.x*2./size.x-1.,1.-point.y*2./size.y,0,1);
 arc=angle;phase=material.x;intensity=material.y;
}`;
const fragment=`#version 300 es
precision mediump float;
in float arc;in float phase;in float intensity;
uniform vec3 base;uniform vec3 light;uniform float energy;uniform float rainbow;
out vec4 outputColor;
void main(){
 float glint=.5+.5*cos(arc*2.+phase*.028+.7);
 float band=.5+.5*sin(phase*.225+.35*sin(phase*.075));
 vec3 col=mix(base,light,.15+.65*pow(glint,3.)+.10*band);
 if(rainbow>.5) col=mix(col,.57+.43*cos(phase*.014+vec3(0.,2.,4.)),.74);
 outputColor=vec4(col*(.76+.22*band+.09*energy),intensity);
}`;
type GPU={surface:Surface;gl:WebGL2RenderingContext;program:WebGLProgram;buffer:WebGLBuffer;data:Float32Array;segments:number; uniforms:Record<string,WebGLUniformLocation|null>};
const renderers=new WeakMap<Surface,GPU|null>();
function createGPU(target:Surface):GPU|null {
 const surface:Surface=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
 const gl=surface.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:false}) as WebGL2RenderingContext|null;
 if(!gl)return null;
 const program=gl.createProgram()!;
 for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
  const shader=gl.createShader(kind)!;gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))return null;
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
 gl.useProgram(program);
 const segments=256,mesh=new Float32Array((segments+1)*4);
 for(let i=0;i<=segments;i++)mesh.set([i/segments,-.5,i/segments,.5],i*4);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const buffer=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,0);gl.vertexAttribDivisor(1,1);
 gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.FLOAT,false,24,16);gl.vertexAttribDivisor(2,1);
 const uniforms=Object.fromEntries(['view','size','base','light','energy','rainbow'].map(key=>[key,gl.getUniformLocation(program,key)]));
 surface.addEventListener('webglcontextlost',event=>{event.preventDefault();renderers.set(target,null)});
 return {gl,program,buffer,data:new Float32Array(3000*6),segments,surface,uniforms};
}
function rgb(hex:string){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)}
function bead(ctx:Brush,x:number,y:number,r:number,color:string){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,Math.max(.2,r),0,TAU);ctx.fill();}
export function drawScene(canvas:Surface,tl:Timeline,t:number,v:VisualSettings,energy=0){
 const ctx=canvas.getContext('2d',{alpha:false}) as Brush|null;if(!ctx)return;
 const w=canvas.width,h=canvas.height,state=sample(tl,t),r=Math.hypot(state.x,state.y);
 const outer=tl.outerRadius,first=tl.rings[0].radius, progress=t/Math.max(.01,tl.duration);
 const irregular=tl.settings.rotationMode==="irregular";
 const dense=irregular||tl.settings.rotationMode==="spiral";
 const frontier=tl.rings[Math.min(tl.rings.length-1,tl.rings.length-state.remaining)].radius;
 let scale=dense?w*.231/frontier:w/(2*Math.max(first*2.15,r*1.18)); let cx=w/2,cy=h/2;
 switch(v.camera){
  case 'Sabit merkez':scale=w/(2.15*outer);break;
  case 'Top takibi':cx-=state.x*scale*.35;cy-=state.y*scale*.35;break;
  case 'Yakınlaşma':scale*=.86+.14*progress;break;
  case 'Uzaklaşma':scale*=1-.13*progress;break;
  case 'Final yakınlaştırması':scale*=1+.13*Math.max(0,progress*5-4);break;
  case 'Sinematik':cx+=Math.sin(t*.18)*w*.017;cy+=Math.sin(t*.12)*w*.02;break;
 }
 const px=cx+state.x*scale,py=cy+state.y*scale;
 ctx.fillStyle=v.background;ctx.fillRect(0,0,w,h);
 const halo=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.64);halo.addColorStop(0,v.background);halo.addColorStop(.59,v.ring+'20');halo.addColorStop(1,v.background);
 ctx.fillStyle=halo;ctx.fillRect(0,0,w,h);
 if(!renderers.has(canvas))renderers.set(canvas,createGPU(canvas));const gpu=renderers.get(canvas);
 if(gpu&&(gpu.surface.width!==w||gpu.surface.height!==h)){gpu.surface.width=w;gpu.surface.height=h;}
 let n=0,lastRadius=-Infinity;
 const minDistance=Math.max(.65,w/(dense?920:360)),maxRadius=Math.hypot(Math.max(cx,w-cx),Math.max(cy,h-cy));
 for(const ring of tl.rings){
  const displayRadius=dense?frontier+(ring.radius-frontier)*3:ring.radius;
  const rr=displayRadius*scale;
  if(rr>maxRadius+2)break;
  if(ring.breakTime<=t||rr-lastRadius<minDistance)continue;
  lastRadius=rr;
  const width=Math.max(ring.thickness,minDistance*(dense?.94:.60)/scale);
  const a=ringAngle(ring,t),opacity=Math.min(1,.55+.25*(.5+.5*Math.sin(ring.id*.12))+.17*v.bloom+.05*energy);
  if(gpu){const k=n++*6;const d=gpu.data;d[k]=displayRadius;d[k+1]=width;d[k+2]=a;d[k+3]=ring.gap;d[k+4]=ring.id;d[k+5]=opacity}
  else{ctx.globalAlpha=opacity;ctx.strokeStyle=ring.id%7<2?v.light:v.ring;ctx.lineWidth=width*scale;ctx.beginPath();ctx.arc(cx,cy,rr,a+ring.gap/2,a+TAU-ring.gap/2);ctx.stroke();}
 }
 ctx.globalAlpha=1;
 if(gpu){const {gl,uniforms:u}=gpu;gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform4f(u.view,cx,cy,scale,0);gl.uniform2f(u.size,w,h);gl.uniform3fv(u.base,rgb(v.ring));gl.uniform3fv(u.light,rgb(v.light));gl.uniform1f(u.rainbow,Number(v.theme===6));gl.uniform1f(u.energy,v.beat?energy:0);gl.bindBuffer(gl.ARRAY_BUFFER,gpu.buffer);gl.bufferData(gl.ARRAY_BUFFER,gpu.data.subarray(0,n*6),gl.DYNAMIC_DRAW);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(gpu.segments+1)*2,n);ctx.drawImage(gpu.surface,0,0);}
 if(irregular&&state.remaining>0&&state.remaining<tl.rings.length&&v.bloom>0){
  const next=tl.rings[tl.rings.length-state.remaining],last=tl.rings[next.id-1];
  const flash=Math.exp(-(t-last.breakTime)*6);
  const angle=ringAngle(next,t);
  ctx.save();ctx.globalAlpha=flash*v.bloom;ctx.shadowBlur=w*.025;ctx.shadowColor=v.light;
  ctx.strokeStyle=v.light;ctx.lineWidth=w*.003;ctx.beginPath();
  ctx.arc(cx,cy,next.radius*scale,angle+next.gap/2,angle+TAU-next.gap/2);ctx.stroke();ctx.restore();
 }
 const radius=dense?Math.max(w*.007,tl.ballRadius*scale):Math.max(w*.011,tl.ballRadius*scale);
 if(v.trail&&t>0){for(let i=12;i>0;i--){const prev=sample(tl,Math.max(0,t-i*.012*v.trail));ctx.globalAlpha=(1-i/13)*.36;bead(ctx,cx+prev.x*scale,cy+prev.y*scale,radius*(1-i/16),v.ball);}ctx.globalAlpha=1;}
 const escaped=tl.escapeTime!==null&&t>=tl.escapeTime;
 if(v.particles>0){
  let lo=0,hi=tl.events.length;while(lo<hi){const mid=(lo+hi)>>>1;if(tl.events[mid].time<=t)lo=mid+1;else hi=mid;}
  for(let k=lo-1;k>=Math.max(0,lo-40);k--){const e=tl.events[k],age=t-e.time,isFinal=e.type==='escape',life=isFinal?Math.max(.3,tl.settings.finale):.22;if(age>life){if(age>2)break;continue;}
   const amount=Math.floor((isFinal?150:4)*v.particles),x=cx+e.x*scale,y=cy+e.y*scale;
   for(let j=0;j<amount;j++){const angle=j*2.39996+k*.37,len=(1+(j%9)*.16)*age*w*(isFinal?.24:.045);ctx.globalAlpha=(1-age/life)*.82;bead(ctx,x+Math.cos(angle)*len,y+Math.sin(angle)*len,w*(isFinal?.002:.0018),j%4?v.light:v.ball);}
   if(isFinal){ctx.strokeStyle=v.light;ctx.globalAlpha=(1-age/life)*.5;ctx.lineWidth=w*.002;ctx.beginPath();ctx.arc(x,y,age*w*.35,0,TAU);ctx.stroke();}
  }ctx.globalAlpha=1;
 }
 ctx.shadowColor=v.ball;ctx.shadowBlur=w*.032*v.glow;bead(ctx,px,py,radius*1.16,v.ball);ctx.shadowBlur=0;bead(ctx,px-radius*.15,py-radius*.19,radius*.55,'#fff5d4');
 if(v.counter!=='Kapalı'){
  const text=escaped&&v.finalText?v.finalText:v.counter==='İlerleme yüzdesi'?Math.round((1-state.remaining/tl.rings.length)*100)+'%':String(state.remaining);
  const size=w*(text.length>5?.085:dense?.105:.133)*(v.counter==='Animasyonlu'&&t>0?1+.012*Math.sin(t*7):1);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+size+'px '+(v.counter==='Dijital'?'monospace':'Arial, sans-serif');
  ctx.fillStyle='#f3f6ff';if(v.counter==='Neon'){ctx.shadowColor=v.light;ctx.shadowBlur=w*.025;}ctx.fillText(text,w/2,h/2,w*.74);ctx.shadowBlur=0;
 }
}
export function releaseScene(canvas:Surface){const gpu=renderers.get(canvas);gpu?.gl.getExtension('WEBGL_lose_context')?.loseContext();renderers.delete(canvas);}

