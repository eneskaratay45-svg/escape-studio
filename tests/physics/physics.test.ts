import {describe,it,expect} from 'vitest';
import {defaults,limits,simulate,sample,occlusionAt,sweepArc,validateSettings,type Ring} from '../../src/engine/physics/index';

const ring:Ring={id:0,radius:75,thickness:1,angle:0,speed:0,gap:1,color:200,opacity:1,breakTime:Infinity};

describe('Yay teması ve fiziksel kurtuluş',()=>{
  it('yüksek hızlı top kapalı yayın iç kenarında durur ve içe doğru normal alır',()=>{
    const hit=sweepArc({x:0,y:0,vx:-20000,vy:0},ring,2,0,0.01);
    expect(hit?.time).toBeCloseTo(72.5/20000,8);
    expect(hit?.nx).toBeCloseTo(1,7);
  });
  it('topun tamamı geçebildiğinde açıklıkta engel bulmaz',()=>{
    expect(sweepArc({x:0,y:0,vx:20000,vy:0},ring,2,0,0.01)).toBeNull();
  });
  it('yalnız merkez sığdığında yayın yuvarlatılmış ucuna çarpar',()=>{
    const angle=0.49;
    expect(sweepArc({x:0,y:0,vx:20000*Math.cos(angle),vy:20000*Math.sin(angle)},ring,2,0,0.01)).not.toBeNull();
  });
  it('dönen açıklığın ucu duran topa çarpar',()=>{
    expect(sweepArc({x:75,y:0,vx:0,vy:0},{...ring,speed:10},2,0,0.07)).not.toBeNull();
  });
  it('aynı seed ve ayarlarda bit dizileri ve olay zamanları birebir eşleşir',()=>{
    const a=simulate({count:100,targetDuration:15}),b=simulate({count:100,targetDuration:15});
    expect(a.events).toEqual(b.events);
    expect(Buffer.compare(Buffer.from(a.samples.buffer),Buffer.from(b.samples.buffer))).toBe(0);
  });
  it.each([100,500,1000,2000,3000])('%i halkayı yalnız dış sınır aşıldığında bir kez kaldırır',count=>{
    const line=simulate({count});
    const broken=line.events.filter(e=>e.type==='break'),escaped=line.events.filter(e=>e.type==='escape');
    expect(line.events.filter(e=>e.type==='bounce').length).toBeGreaterThan(0);
    expect(escaped.length).toBe(1);
    expect(broken.length).toBe(count);
    expect(new Set(broken.map(e=>e.ring)).size).toBe(count);
    expect(broken.every(e=>Math.abs(Math.hypot(e.x,e.y)-line.rings[e.ring].radius-defaults.thickness/2-defaults.ballRadius)<0.000001)).toBe(true);
    expect(broken.every(e=>sample(line,e.time).remaining===count-e.ring-1)).toBe(true);
    expect(line.duration).toBeCloseTo(escaped[0].time+defaults.finale,7);
    expect(sample(line,line.duration+100).remaining).toBe(0);
    expect(sample(line,0).remaining).toBe(count);
  });
  it('engellenme konuma duyarlıdır ve kurtuluş anında sıfırlanır',()=>{
    const line=simulate({count:100});
    expect(sample(line,0).occlusion).toBeGreaterThan(0.85);
    expect(sample(line,line.escapeTime!).occlusion).toBe(0);
    expect(occlusionAt(40,90,line.rings,3,0)).toBeGreaterThan(occlusionAt(83,90,line.rings,3,0));
  });
  it('süre dolduğunda kalan engelleri korur',()=>{
    const line=simulate({maxSpeed:20,targetDuration:1,count:3000});
    expect(line.escapeTime).toBeNull();
    expect(line.events.some(e=>e.type==='escape')).toBe(false);
    expect(sample(line,line.duration).remaining).toBeGreaterThan(0);
  });
  it('geçersiz fizik ayarlarını bildirir',()=>{
    expect(()=>validateSettings({gap:limits.gap[0]-0.01})).toThrow();
    expect(()=>validateSettings({thickness:defaults.spacing})).toThrow();
  });
});


describe('spiral temposu',()=>{
  it('ilk geçişten önce seker ve varsayılan çekimi hedef süreye yakın bitirir',()=>{
    const line=simulate({rotationMode:'spiral'});
    const first=line.events.find(e=>e.type==='break')!;
    expect(first.time).toBeGreaterThan(1);
    expect(first.time).toBeLessThan(4);
    expect(line.events.filter(e=>e.type==='bounce').length).toBeGreaterThan(50);
    expect(line.escapeTime).toBeGreaterThan(55);
    expect(line.duration).toBeLessThan(66);
    expect(Math.abs(line.rings[1].angle-line.rings[0].angle)).toBeLessThan(.3);
  });
});

it('uzun geçitte topun hızını düşürür ve düzensiz, geniş açıklıklar üretir',()=>{
  const line=simulate({rotationMode:'spiral'});
  const breaks=line.events.filter(event=>event.type==='break');
  const transit=breaks[64].time-breaks[32].time;
  expect(32/transit).toBeGreaterThan(45);
  expect(32/transit).toBeLessThan(85);
  const widths=line.rings.map(ring=>ring.gap);
  expect(Math.max(...widths)-Math.min(...widths)).toBeGreaterThan(.2);
});

it('varsayılan çekimde sektikten sonra farklı yönlerde düzensiz açıklıklardan geçer',()=>{
  const line=simulate();
  const first=line.events.find(event=>event.type==='break')!;
  expect(line.settings.rotationMode).toBe('irregular');
  expect(first.time).toBeGreaterThan(1.5);
  expect(first.time).toBeLessThan(3.5);
  expect(line.events.filter(event=>event.type==='bounce'&&event.time<first.time).length).toBeGreaterThan(3);
  expect(line.duration).toBeGreaterThan(50);
  expect(line.duration).toBeLessThan(70);
  const shifts=line.rings.slice(1).map((ring,i)=>ring.angle-line.rings[i].angle);
  expect(shifts.some(shift=>shift>1)).toBe(true);
  expect(shifts.some(shift=>shift< -1)).toBe(true);
  expect(Math.max(...line.rings.map(ring=>ring.gap))-Math.min(...line.rings.map(ring=>ring.gap))).toBeGreaterThan(1);
});
