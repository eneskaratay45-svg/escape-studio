import {defaults,limits,type PhysicsSettings} from '../../engine/physics';
import {defaultAudio,type AudioSettings} from '../../engine/media';
import {defaultVisual,type VisualSettings} from '../../engine/renderer/themes';
import {Numeric,Select,Toggle,Group} from './Fields';

export type Setup={physics:PhysicsSettings;visual:VisualSettings;audio:AudioSettings;width:number;fps:number;quality:number;autoDuration:boolean;batch:number};
export const initialSetup:Setup={physics:defaults,visual:defaultVisual,audio:defaultAudio,width:1080,fps:60,quality:16,autoDuration:false,batch:1};
const numericKeys=(['count','spacing','thickness','gap','rotationSpeed','ballRadius','initialSpeed','gravity','friction','restitution','minSpeed','maxSpeed','seed','finale'] as const);
export function parseSetup(value:unknown):Setup{
 if(!value||typeof value!=='object')throw Error('Proje ayarları okunamadı.');
 const s=value as Setup;
 if(!s.physics||!s.visual||!s.audio)throw Error('Geçerli bir Escape Studio proje dosyası seçin.');
 const complete={...initialSetup,...s,physics:{...defaults,...s.physics},visual:{...defaultVisual,...s.visual},audio:{...defaultAudio,...s.audio}};
 for(const key of numericKeys){const n=complete.physics[key];const range=limits[key];if(!Number.isFinite(n)||n<range[0]||n>range[1])throw Error('Geçersiz fizik ayarı ('+key+').');}
 if(![720,1080,1440,2160].includes(complete.width)||![30,60].includes(complete.fps)||![1,3,5,10].includes(complete.batch))throw Error('Geçersiz çıktı ayarları.');
 for(const key of ['background','ring','ball','light'] as const)if(!/^#[0-9a-f]{6}$/i.test(complete.visual[key]))throw Error('Renk değeri geçersiz.');
 if(!Number.isInteger(complete.visual.theme)||complete.visual.theme<0||complete.visual.theme>9)throw Error('Tema bulunamadı.');
 for(const value of [complete.visual.bloom,complete.visual.glow,complete.visual.trail,complete.visual.particles,complete.audio.volume,complete.audio.occlusion,complete.audio.reverb,complete.audio.collision,complete.audio.breaking]){
   if(!Number.isFinite(value)||value<0||value>1)throw Error('Efekt yoğunluğu 0 ile 1 arasında olmalıdır.');
 }
 if(![12,16,20].includes(complete.quality)||!['loop','crossfade','shorten','silence'].includes(complete.audio.ending))throw Error('Render veya müzik ayarı geçersiz.');
 if(!Number.isFinite(complete.audio.start)||!Number.isFinite(complete.audio.end)||complete.audio.start<0||complete.audio.end<0||(complete.audio.end>0&&complete.audio.end-complete.audio.start<.05))throw Error('Müzik aralığı geçersiz.');
 return complete;
}
export function Advanced({s,update,musicDuration}:{s:Setup;update:(s:Setup)=>void;musicDuration:number}){
 const phys=(key:typeof numericKeys[number],label:string,step=1)=><Numeric label={label} value={s.physics[key]} min={limits[key][0]} max={limits[key][1]} step={step} onChange={v=>update({...s,physics:{...s.physics,[key]:v}})}/>;
 const vis=(key:'bloom'|'glow'|'particles'|'trail',label:string)=><Numeric label={label} value={s.visual[key]} min={0} max={1} step={.05} onChange={v=>update({...s,visual:{...s.visual,[key]:v}})}/>;
 const aud=(key:'start'|'end'|'volume'|'cutoff'|'reverb'|'occlusion'|'collision'|'breaking'|'fadeOut',label:string,min:number,max:number,step=.05)=><Numeric label={label} value={Number(s.audio[key])} min={min} max={max} step={step} onChange={v=>update({...s,audio:{...s.audio,[key]:v}})}/>;
 return <div className="advanced"><Group name="Halkalar ve dönüş">{phys('count','Halka sayısı')}{phys('thickness','Kalınlık',.01)}{phys('spacing','Aralık',.01)}{phys('gap','Açıklık (radyan)',.05)}{phys('rotationSpeed','Dönüş hızı',.05)}
 <Select label="Dönüş modu" value={s.physics.rotationMode} options={[[ 'irregular','Düzensiz açıklıklar'],['spiral','Spiral'],['wave','Dalga'],['alternating','Sıralı ters'],['clockwise','Saat yönü'],['counterclockwise','Saat yönünün tersi'],['random','Rastgele'],['beat','Müzik ritmi']]} onChange={v=>update({...s,physics:{...s.physics,rotationMode:v as PhysicsSettings['rotationMode']}})}/></Group>
 <Group name="Top ve fizik">{phys('ballRadius','Top yarıçapı',.1)}{phys('initialSpeed','Başlangıç hızı',.05)}{phys('gravity','Yer çekimi',.01)}{phys('friction','Sürtünme',.001)}{phys('restitution','Esneklik',.01)}{phys('minSpeed','Minimum hız',.1)}{phys('maxSpeed','Maksimum hız',.1)}{phys('seed','Seed')}
 <Select label="Fizik hassasiyeti" value={s.physics.hz} options={[120,240]} onChange={v=>update({...s,physics:{...s.physics,hz:Number(v) as PhysicsSettings['hz']}})}/>{phys('finale','Final süresi (sn)',.05)}</Group>
 <Group name="Renk ve efektler">{(['background','ring','light','ball'] as const).map((key,i)=><label key={key} className="number-field">{['Arka plan','Halkalar','Kenar ışığı','Top rengi'][i]}<input type="color" value={s.visual[key]} onChange={e=>update({...s,visual:{...s.visual,theme:9,[key]:e.target.value}})}/></label>)}{vis('bloom','Bloom')}{vis('glow','Top parlaması')}{vis('particles','Parçacık miktarı')}{vis('trail','Hareket izi')}<Toggle label="Ritim senkronizasyonu" value={s.visual.beat} onChange={beat=>update({...s,visual:{...s.visual,beat}})}/></Group>
 <Group name="Kamera ve sayaç"><Select label="Kamera" value={s.visual.camera} options={['Otomatik kadraj','Sabit merkez','Top takibi','Yakınlaşma','Uzaklaşma','Final yakınlaştırması','Sinematik']} onChange={camera=>update({...s,visual:{...s.visual,camera}})}/><Select label="Sayaç" value={s.visual.counter} options={['Klasik sayı','Animasyonlu','Dijital','Neon','İlerleme yüzdesi','Kalan halka sayısı','Kapalı']} onChange={counter=>update({...s,visual:{...s.visual,counter}})}/><Select label="Final yazısı" value={s.visual.finalText} options={[[ '', 'Kapalı'],'ESCAPED','FREEDOM','KURTULDU']} onChange={finalText=>update({...s,visual:{...s.visual,finalText}})}/></Group>
 <Group name="Ses ve müzik">{aud('start','Başlangıç (sn)',0,musicDuration,.1)}{aud('end','Bitiş (0 = son)',0,musicDuration,.1)}{aud('volume','Müzik seviyesi',0,1)}{aud('occlusion','Boğukluk',0,1)}{aud('cutoff','İç filtre (Hz)',100,2000,10)}{aud('reverb','Yankı',0,1)}{aud('collision','Çarpışma sesi',0,1)}{aud('breaking','Kırılma sesi',0,1)}{aud('fadeOut','Kapanış (sn)',0,2)}
 <Select label="Kısa müzik" value={s.audio.ending} options={[[ 'loop','Döngüye al'],['crossfade','Yumuşak döngü'],['shorten','Hedefi kısalt'],['silence','Sessiz devam et']]} onChange={v=>update({...s,audio:{...s.audio,ending:v as AudioSettings['ending']}})}/></Group>
 <button className="text-btn" onClick={()=>update(initialSetup)}>Varsayılan ayarları yükle</button></div>;
}

