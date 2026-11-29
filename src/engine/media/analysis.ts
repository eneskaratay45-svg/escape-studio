export interface AudioAnalysis {
  step: number;
  bpm: number;
  beats: number[];
  transients: number[];
  waveform: number[];
  energy: number[];
  bass: number[];
  mid: number[];
  treble: number[];
  silence: { start: number; end: number }[];
}
export interface Music {
  name: string;
  buffer: AudioBuffer;
  analysis: AudioAnalysis;
}
export const yieldToBrowser = () => new Promise<void>(resolve => setTimeout(resolve, 0));

export async function analyse(buffer: AudioBuffer): Promise<AudioAnalysis> {
  const rate = buffer.sampleRate;
  const block = Math.max(1, Math.round(rate * 0.02));
  const step = block / rate;
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(Math.min(1, buffer.numberOfChannels - 1));
  const lowAlpha = 1 - Math.exp(-2 * Math.PI * 180 / rate);
  const highAlpha = 1 - Math.exp(-2 * Math.PI * 2400 / rate);
  const energy: number[] = [], bass: number[] = [], mid: number[] = [], treble: number[] = [];
  const waveform = Array<number>(256).fill(0);
  const onset: number[] = [], transients: number[] = [], beats: number[] = [];
  const silence: AudioAnalysis['silence'] = [];
  let low = 0, high = 0, silentSince = -1, maxEnergy = 0;
  for (let base = 0; base < left.length; base += block) {
    const end = Math.min(left.length, base + block);
    let sq = 0, b = 0, m = 0, h = 0, peak = 0;
    for (let i = base; i < end; i++) {
      const sample = (left[i] + right[i]) * 0.5;
      const pairPower = (left[i] ** 2 + right[i] ** 2) * 0.5;
      low += lowAlpha * (sample - low);
      high += highAlpha * (sample - high);
      sq += pairPower;
      b += low * low;
      m += (high - low) ** 2;
      h += (sample - high) ** 2;
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
    const length = end - base, time = base / rate, n = energy.length;
    const level = Math.sqrt(sq / length);
    energy.push(level);
    bass.push(Math.sqrt(b / length));
    mid.push(Math.sqrt(m / length));
    treble.push(Math.sqrt(h / length));
    maxEnergy = Math.max(maxEnergy, level);
    const bin = Math.min(255, Math.floor(256 * base / left.length));
    waveform[bin] = Math.max(peak, waveform[bin]);
    onset.push(n ? Math.max(0,bass[n]-bass[n-1]) + Math.max(0,mid[n]-mid[n-1]) + Math.max(0,treble[n]-treble[n-1]) : 0);
    if (level < 0.004 && silentSince < 0) silentSince = time;
    if ((level >= 0.004 || end === left.length) && silentSince >= 0) {
      const until = level >= 0.004 ? time : buffer.duration;
      if (until - silentSince >= 0.3) silence.push({start:silentSince,end:until});
      silentSince = -1;
    }
    if (n % 128 === 127) await yieldToBrowser();
  }

  // Adaptive flux threshold separates attacks from sustained loud passages.
  let moving = 0;
  const flux = onset.map((v, i) => {
    moving += 0.08 * (v - moving);
    const attack = Math.max(0, v - moving * 1.4);
    if (attack > 0.008 && v >= (onset[i-1] ?? 0) && v > (onset[i+1] ?? 0)) {
      const time = i * step;
      if (!transients.length || time - transients[transients.length - 1] > 0.09) transients.push(time);
    }
    return attack;
  });
  let period = 0, strongest = 0;
  for (let lag = Math.round(60 / (190 * step)); lag <= Math.round(60 / (60 * step)); lag++) {
    let correlation = 0;
    for (let i = lag; i < flux.length; i++) correlation += flux[i] * flux[i-lag];
    correlation /= Math.max(1, flux.length - lag);
    if (correlation > strongest) { strongest = correlation; period = lag; }
  }
  if (period && transients.length >= 3) {
    const phases = Array<number>(period).fill(0);
    flux.forEach((v,i) => { phases[i % period] += v; });
    const phase = phases.indexOf(Math.max(...phases));
    for (let i = phase; i < flux.length; i += period) beats.push(i * step);
  }
  for (let i=0; i<energy.length; i++) energy[i] /= Math.max(0.001,maxEnergy);
  return {step,bpm:beats.length ? Math.round(60/(step*period)):0,beats,transients,waveform,energy,bass,mid,treble,silence};
}

export async function loadMusic(file: File): Promise<Music> {
  if (!/\.(mp3|wav|wave|aac|m4a|ogg|oga|flac)$/i.test(file.name)) {
    throw new Error("MP3, WAV, M4A, AAC, OGG veya FLAC biçiminde bir müzik dosyası seçin.");
  }
  if (!file.size || file.size > 128 * 1024 * 1024) throw new Error("Müzik dosyası boş veya 128 MB sınırını aşıyor.");
  const context = new OfflineAudioContext(2, 1, 48000);
  let buffer: AudioBuffer;
  try { buffer = await context.decodeAudioData(await file.arrayBuffer()); }
  catch { throw new Error("Müzik çözümlenemedi. Dosya bozuk olabilir veya tarayıcı bu ses biçimini desteklemiyor olabilir."); }
  if (buffer.duration < 0.05 || buffer.duration > 1800) throw new Error("50 milisaniye ile 30 dakika arasında bir müzik seçin.");
  return {name:file.name,buffer,analysis:await analyse(buffer)};
}

