import {AudioBufferSource, BlobSource, BufferTarget, CanvasSource, Input, MP4, Mp4OutputFormat, Output, Quality, canEncodeAudio, canEncodeVideo} from 'mediabunny';
import type { Music } from './analysis';
import {yieldToBrowser} from './analysis';
import { renderAudio, type AudioSettings, type Score } from './audio';

const audioQuality = new Quality({bitrate:256000});
let audioSupport:Promise<boolean>|undefined;
async function testAudio() {
  const config={sampleRate:48000,numberOfChannels:2,quality:audioQuality};
  if (await canEncodeAudio('aac',config)) return true;
  if (typeof WebAssembly==='undefined' || typeof Worker==='undefined') return false;
  const {registerAacEncoder}=await import('@mediabunny/aac-encoder');
  registerAacEncoder();
  return canEncodeAudio('aac',config);
}
export async function probeCodecs(width:number,height:number,fps:number,bitrate:number) {
  audioSupport ??= testAudio().catch(()=>false);
  const [video,audio]=await Promise.all([
    canEncodeVideo('avc',{width,height,frameRate:fps,quality:new Quality({bitrate})}).catch(()=>false),
    audioSupport
  ]);
  return {video,audio};
}
export interface ExportProgress {
  stage:string; frames:number; total:number; fps:number; elapsed:number; eta:number|null; percent:number;
}
export interface ExportOptions {
  music:Music; audio:AudioSettings; score:Score; width:number; height:number; fps:number; bitrate:number;
  draw:(canvas:HTMLCanvasElement|OffscreenCanvas,t:number)=>void; release?:(canvas:HTMLCanvasElement|OffscreenCanvas)=>void;
  signal?:AbortSignal; progress?:(p:ExportProgress)=>void;
}
export async function inspectMp4(blob:Blob) {
  const input=new Input({formats:[MP4],source:new BlobSource(blob)});
  try {
    const [video,audio]=await Promise.all([input.getPrimaryVideoTrack(),input.getPrimaryAudioTrack()]);
    if (!video || !audio) throw new Error("MP4 içinde görüntü ve ses kanalları birlikte bulunamadı.");
    const [vcodec,acodec,width,height,sampleRate,videoDuration,audioDuration,vs,as,vstart,astart]=await Promise.all([
      video.getCodec(),audio.getCodec(),video.getDisplayWidth(),video.getDisplayHeight(),audio.getSampleRate(),
      video.computeDuration(),audio.computeDuration(),video.computePacketStats(),audio.computePacketStats(),
      video.getFirstTimestamp(),audio.getFirstTimestamp()
    ]);
    return {vcodec,acodec,width,height,sampleRate,videoDuration,audioDuration,frames:vs.packetCount,
      fps:vs.averagePacketRate,videoBitrate:vs.averageBitrate,audioBitrate:as.averageBitrate,vstart,astart};
  } finally {input.dispose();}
}
export async function exportMp4(options:ExportOptions):Promise<Blob> {
  const {music,audio,score,width,height,fps,bitrate,draw,signal,progress}=options;
  if (!Number.isFinite(score.duration)||score.duration<=0 || score.duration>360) throw new Error("Simülasyon süresi dışa aktarmaya uygun değil.");
  const total=Math.ceil(score.duration*fps-1e-8), started=performance.now();
  let frames=0,frameStart=0;
  const report=(stage:string,percent:number)=>{
    const now=performance.now(), elapsed=(now-started)/1000;
    const speed=frameStart && frames ? 1000*frames/Math.max(1,now-frameStart):0;
    progress?.({stage,percent,frames,total,elapsed,fps:speed,eta:speed?(total-frames)/speed:null});
  };
  report("Kodlayıcılar denetleniyor",0);
  const support=await probeCodecs(width,height,fps,bitrate);
  if (!support.video || !support.audio) throw new Error("Bu cihaz seçilen ayarlarda H.264 ve AAC kodlayamıyor. Çözünürlüğü düşürün veya güncel Chrome ya da Edge kullanın.");
  signal?.throwIfAborted();
  report("Ses işleniyor",0);
  const track=await renderAudio(music,audio,score,signal);
  const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(width,height):document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const target=new BufferTarget();
  const output=new Output({target,format:new Mp4OutputFormat({fastStart:'in-memory'})});
  const videoSource=new CanvasSource(canvas,{codec:'avc',quality:new Quality({bitrate}),keyFrameInterval:2});
  const audioSource=new AudioBufferSource({codec:'aac',quality:audioQuality});
  output.addVideoTrack(videoSource,{frameRate:fps});
  output.addAudioTrack(audioSource);
  const abort=()=>{void output.cancel().catch(()=>undefined);};
  signal?.addEventListener('abort',abort,{once:true});
  try {
    signal?.throwIfAborted();
    await output.start();
    await audioSource.add(track);audioSource.close();
    frameStart=performance.now();
    let lastYield=frameStart;
    for(let frame=0;frame<total;frame++) {
      signal?.throwIfAborted();
      const t=frame/fps;
      draw(canvas,frame===total-1?score.duration:t);
      // One complete video tick covers the fractional tail of the audio timeline.
      await videoSource.add(t,1/fps);
      frames=frame+1;
      const now=performance.now();
      if(now-lastYield>60 || frames===total) {
        report("Görüntü kareleri oluşturuluyor",100*frames/total);
        await yieldToBrowser();lastYield=performance.now();
      }
    }
    videoSource.close();signal?.throwIfAborted();
    report("MP4 hazırlanıyor",100);await output.finalize();
    signal?.throwIfAborted();
    if (!target.buffer?.byteLength) throw new Error("MP4 kodlayıcı boş veri üretti.");
    const blob=new Blob([target.buffer],{type:'video/mp4'});
    report("Video doğrulanıyor",100);
    const info=await inspectMp4(blob);
    if(info.frames!==total || info.vcodec!=='avc' || info.acodec!=='aac' || info.sampleRate!==48000 ||
       info.width!==width || info.height!==height || Math.abs(info.vstart)>1/fps || Math.abs(info.astart)>0.05 ||
       Math.abs(info.videoDuration-score.duration)>1/fps || Math.abs(info.audioDuration-score.duration)>0.065 ||
       Math.abs(info.fps-fps)>Math.max(0.25,fps/total+0.05)) {
      throw new Error("MP4 doğrulaması başarısız. Görüntü, ses veya zaman bilgileri seçilen ayarlarla eşleşmedi.");
    }
    signal?.throwIfAborted(); report("Video hazır",100);return blob;
  } catch (error) {
    await output.cancel().catch(()=>undefined);signal?.throwIfAborted();throw error;
  } finally {
    signal?.removeEventListener('abort',abort);
    options.release?.(canvas);
    canvas.width=1;canvas.height=1;
  }
}

