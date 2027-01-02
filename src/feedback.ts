/**
 * Son saniyeler için ses ve titreşim.
 * - Ses: Web Audio ile kısa "tık" (dosya gerekmez). Tarayıcılar sesi ancak bir
 *   dokunuştan sonra açar; bu yüzden ilk dokunuşta ses motoru hazırlanır.
 * - Titreşim: uygulamada (Android/iOS) Capacitor Haptics, web'de
 *   navigator.vibrate (Android tarayıcıları; iPhone Safari desteklemez).
 */
import { Capacitor } from "@capacitor/core";
import { loadRecording } from "./music";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** İlk kullanıcı dokunuşunda ses motorunu açar (tarayıcı kuralı). */
export function unlockAudio() {
  const handler = () => {
    audio();
    window.removeEventListener("pointerdown", handler);
    window.removeEventListener("keydown", handler);
  };
  window.addEventListener("pointerdown", handler);
  window.addEventListener("keydown", handler);
}

/** Kısa tık sesi; son saniyede daha tiz ve uzun. */
export function tick(final = false) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = "square";
  osc.frequency.value = final ? 1320 : 880;
  const dur = final ? 0.22 : 0.08;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.25, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Mesaj geldiğinde yumuşak "pop" sesi. */
export function pop() {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(520, t0);
  osc.frequency.exponentialRampToValueAtTime(880, t0 + 0.09);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + 0.2);
}

/**
 * Paylaşım yapıldı sesi: açılış müziğinin son bitiş vuruşu (kayıt dosyası). Yedek olarak kod içi
 * "diririring" (hızla yükselen beş notalık dolgun arpej, ~0,7 sn).
 */
export function postedSound() {
  const a = audio();
  if (!a) return;
  // Kullanıcının seçtiği ses: iki notalı yumuşak "din-don" (Mi5 → Do5, 0,6 sn; public/audio/posted.m4a).
  // Kayıt yüklenemezse aşağıda aynı ses kodla çalınır.
  if (postedBuf) {
    const src = a.createBufferSource();
    const g = a.createGain();
    g.gain.value = 0.11; // önceki kısık paylaşım sesiyle aynı duyulan seviye
    src.buffer = postedBuf;
    src.connect(g).connect(a.destination);
    src.start();
    return;
  }
  synthPosted(a);
}

let postedBuf: AudioBuffer | null = null;
/** Paylaşım sesini önceden yükler (Akış açılınca); ilk paylaşımda beklemesin. */
export function preparePostedSound() {
  if (postedBuf) return;
  void loadRecording("posted").then((b) => { if (b) postedBuf = b; });
}

function synthPosted(a: AudioContext) {
  const t0 = a.currentTime + 0.01;
  // Mi5 → Do5 (0,14 sn arayla), her nota kısa vuruş ve sönen tını
  for (const [f, at, dur] of [[659.25, 0, 0.45], [523.25, 0.14, 0.46]] as const) {
    const t = t0 + at;
    for (const [mul, vol] of [[1, 0.03], [2, 0.006], [0.5, 0.011]] as const) {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f * mul, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(a.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }
}

/** Kısa titreşim; son saniyede daha güçlü. */
export function buzz(final = false) {
  if (Capacitor.isNativePlatform()) {
    import("@capacitor/haptics")
      .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: final ? ImpactStyle.Heavy : ImpactStyle.Light }))
      .catch(() => {});
    return;
  }
  try {
    navigator.vibrate?.(final ? 200 : 40);
  } catch {
    /* desteklenmiyor */
  }
}

/**
 * Gerçekçi taş sesleri (kod içinde üretilir): kısa gürültü "tık" + taşın kendi
 * tınısı (rezonans) + masaya değdiğinde boğuk vuruş. Her seferinde hafif farklı
 * ton, böylece mekanik değil doğal duyulur.
 *  - pick: taşı tutma (hafif)
 *  - drop: ıstakaya bırakma
 *  - discard: yere atma (daha dolgun, kayma sesiyle)
 *  - open: el açma / kelime koyma (art arda birkaç taş)
 */
export type TileSound = "pick" | "drop" | "discard" | "open";

function clack(a: AudioContext, t: number, strength: number, pitch: number) {
  // 1) tık: filtrelenmiş kısa gürültü
  const len = Math.floor(a.sampleRate * 0.035);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (a.sampleRate * 0.004));
  const noise = a.createBufferSource();
  noise.buffer = buf;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2400 * pitch;
  bp.Q.value = 2.5;
  const ng = a.createGain();
  ng.gain.value = 0.9 * strength;
  noise.connect(bp).connect(ng).connect(a.destination);
  noise.start(t);
  // 2) taşın tınısı (sert plastik/kemik)
  const body = a.createOscillator();
  body.type = "sine";
  body.frequency.setValueAtTime(1350 * pitch, t);
  body.frequency.exponentialRampToValueAtTime(1050 * pitch, t + 0.05);
  const bg = a.createGain();
  bg.gain.setValueAtTime(0.18 * strength, t);
  bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  body.connect(bg).connect(a.destination);
  body.start(t);
  body.stop(t + 0.07);
  // 3) masaya değme: boğuk vuruş
  const thud = a.createOscillator();
  thud.type = "sine";
  thud.frequency.setValueAtTime(190, t);
  thud.frequency.exponentialRampToValueAtTime(90, t + 0.06);
  const tg = a.createGain();
  tg.gain.setValueAtTime(0.35 * strength, t);
  tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  thud.connect(tg).connect(a.destination);
  thud.start(t);
  thud.stop(t + 0.09);
}

