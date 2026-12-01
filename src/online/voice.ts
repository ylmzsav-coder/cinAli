/**
 * Sesli sohbet (VIP Oda ve Sosyete): masadaki oyuncular arasında doğrudan (eşler arası, WebRTC)
 * şifreli ses. Mikrofonunu açan her oyuncu, mikrofonunu açan diğer bütün oyuncularla konuşur
 * (4 kişilik masada en fazla 6 ayrı bağlantı: herkes herkese).
 *
 * Ses sunucumuzdan geçmez ve kaydedilmez. Bağlantı kurmak için gereken kısa teklif/cevap
 * mesajları masanın altındaki Firestore belgelerinden iletilir:
 *   tables/{id}/voice/{uid}                       { on, at }        (mikrofon açık mı)
 *   tables/{id}/voice/{uid}/to/{peer}             { gen, type, sdp, at } (o eşe teklif/cevap)
 *   tables/{id}/voice/{uid}/to/{peer}/ice/{auto}  { gen, c }        (o eşe ağ adayları)
 *
 * Her çiftte kimliği küçük olan oyuncu teklifi yapar (arayan), diğeri cevaplar. Her yeni
 * bağlantı denemesinin bir "gen" numarası vardır; eski denemelerin mesajları yok sayılır.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { type Firestore, type Unsubscribe, addDoc, collection, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { firestore } from "./cloud";

export type VoiceState = "off" | "waiting" | "connecting" | "on" | "error";
export interface VoiceControl {
  /** off: kapalı · waiting: ben açtım, kimse açmadı · connecting · on: en az bir kişiyle konuşuluyor · error */
  state: VoiceState;
  /** Masadaki başka bir oyuncu sesli sohbeti açtı mı (ben açmasam da) */
  peerOn: boolean;
  /** Hata kodu: "mic" (mikrofon izni yok) ya da "connect" (bağlantı kurulamadı) */
  error: "mic" | "connect" | null;
  toggle: () => void;
}

/** STUN (herkese açık) ve varsa TURN sunucusu (VITE_TURN_URL / VITE_TURN_USER / VITE_TURN_PASS). */
function iceServers(): RTCIceServer[] {
  const env = import.meta.env;
  const list: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  if (env.VITE_TURN_URL) list.push({ urls: String(env.VITE_TURN_URL).split(","), username: env.VITE_TURN_USER, credential: env.VITE_TURN_PASS });
  return list;
}

interface Signal { gen?: number; type?: "offer" | "answer" | null; sdp?: string | null }
interface Conn { pc: RTCPeerConnection; gen: number; audio: HTMLAudioElement; connected: boolean }
/** Bağlantı bu sürede kurulmazsa arayan taraf yeniden dener. */
const RETRY_MS = 10000;

interface Snapshot { on: boolean; state: VoiceState; peerOn: boolean; error: VoiceControl["error"] }

/** Bir masadaki bütün ses bağlantıları (React dışında; değişince onChange çağrılır). */
class VoiceMesh {
  private on = false;
  private stream: MediaStream | null = null;
  private peers = new Set<string>();
  private peerOn = new Map<string, boolean>();
  private signals = new Map<string, Signal>();
  /** Eşten gelen ağ adayları: bağlantı (ve teklif/cevap) hazır olmadan gelenler kaybolmasın diye saklanır */
  private ice = new Map<string, { gen: number; c: string }[]>();
  private conns = new Map<string, Conn>();
  private presenceSubs = new Map<string, Unsubscribe>();
  private signalSubs = new Map<string, Unsubscribe[]>();
  private silenced = new Set<string>();
  private error: VoiceControl["error"] = null;
  private failed = false;

  constructor(private db: Firestore, private tableId: string, private uid: string, private onChange: () => void) {}

  private me = () => doc(this.db, "tables", this.tableId, "voice", this.uid);
  private toPeer = (p: string) => doc(this.db, "tables", this.tableId, "voice", this.uid, "to", p);

  snapshot(): Snapshot {
    const conns = [...this.conns.values()];
    const peerOn = [...this.peers].some((p) => this.peerOn.get(p));
    let state: VoiceState = "off";
    if (this.on) state = conns.some((c) => c.connected) ? "on" : conns.length ? (this.failed ? "error" : "connecting") : "waiting";
    else if (this.error) state = "error";
    return { on: this.on, state, peerOn, error: this.error };
  }

