import type { Music } from './analysis';

export interface AudioSettings {
  start: number; end: number; volume: number; cutoff: number; occlusion: number;
  reverb: number; collision: number; breaking: number;
  ending: 'loop' | 'crossfade' | 'shorten' | 'silence'; fadeOut: number;
}
export const defaultAudio: AudioSettings = {
  start:0, end:0, volume:0.9, cutoff:280, occlusion:1, reverb:0.09, collision:0, breaking:0, ending:'loop', fadeOut:0.16,
};
export interface Score {
  duration: number; occlusion: (time:number)=>number; collisions?: ArrayLike<number>; breaks?: ArrayLike<number>;
}
const clamp = (x:number,lo:number,hi:number) => Math.max(lo,Math.min(hi,x));
function selection(music:Music, s:AudioSettings) {
  const start=clamp(s.start,0,music.buffer.duration);
  const end=clamp(s.end || music.buffer.duration,0,music.buffer.duration);
  if (!Number.isFinite(end-start) || end-start < 0.05) throw new Error("Müzik bitişini başlangıçtan en az 0,05 saniye sonra seçin.");
  return {start,end,length:end-start,overlap:Math.min(0.12,(end-start)/4)};
}
export function energyAt(music:Music,s:AudioSettings,t:number) {
  const {start,length,overlap}=selection(music,s);
  if ((s.ending==='silence'||s.ending==='shorten') && t>=length) return 0;
  const local=start+(s.ending==='crossfade'?t%(length-overlap):t%length);
  return music.analysis.energy[Math.floor(local/music.analysis.step)] ?? 0;
}
export function filterValues(o:number,s:AudioSettings) {
  const wall=clamp(o*s.occlusion,0,1);
  return {cutoff:20000*Math.pow(clamp(s.cutoff,80,8000)/20000,wall),
    level:1-0.24*wall,wet:clamp(s.reverb,0,0.5)*wall,cross:0.2*wall,
    dry:Math.max(0,1-wall*25)};
}
function feedMusic(ctx:BaseAudioContext,music:Music,s:AudioSettings,score:Score,offset:number,when:number,target:AudioNode) {
  const {start,end,length,overlap}=selection(music,s);
  if (s.ending!=='crossfade') {
    const loop=s.ending==='loop';
    const duration=Math.min(score.duration-offset,loop?Infinity:length-offset);
    if (duration<=0) return;
    const src=ctx.createBufferSource();
    src.buffer=music.buffer; src.loop=loop; src.loopStart=start; src.loopEnd=end;
    src.connect(target); src.start(when,start+(offset%length)); src.stop(when+duration);
    return;
  }
  const stride=length-overlap;
  for (let cycle=Math.max(0,Math.floor((offset-length)/stride)+1);cycle*stride<score.duration;cycle++) {
    const a=cycle*stride, first=Math.max(a,offset), last=Math.min(a+length,score.duration);
    if (first>=last) continue;
    const src=ctx.createBufferSource(), env=ctx.createGain();
    src.buffer=music.buffer; src.connect(env).connect(target);
    const at=(t:number)=>when+t-offset;
    const weight=(t:number)=>Math.max(0,Math.min(1,cycle?(t-a)/overlap:1,(a+length-t)/overlap));
    env.gain.setValueAtTime(weight(first),at(first));
    for (const t of [a+overlap,a+stride,last]) if (t>first && t<=last) env.gain.linearRampToValueAtTime(weight(t),at(t));
    src.start(at(first),start+first-a,last-first);
  }
}

