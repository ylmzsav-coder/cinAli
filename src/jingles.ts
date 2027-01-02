import { loadRecording } from "./music";
/**
 * El/oyun sonu müzikleri: kazanan için alkış eşliğinde neşeli bir fanfar, kaybeden için hüzünlü, inen bir melodi. Tamamen kodla
 * üretilir (ses dosyası ve telif sorunu yok).
 */
let ctx: AudioContext | null = null;
let current: GainNode | null = null;

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

/** Çalan müziği yumuşakça keser. */
export function stopJingle() {
  if (!ctx || !current) return;
  const g = current;
  current = null;
  const t = ctx.currentTime;
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(g.gain.value, t);
  g.gain.linearRampToValueAtTime(0, t + 0.3);
  setTimeout(() => g.disconnect(), 500);
}

type Kind = "win" | "lose";
/** Müzikler önceden (çevrimdışı) bir kez işlenir; çalarken takılma/cızırtı olmaz. */
const buffers: Partial<Record<Kind, AudioBuffer>> = {};
const pending: Partial<Record<Kind, Promise<AudioBuffer | null>>> = {};
const LENGTH: Record<Kind, number> = { win: 7, lose: 5 };
/** Çalma seviyesi: kaybetme kaydı kazanma kaydından 8 dB yüksekti; ikisi de oyun sesleriyle aynı düzeye (yaklaşık −18 LUFS) getirilir. */
const PLAY_GAIN: Record<Kind, number> = { win: 0.85, lose: 0.33 };
const VOL: Record<Kind, number> = { win: 0.6, lose: 2.2 };

function render(kind: Kind): Promise<AudioBuffer | null> {
  if (buffers[kind]) return Promise.resolve(buffers[kind]!);
  if (pending[kind]) return pending[kind]!;
  pending[kind] = (async () => {
    // Önce hazır kayıt dosyası (hızlı); yoksa kod içinde sentezlenir
    const rec = await loadRecording(kind);
    if (rec) {
      buffers[kind] = rec;
      delete pending[kind];
      return rec;
    }
    try {
      const OAC = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
      if (!OAC) return null;
      const sr = 32000;
      const a = new OAC(2, Math.ceil(sr * LENGTH[kind]), sr);
      // Sınırlayıcı: üst üste binen sesler patlamasın
      const comp = a.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 6;
      comp.ratio.value = 12;
      comp.attack.value = 0.003;
      comp.release.value = 0.2;
      comp.connect(a.destination);
      const out = a.createGain();
      out.gain.value = VOL[kind];
      out.connect(comp);
      (kind === "win" ? composeWin : composeLose)(a, out, 0.05);
      const buf = await a.startRendering();
      buffers[kind] = buf;
      return buf;
    } catch {
      return null;
    } finally {
      delete pending[kind];
    }
  })();
  return pending[kind]!;
}

/** El sonu müziklerini önceden hazırlar. */
export function prepareJingles() {
  (window as unknown as { __jinglesReady?: Promise<unknown> }).__jinglesReady = render("win").then(() => render("lose")).then(() => [buffers.win, buffers.lose]);
}

function play(kind: Kind) {
  const a = audio();
  if (!a) return;
  stopJingle();
  const g = a.createGain();
  g.gain.value = PLAY_GAIN[kind];
  g.connect(a.destination);
  current = g;
  void render(kind).then((buf) => {
    if (!buf || current !== g) return;
    const src = a.createBufferSource();
    src.buffer = buf;
    src.connect(g);
    src.onended = () => g.disconnect();
    src.start();
  });
}