  /** Masadaki diğer gerçek oyuncular (bilgisayar oyuncuları hariç). */
  setPeers(list: string[]) {
    const next = new Set(list.filter((p) => p && p !== this.uid));
    for (const p of [...this.peers]) if (!next.has(p)) this.dropPeer(p);
    for (const p of next) if (!this.peers.has(p)) this.addPeer(p);
    this.onChange();
  }

  setSilenced(s: Set<string>) {
    this.silenced = s;
    for (const [p, c] of this.conns) c.audio.muted = s.has(p);
  }

  private addPeer(p: string) {
    this.peers.add(p);
    this.presenceSubs.set(p, onSnapshot(doc(this.db, "tables", this.tableId, "voice", p), (s) => {
      this.peerOn.set(p, !!s.data()?.on);
      void this.evaluate(p);
      this.onChange();
    }, () => {}));
    if (this.on) this.subscribeSignals(p);
  }

  private dropPeer(p: string) {
    this.peers.delete(p);
    this.presenceSubs.get(p)?.();
    this.presenceSubs.delete(p);
    this.unsubscribeSignals(p);
    this.close(p);
    this.peerOn.delete(p);
  }

  private subscribeSignals(p: string) {
    if (this.signalSubs.has(p)) return;
    const from = doc(this.db, "tables", this.tableId, "voice", p, "to", this.uid);
    const subs = [
      onSnapshot(from, (s) => { this.signals.set(p, (s.data() as Signal) ?? {}); void this.evaluate(p); }, () => {}),
      onSnapshot(collection(from, "ice"), (snap) => {
        const list = this.ice.get(p) ?? [];
        for (const ch of snap.docChanges()) if (ch.type === "added") list.push(ch.doc.data() as { gen: number; c: string });
        this.ice.set(p, list);
        void this.flush(p);
      }, () => {}),
    ];
    this.signalSubs.set(p, subs);
  }

  private unsubscribeSignals(p: string) {
    this.signalSubs.get(p)?.forEach((u) => u());
    this.signalSubs.delete(p);
    this.signals.delete(p);
    this.ice.delete(p);
  }

  private close(p: string) {
    const c = this.conns.get(p);
    if (!c) return;
    c.pc.close();
    c.audio.srcObject = null;
    this.conns.delete(p);
  }

