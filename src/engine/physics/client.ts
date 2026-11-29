import type {PhysicsSettings,Timeline} from './index';

export function buildTimeline(settings:Partial<PhysicsSettings>,signal?:AbortSignal):Promise<Timeline> {
  return new Promise((resolve,reject)=>{
    if(signal?.aborted){reject(new DOMException('İşlem iptal edildi.','AbortError'));return;}
    const worker=new Worker(new URL('./simulation.worker.ts',import.meta.url),{type:'module'});
    function stop(){signal?.removeEventListener('abort',abort);worker.terminate();}
    function abort(){stop();reject(new DOMException('İşlem iptal edildi.','AbortError'));}
    worker.onmessage=(event:MessageEvent<{line?:Timeline;error?:string}>)=>{
      stop();
      if(event.data.line)resolve(event.data.line);
      else reject(new Error(event.data.error??'Fizik hesaplaması başarısız.'));
    };
    worker.onerror=()=>{stop();reject(new Error('Fizik iş parçacığı çalıştırılamadı.'));};
    signal?.addEventListener('abort',abort,{once:true});
    worker.postMessage(settings);
  });
}

