import {useEffect,useRef} from 'react';
import {AudioLines,Layers3,SlidersHorizontal,Timer} from 'lucide-react';
import {sample,type Timeline as Track} from '../../engine/physics';
import {type Music,type AudioSettings} from '../../engine/media';
export function clock(t:number){return String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');}
export function TimelinePanel({track,music,audio,time,seek}:{track:Track|null;music:Music|null;audio:AudioSettings;time:number;seek:(t:number)=>void}){
 const ref=useRef<HTMLCanvasElement>(null), duration=track?.duration||60;
 useEffect(()=>{const canvas=ref.current;if(!canvas)return;
 function paint(){if(!canvas)return;const size=canvas.getBoundingClientRect(), ratio=Math.min(window.devicePixelRatio,2);canvas.width=Math.max(1,Math.round(size.width*ratio));canvas.height=Math.round(88*ratio);
 const ctx=canvas.getContext('2d');if(!ctx)return;ctx.scale(ratio,ratio);const width=size.width;
 for(let i=0;i<7;i++){const x=width*i/6;ctx.fillStyle='#84899c';ctx.font='10px monospace';ctx.textAlign=i===6?'right':'left';ctx.fillText(clock(duration*i/6),x,10);ctx.fillStyle='#292b38';ctx.fillRect(x,15,1,73);}
 if(music){const a=music.analysis,selectedEnd=audio.end||music.buffer.duration,interval=Math.max(.001,selectedEnd-audio.start);
 for(let x=0;x<width;x+=2){const t=x/width*duration,repeat=audio.ending==='loop'||audio.ending==='crossfade';if(!repeat&&t>interval)continue;const clip=audio.start+(repeat?t%interval:t),amp=a.waveform[Math.min(a.waveform.length-1,Math.floor(clip/music.buffer.duration*a.waveform.length))]||0;ctx.fillStyle='#9281ef';ctx.fillRect(x,32-amp*10,1.4,1+amp*20);}
 ctx.fillStyle='#c6b9fb';for(const beat of a.beats){const xx=(beat-audio.start)/duration*width;if(xx>=0&&xx<=width)ctx.fillRect(xx,20,1,3);}
 }else{ctx.fillStyle='#585569';ctx.setLineDash([2,4]);ctx.strokeStyle='#454350';ctx.beginPath();ctx.moveTo(0,32);ctx.lineTo(width,32);ctx.stroke();ctx.setLineDash([]);}
 if(track){ctx.fillStyle='#599cc3';for(const event of track.events)if(event.type==='break')ctx.fillRect(event.time/duration*width,51,1.2,8);
 ctx.strokeStyle='#69bda5';ctx.lineWidth=1.5;ctx.beginPath();for(let x=0;x<=width;x+=2){const y=85-sample(track,x/width*duration).occlusion*12;if(x)ctx.lineTo(x,y);else ctx.moveTo(x,y)}ctx.stroke();
 if(track.escapeTime!==null){const x=track.escapeTime/duration*width;ctx.fillStyle='#c1b2ff';ctx.fillRect(x,44,1.2,20);}
 }}
 paint();const ro=new ResizeObserver(paint);ro.observe(canvas);return()=>ro.disconnect();
 },[audio,duration,music,track]);
 return <section className="timeline panel"><div className="panel-title"><SlidersHorizontal size={17}/><h2>Zaman çizelgesi</h2><span className="timeline-duration"><Timer size={13}/>{clock(duration)}</span></div><div className="timeline-body"><div className="lane-labels"><span><AudioLines/>Müzik</span><span><Layers3/>Halkalar</span><span><SlidersHorizontal/>Ses filtresi</span></div><div className="tracks" onPointerDown={e=>{const rect=e.currentTarget.getBoundingClientRect();seek(Math.max(0,Math.min(duration,(e.clientX-rect.left)/rect.width*duration)));}}><canvas ref={ref}/><i className="playhead" style={{left:Math.min(99.7,time/duration*100)+'%'}}/><input type="range" aria-label="Zaman çizelgesinde konum" min={0} max={duration} step={.01} value={Math.min(time,duration)} onChange={e=>seek(Number(e.target.value))}/></div></div></section>;
}