function slide(a: AudioContext, t: number) {
  const len = Math.floor(a.sampleRate * 0.12);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / len) * 0.5;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 1200;
  f.Q.value = 0.8;
  const g = a.createGain();
  g.gain.value = 0.25;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

/** Tavla sesleri (ElevenLabs ile üretildi, public/audio/tavla-*.m4a; lisans notu LISANS.txt): zar, pul koyma, kırma, toplama. */
export type TavlaSound = "zar" | "pul" | "kir" | "topla";
const TAVLA_GAIN: Record<TavlaSound, number> = { zar: 0.9, pul: 0.7, kir: 0.9, topla: 0.6 };
const tavlaBufs: Partial<Record<TavlaSound, AudioBuffer>> = {};
/** Tavla açılınca sesleri önceden yükler. */
export function prepareTavlaSounds() {
  for (const k of Object.keys(TAVLA_GAIN) as TavlaSound[]) if (!tavlaBufs[k]) void loadRecording(`tavla-${k}`).then((b) => { if (b) tavlaBufs[k] = b; });
}
/** Kayıt yüklenemezse kod içi taş sesi çalınır. */
export function tavlaSound(kind: TavlaSound) {
  const a = audio(), buf = tavlaBufs[kind];
  if (!a) return;
  if (!buf) { tileSound(kind === "zar" ? "open" : kind === "topla" ? "drop" : "discard"); return; }
  const src = a.createBufferSource(), g = a.createGain();
  g.gain.value = TAVLA_GAIN[kind];
  src.buffer = buf;
  src.playbackRate.value = 0.96 + Math.random() * 0.08;
  src.connect(g).connect(a.destination);
  src.start();
}

/** Kâğıt sesleri (Pişti, Batak): dağıtma, masaya bırakma, eli toplama (public/audio/kagit-*.m4a; lisans notu LISANS.txt). Önce taş sesi çıkıyordu. */
export type CardSound = "deal" | "play" | "take";
const CARD_GAIN: Record<CardSound, number> = { deal: 0.45, play: 0.9, take: 0.8 };
const CARD_FILE: Record<CardSound, string> = { deal: "kagit-dagit", play: "kagit-at", take: "kagit-topla" };
const cardBufs: Partial<Record<CardSound, AudioBuffer>> = {};
export function prepareCardSounds() {
  for (const k of Object.keys(CARD_GAIN) as CardSound[]) if (!cardBufs[k]) void loadRecording(CARD_FILE[k]).then((b) => { if (b) cardBufs[k] = b; });
}
export function cardSound(kind: CardSound) {
  const a = audio(), buf = cardBufs[kind];
  if (!a) return;
  if (!buf) { if (kind !== "deal") slide(a, a.currentTime + 0.005); return; } // kayıt yüklenemezse kısa kayma sesi
  const src = a.createBufferSource(), g = a.createGain();
  g.gain.value = CARD_GAIN[kind];
  src.buffer = buf;
  src.playbackRate.value = 0.94 + Math.random() * 0.12;
  src.connect(g).connect(a.destination);
  src.start();
}

export function tileSound(kind: TileSound) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const v = () => 0.92 + Math.random() * 0.16;
  switch (kind) {
    case "pick":
      clack(a, t, 0.35, 1.15 * v());
      break;
    case "drop":
      clack(a, t, 0.8, v());
      break;
    case "discard":
      slide(a, t);
      clack(a, t + 0.11, 1, 0.9 * v());
      break;
    case "open":
      for (let i = 0; i < 4; i++) clack(a, t + i * 0.07 + Math.random() * 0.02, 0.7 + Math.random() * 0.3, v());
      break;
  }
}

/**
 * Dağıtım sesi: taşlar ıstakaya sırayla inerken her taş için hafif bir "tak" (ıstakaya oturma anında).
 * stepMs: iki taş arası; landMs: taşın inip ıstakaya değdiği an (animasyonun %70'i).
 */
export function dealSound(count: number, stepMs: number, landMs: number) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + 0.01;
  for (let i = 0; i < count; i++) clack(a, t0 + (i * stepMs + landMs) / 1000 + Math.random() * 0.008, 0.45 + Math.random() * 0.12, 1.05 * (0.92 + Math.random() * 0.16));
}

/** Roket kalkış sesi: gürleyen ateş (süzgeçli gürültü) ve alçak uğultu; ~2,2 sn. */
export function rocketSound() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01, dur = 2.3;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = last; }
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.setValueAtTime(300, t);
  f.frequency.exponentialRampToValueAtTime(2600, t + 0.5);
  f.frequency.exponentialRampToValueAtTime(700, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.9, t + 0.25);
  g.gain.setValueAtTime(0.9, t + 0.9);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
  const o = a.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(48, t);
  o.frequency.exponentialRampToValueAtTime(90, t + dur);
  const lp = a.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 180;
  const og = a.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.35, t + 0.2);
  og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp).connect(og).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}