function effects(ctx:BaseAudioContext,target:AudioNode,events:ArrayLike<number>|undefined,volume:number,baseHz:number,when:number,offset:number,duration:number) {
  if (!events || !volume) return;
  let previous=-1;
  for (let i=0;i<events.length;i++) {
    const t=events[i];
    if (t-previous<0.045) continue;
    previous=t;
    if (t<offset || t>=duration) continue;
    const at=when+t-offset, osc=ctx.createOscillator(), env=ctx.createGain();
    osc.frequency.setValueAtTime(baseHz,at);
    osc.frequency.exponentialRampToValueAtTime(baseHz*0.55,at+0.04);
    env.gain.setValueAtTime(0,at); env.gain.linearRampToValueAtTime(0.08*clamp(volume,0,1),at+0.002);
    env.gain.exponentialRampToValueAtTime(0.00001,at+0.045);
    osc.connect(env).connect(target); osc.start(at);osc.stop(at+0.05);
  }
}
function buildGraph(ctx:BaseAudioContext,music:Music,s:AudioSettings,score:Score,offset:number,when:number) {
  const input=ctx.createGain(), filtered=ctx.createBiquadFilter(), filteredLevel=ctx.createGain(), dry=ctx.createGain();
  const combined=ctx.createGain(), wet=ctx.createGain(), room=ctx.createConvolver();
  const envelope=ctx.createGain(), master=ctx.createGain(), limiter=ctx.createDynamicsCompressor(), output=ctx.createGain();
  filtered.type='lowpass'; filtered.Q.value=0.55;
  input.connect(filtered).connect(filteredLevel).connect(combined);
  input.connect(dry).connect(combined);
  if(s.reverb>0) {
    const length=Math.ceil(ctx.sampleRate*0.13), impulse=ctx.createBuffer(2,length,ctx.sampleRate);
    let state=9741;
    for (let c=0;c<2;c++) {
      const channel=impulse.getChannelData(c);
      for(let i=0;i<length;i++) {
        state=(Math.imul(state,1664525)+1013904223)>>>0;
        channel[i]=(state/2147483648-1)*Math.pow(1-i/length,3);
      }
    }
    room.buffer=impulse; filtered.connect(room).connect(wet).connect(combined);
  }
  // Interaural crossfeed narrows the stereo field as barriers enclose the ball.
  combined.channelCount=2; combined.channelCountMode='explicit';
  const split=ctx.createChannelSplitter(2), merge=ctx.createChannelMerger(2);
  const same=ctx.createGain(), cross=ctx.createGain(), sameR=ctx.createGain(), crossR=ctx.createGain();
  combined.connect(split); split.connect(same,0); split.connect(cross,0); split.connect(sameR,1); split.connect(crossR,1);
  same.connect(merge,0,0); cross.connect(merge,0,1); sameR.connect(merge,0,1); crossR.connect(merge,0,0);
  merge.connect(envelope).connect(master);
  effects(ctx,master,score.collisions,s.collision,180,when,offset,score.duration);
  effects(ctx,master,score.breaks,s.breaking,1050,when,offset,score.duration);
  master.connect(limiter).connect(output).connect(ctx.destination);
  limiter.threshold.value=-2; limiter.knee.value=0; limiter.ratio.value=20; limiter.attack.value=0.002; limiter.release.value=0.07;
  master.gain.value=clamp(s.volume,0,1);
  const duration=score.duration-offset;
  const automate=(p:AudioParam,value:number,t:number)=> {
    if (t===0) p.setValueAtTime(value,when);
    else p.linearRampToValueAtTime(value,when+t);
  };
  // Shared absolute 30 Hz control grid keeps preview and export automation aligned.
  const apply=(t:number)=> {
    const v=filterValues(score.occlusion(offset+t),s);
    automate(filtered.frequency,v.cutoff,t); automate(dry.gain,v.dry,t);
    automate(filteredLevel.gain,1-v.dry,t); automate(wet.gain,v.wet,t);
    automate(same.gain,1-v.cross,t); automate(sameR.gain,1-v.cross,t);
    automate(cross.gain,v.cross,t); automate(crossR.gain,v.cross,t);
    const fade=s.fadeOut>0?clamp((duration-t)/s.fadeOut,0,1):1;
    automate(envelope.gain,v.level*fade,t);
  };
  apply(0);
  for(let frame=Math.floor(offset*30)+1;frame/30<score.duration;frame++) apply(frame/30-offset);
  apply(duration);
  feedMusic(ctx,music,s,score,offset,when,input);
  return output;
}
export async function playMusic(music:Music,s:AudioSettings,score:Score,offset=0) {
  const ctx=new AudioContext({sampleRate:48000});
  try {
    await ctx.resume();
    const start=ctx.currentTime+0.03;
    const output=buildGraph(ctx,music,s,score,offset,start);
    let stopped=false;
    return {time:()=>Math.min(score.duration,offset+Math.max(0,ctx.currentTime-start)),
      mute:(value:boolean)=>output.gain.setTargetAtTime(value?0:1,ctx.currentTime,0.006),
      stop:()=>{if(!stopped){stopped=true;void ctx.close().catch(()=>undefined);}}};
  } catch(error) { await ctx.close(); throw error; }
}
export async function renderAudio(music:Music,s:AudioSettings,score:Score,signal?:AbortSignal) {
  signal?.throwIfAborted();
  const ctx=new OfflineAudioContext(2,Math.ceil(score.duration*48000),48000);
  buildGraph(ctx,music,s,score,0,0);
  const buffer=await ctx.startRendering();
  signal?.throwIfAborted();
  // The hard ceiling catches inter-channel summing and short transient overshoots.
  for (let channel=0;channel<buffer.numberOfChannels;channel++) {
    const data=buffer.getChannelData(channel);
    for (let i=0;i<data.length;i++) data[i]=clamp(data[i],-1,1);
  }
  return buffer;
}