let noiseBuf: AudioBuffer | null = null;
function noise(a: BaseAudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === a.sampleRate) return noiseBuf;
  const len = a.sampleRate * 2;
  noiseBuf = a.createBuffer(1, len, a.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

/** Bakır nefesli benzeri nota (fanfar / trombon). */
function brass(a: BaseAudioContext, out: AudioNode, freq: number, t: number, dur: number, vol: number, opts: { bend?: number; vibrato?: number; bright?: number } = {}) {
  const o = a.createOscillator();
  const o2 = a.createOscillator();
  o.type = "sawtooth";
  o2.type = "square";
  o.frequency.setValueAtTime(freq, t);
  o2.frequency.setValueAtTime(freq * 1.004, t);
  if (opts.bend) {
    o.frequency.exponentialRampToValueAtTime(freq * opts.bend, t + dur);
    o2.frequency.exponentialRampToValueAtTime(freq * opts.bend * 1.004, t + dur);
  }
  if (opts.vibrato) {
    const lfo = a.createOscillator();
    const lg = a.createGain();
    lfo.frequency.value = 5.2;
    lg.gain.value = freq * opts.vibrato;
    lfo.connect(lg);
    lg.connect(o.frequency);
    lg.connect(o2.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.1);
  }
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  const bright = opts.bright ?? 2600;
  f.frequency.setValueAtTime(400, t);
  f.frequency.linearRampToValueAtTime(bright, t + 0.06);
  f.frequency.linearRampToValueAtTime(bright * 0.6, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.04);
  g.gain.setValueAtTime(vol * 0.85, t + Math.max(0.05, dur - 0.08));
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  const mix = a.createGain();
  mix.gain.value = 0.5;
  o2.connect(mix).connect(f);
  o.connect(f);
  f.connect(g).connect(out);
  o.start(t);
  o2.start(t);
  o.stop(t + dur + 0.05);
  o2.stop(t + dur + 0.05);
}

/** Tek bir el çırpması. */
function clap(a: BaseAudioContext, out: AudioNode, t: number, vol: number) {
  const src = a.createBufferSource();
  src.buffer = noise(a);
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 900 + Math.random() * 1400;
  bp.Q.value = 0.8 + Math.random();
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07 + Math.random() * 0.05);
  src.connect(bp).connect(g).connect(out);
  src.start(t, Math.random() * 1.5, 0.15);
}

/** Kalabalık alkışı: kabaran, sonra azalan yüzlerce el çırpması. */
function applause(a: BaseAudioContext, out: AudioNode, t: number, dur: number) {
  const n = Math.floor(dur * 55);
  for (let i = 0; i < n; i++) {
    const x = Math.random();
    const at = t + x * dur;
    const env = Math.min(1, x * 5) * Math.min(1, (1 - x) * 2.5);
    clap(a, out, at, 0.16 * env * (0.5 + Math.random() * 0.5));
  }
  // alttaki uğultu
  const src = a.createBufferSource();
  src.buffer = noise(a);
  src.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1500;
  bp.Q.value = 0.5;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.05, t + dur * 0.2);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  src.connect(bp).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.1);
}

/** Basit davul vuruşu (fanfara tempo verir). */
function boom(a: BaseAudioContext, out: AudioNode, t: number, vol: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(50, t + 0.2);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.35);
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Kazanan: fanfar + alkış (~5 sn). */
export function playWin() {
  play("win");
}

function composeWin(a: BaseAudioContext, out: AudioNode, t0: number) {
  const q = 0.16; // on altılık
  // Do majör fanfar: ta-ta-ta-taaa, ta-ta-taaaa
  const fan: [number, number][] = [
    [60, 1], [64, 1], [67, 1], [72, 3], [67, 1], [72, 4],
    [69, 1], [71, 1], [72, 1], [76, 2], [74, 1], [76, 1], [79, 6],
  ];
  let t = t0;
  for (const [m, len] of fan) {
    brass(a, out, hz(m), t, len * q * 0.95, 0.16);
    brass(a, out, hz(m - 12), t, len * q * 0.95, 0.07, { bright: 1400 });
    t += len * q;
  }
  // akorlarla davul
  for (let i = 0; i < 12; i++) boom(a, out, t0 + i * q * 2, i % 4 === 0 ? 0.45 : 0.25);
  const fanEnd = t;
  // son akor
  [60, 64, 67, 72].forEach((m) => brass(a, out, hz(m), fanEnd - 6 * q, 6 * q + 0.6, 0.06, { vibrato: 0.006 }));
  // alkış fanfarın ortasından başlar
  applause(a, out, t0 + 0.9, 5.2);
}

/** Kaybeden: hüzünlü, inen trombon "vah vah vah vaaah" ve minör kapanış (~4 sn). */
export function playLose() {
  play("lose");
}

function composeLose(a: BaseAudioContext, out: AudioNode, t0: number) {
  // Inen yarım tonlar: Sol, Fa#, Fa, Mi (uzun, titreşimli, sonda düşüş)
  const notes = [55, 54, 53];
  let t = t0;
  for (const m of notes) {
    brass(a, out, hz(m), t, 0.5, 0.17, { bright: 1100, bend: 0.985 });
    t += 0.6;
  }
  brass(a, out, hz(52), t, 1.7, 0.18, { bright: 1000, vibrato: 0.018, bend: 0.94 });
  // altta yumuşak la minör akor (hüzün)
  const pad = t + 0.2;
  [45, 48, 52].forEach((m) => {
    const o = a.createOscillator();
    o.type = "triangle";
    o.frequency.value = hz(m);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, pad);
    g.gain.linearRampToValueAtTime(0.06, pad + 0.4);
    g.gain.linearRampToValueAtTime(0.0001, pad + 2.2);
    o.connect(g).connect(out);
    o.start(pad);
    o.stop(pad + 2.3);
  });
}