  private makeConn(p: string, gen: number): Conn {
    this.close(p);
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const audio = new Audio();
    audio.autoplay = true;
    audio.muted = this.silenced.has(p);
    const c: Conn = { pc, gen, audio, connected: false };
    this.conns.set(p, c);
    // Yalnızca emülatör testleri: ses gerçekten akıyor mu (getStats) bakılabilsin
    if (import.meta.env.VITE_FIREBASE_EMULATOR === "1") {
      const w = window as unknown as { __woVoicePc?: RTCPeerConnection; __woVoicePcs?: Map<string, RTCPeerConnection> };
      w.__woVoicePc = pc;
      (w.__woVoicePcs ??= new Map()).set(p, pc);
    }
    this.stream?.getTracks().forEach((tr) => pc.addTrack(tr, this.stream!));
    pc.onicecandidate = (e) => {
      if (e.candidate && this.conns.get(p) === c) void addDoc(collection(this.toPeer(p), "ice"), { gen, c: JSON.stringify(e.candidate.toJSON()) });
    };
    pc.ontrack = (e) => {
      audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
      void audio.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (this.conns.get(p) !== c) return;
      c.connected = pc.connectionState === "connected";
      if (c.connected) { this.failed = false; this.error = null; }
      else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        if (pc.connectionState === "failed") { this.failed = true; this.error = "connect"; }
        if (this.uid < p) this.watchdog(p, c); // arayan taraf bir süre sonra yeniden dener
      }
      this.onChange();
    };
    this.onChange();
    return c;
  }

  /**
   * Arayan taraf: bağlantı belli sürede kurulmazsa (teklif/cevap ya da aday kaybolduysa, ağ koptuysa)
   * yeni bir denemeyle (yeni gen) baştan arar; karşı taraf yeni teklifi görünce kendi bağlantısını yeniler.
   */
  private watchdog(p: string, c: Conn) {
    setTimeout(() => {
      if (!this.on || this.conns.get(p) !== c || c.connected) return;
      this.close(p);
      void this.evaluate(p);
    }, RETRY_MS);
  }

  /** Bu denemeye (gen) ait bekleyen adayları bağlantıya ekler (karşı tarafın teklif/cevabı işlendikten sonra). */
  private async flush(p: string) {
    const c = this.conns.get(p);
    if (!c?.pc.remoteDescription) return;
    const list = this.ice.get(p) ?? [];
    const now = list.filter((x) => x.gen === c.gen);
    this.ice.set(p, list.filter((x) => x.gen > c.gen)); // eski denemelerinkiler atılır, yenileri bekler
    for (const x of now) {
      try { await c.pc.addIceCandidate(JSON.parse(x.c)); } catch { /* bozuk ya da geç aday */ }
    }
  }

  /** Bir eşle bağlantı akışı: ikimiz de açıksa arayan teklif yapar, diğeri cevaplar. */
  private async evaluate(p: string) {
    try {
      if (!this.on || !this.peerOn.get(p)) {
        if (this.conns.has(p)) { this.close(p); this.onChange(); }
        return;
      }
      const sig = this.signals.get(p) ?? {};
      const c = this.conns.get(p);
      if (this.uid < p) {
        if (!c) {
          const g = Date.now();
          const n = this.makeConn(p, g);
          const offer = await n.pc.createOffer();
          await n.pc.setLocalDescription(offer);
          await setDoc(this.toPeer(p), { gen: g, type: "offer", sdp: offer.sdp, at: serverTimestamp() });
          this.watchdog(p, n);
        } else if (sig.type === "answer" && sig.gen === c.gen && c.pc.signalingState === "have-local-offer") {
          await c.pc.setRemoteDescription({ type: "answer", sdp: sig.sdp! });
          await this.flush(p);
        }
      } else if (sig.type === "offer" && sig.gen && sig.gen !== c?.gen) {
        const n = this.makeConn(p, sig.gen);
        await n.pc.setRemoteDescription({ type: "offer", sdp: sig.sdp! });
        const answer = await n.pc.createAnswer();
        await n.pc.setLocalDescription(answer);
        await setDoc(this.toPeer(p), { gen: sig.gen, type: "answer", sdp: answer.sdp, at: serverTimestamp() });
        await this.flush(p);
      }
    } catch {
      this.failed = true;
      this.error = "connect";
      this.onChange();
    }
  }

  async start() {
    this.error = null;
    this.failed = false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      this.error = "mic";
      this.onChange();
      return;
    }
    this.on = true;
    for (const p of this.peers) this.subscribeSignals(p);
    await setDoc(this.me(), { on: true, at: serverTimestamp() }).catch(() => {});
    for (const p of this.peers) void this.evaluate(p);
    this.onChange();
  }

  stop(write = true) {
    this.on = false;
    for (const p of [...this.conns.keys()]) this.close(p);
    for (const p of [...this.signalSubs.keys()]) this.unsubscribeSignals(p);
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.stream = null;
    if (write) void setDoc(this.me(), { on: false, at: serverTimestamp() }).catch(() => {});
    this.onChange();
  }

  destroy() {
    if (this.on) this.stop();
    for (const p of [...this.peers]) this.dropPeer(p);
  }

  get isOn() { return this.on; }
}

/**
 * Masadaki sesli sohbet. peers: masadaki diğer gerçek oyuncuların kimlikleri (boşsa sesli sohbet yok).
 * silenced: susturulan ya da engellenen oyuncular (sesleri çalınmaz).
 */
export function useVoice(tableId: string | null, uid: string | null, peers: string[], silenced: Set<string>): VoiceControl | undefined {
  const [, setTick] = useState(0);
  const mesh = useRef<VoiceMesh | null>(null);
  const ready = !!tableId && !!uid && peers.length > 0;
  const peerKey = peers.slice().sort().join(",");

  // Masa değişince yeni bağlantı kümesi; masadan çıkınca (ya da masa kapanınca) mikrofon kapanır
  useEffect(() => {
    if (!tableId || !uid) return;
    const m = new VoiceMesh(firestore(), tableId, uid, () => setTick((n) => n + 1));
    mesh.current = m;
    return () => { m.destroy(); if (mesh.current === m) mesh.current = null; };
  }, [tableId, uid]);

  useEffect(() => { mesh.current?.setPeers(peerKey ? peerKey.split(",") : []); }, [peerKey, tableId, uid]);
  useEffect(() => { mesh.current?.setSilenced(silenced); }, [silenced]);
  // Masada konuşacak kimse kalmazsa (oyun bitti, herkes kalktı) mikrofon kapanır
  useEffect(() => { if (!ready && mesh.current?.isOn) mesh.current.stop(); }, [ready]);

  const toggle = useMemo(() => () => {
    const m = mesh.current;
    if (!m) return;
    if (m.isOn) m.stop();
    else void m.start();
  }, []);

  if (!ready || !mesh.current) return undefined;
  const s = mesh.current.snapshot();
  return { state: s.state, peerOn: s.peerOn, error: s.error, toggle };
}
