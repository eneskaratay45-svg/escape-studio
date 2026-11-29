import {simulate,type PhysicsSettings} from './index';

self.onmessage=(event:MessageEvent<Partial<PhysicsSettings>>)=>{
  try {
    const line=simulate(event.data);
    self.postMessage({line},{transfer:[line.samples.buffer]});
  } catch(error) {
    self.postMessage({error:error instanceof Error?error.message:'Fizik hesaplaması başarısız.'});
  }
};

