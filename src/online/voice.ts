/**
 * VIP Oda sesli sohbeti: iki oyuncu arasında doğrudan (eşler arası, WebRTC) şifreli ses.
 *
 * Ses sunucumuzdan geçmez ve kaydedilmez. Bağlantı kurmak için gereken kısa teklif/cevap
 * mesajları (SDP ve ICE adayları) masanın altındaki Firestore belgelerinden iletilir:
 *   tables/{id}/voice/{uid}            { on, gen, type, sdp, at }
 *   tables/{id}/voice/{uid}/ice/{auto} { gen, c }
 *
 * Ses yalnızca iki oyuncu da 🎤 düğmesine basınca başlar. Kimliği küçük olan oyuncu teklifi
 * yapar (arayan), diğeri cevaplar. Her yeni bağlantı denemesinin bir "gen" numarası vardır;
 * eski denemelerin mesajları yok sayılır.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { addDoc, collection, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { firestore } from "./cloud";

export type VoiceState = "off" | "waiting" | "connecting" | "on" | "error";
export interface VoiceControl {
  /** off: kapalı · waiting: ben açtım, rakip açmadı · connecting · on: konuşuluyor · error */
  state: VoiceState;
  /** Rakip sesli sohbeti açtı mı (ben açmasam da) */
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

interface PeerDoc { on?: boolean; gen?: number; type?: "offer" | "answer" | null; sdp?: string | null }

export function useVoice(tableId: string | null, uid: string | null, peerUid: string | null, silenced: boolean): VoiceControl | undefined {
  const [on, setOn] = useState(false);
  const [state, setState] = useState<VoiceState>("off");
  const [peer, setPeer] = useState<PeerDoc>({});
  const [error, setError] = useState<VoiceControl["error"]>(null);
  const stream = useRef<MediaStream | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const gen = useRef(0);
  const pending = useRef<RTCIceCandidateInit[]>([]);
  const audio = useRef<HTMLAudioElement | null>(null);
  const caller = !!uid && !!peerUid && uid < peerUid;
  const ready = !!tableId && !!uid && !!peerUid;
  const myRef = useCallback(() => doc(firestore(), "tables", tableId!, "voice", uid!), [tableId, uid]);

  const closePc = useCallback(() => {
    pc.current?.close();
    pc.current = null;
    pending.current = [];
    if (audio.current) audio.current.srcObject = null;
  }, []);

  /** Yeni eş bağlantısı: mikrofonu ekler, adayları rakibe iletir, rakibin sesini çalar. */
  const makePc = useCallback((g: number) => {
    closePc();
    gen.current = g;
    const p = new RTCPeerConnection({ iceServers: iceServers() });
    pc.current = p;
    // Yalnızca emülatör testleri: ses gerçekten akıyor mu (getStats) bakılabilsin
    if (import.meta.env.VITE_FIREBASE_EMULATOR === "1") (window as unknown as { __woVoicePc?: RTCPeerConnection }).__woVoicePc = p;
    stream.current?.getTracks().forEach((tr) => p.addTrack(tr, stream.current!));
    p.onicecandidate = (e) => {
      if (e.candidate && pc.current === p) void addDoc(collection(myRef(), "ice"), { gen: g, c: JSON.stringify(e.candidate.toJSON()) });
    };
    p.ontrack = (e) => {
      if (!audio.current) { audio.current = new Audio(); audio.current.autoplay = true; }
      audio.current.srcObject = e.streams[0] ?? new MediaStream([e.track]);
      void audio.current.play().catch(() => {});
    };
    p.onconnectionstatechange = () => {
      if (pc.current !== p) return;
      if (p.connectionState === "connected") { setState("on"); setError(null); }
      else if (p.connectionState === "failed") { setState("error"); setError("connect"); }
    };
    setState("connecting");
    return p;
  }, [closePc, myRef]);

  const flush = useCallback(async () => {
    const p = pc.current;
    if (!p?.remoteDescription) return;
    const list = pending.current.splice(0);
    for (const c of list) await p.addIceCandidate(c).catch(() => {});
  }, []);

  // Rakibin ses belgesi
  useEffect(() => {
    if (!ready) return;
    return onSnapshot(doc(firestore(), "tables", tableId!, "voice", peerUid!), (s) => setPeer((s.data() as PeerDoc) ?? {}), () => {});
  }, [ready, tableId, peerUid]);

  // Rakibin ICE adayları (yalnızca geçerli denemeye ait olanlar)
  useEffect(() => {
    if (!ready || !on) return;
    return onSnapshot(collection(firestore(), "tables", tableId!, "voice", peerUid!, "ice"), (snap) => {
      for (const ch of snap.docChanges()) {
        if (ch.type !== "added") continue;
        const d = ch.doc.data() as { gen: number; c: string };
        if (d.gen !== gen.current) continue;
        try { pending.current.push(JSON.parse(d.c)); } catch { /* bozuk aday */ }
      }
      void flush();
    }, () => {});
  }, [ready, on, tableId, peerUid, flush]);

  // Bağlantı akışı: ikisi de açıksa arayan teklif yapar, diğeri cevaplar
  useEffect(() => {
    if (!ready || !on) return;
    if (!peer.on) {
      closePc();
      setState("waiting");
      return;
    }
    (async () => {
      if (caller) {
        if (!pc.current) {
          const g = Date.now();
          const p = makePc(g);
          const offer = await p.createOffer();
          await p.setLocalDescription(offer);
          await setDoc(myRef(), { on: true, gen: g, type: "offer", sdp: offer.sdp, at: serverTimestamp() });
        } else if (peer.type === "answer" && peer.gen === gen.current && pc.current.signalingState === "have-local-offer") {
          await pc.current.setRemoteDescription({ type: "answer", sdp: peer.sdp! });
          await flush();
        }
      } else if (peer.type === "offer" && peer.gen && peer.gen !== gen.current) {
        const p = makePc(peer.gen);
        await p.setRemoteDescription({ type: "offer", sdp: peer.sdp! });
        const answer = await p.createAnswer();
        await p.setLocalDescription(answer);
        await setDoc(myRef(), { on: true, gen: peer.gen, type: "answer", sdp: answer.sdp, at: serverTimestamp() });
        await flush();
      }
    })().catch(() => { setState("error"); setError("connect"); });
  }, [ready, on, peer, caller, makePc, closePc, flush, myRef]);

  // Susturulan ya da engellenen rakibin sesi çalınmaz
  useEffect(() => { if (audio.current) audio.current.muted = silenced; }, [silenced, state]);

  const stop = useCallback(() => {
    closePc();
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    gen.current = 0;
    setOn(false);
    setState("off");
    if (ready) void setDoc(myRef(), { on: false, gen: 0, type: null, sdp: null, at: serverTimestamp() }).catch(() => {});
  }, [closePc, ready, myRef]);

  const toggle = useCallback(() => {
    if (!ready) return;
    if (on) return stop();
    setError(null);
    navigator.mediaDevices?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then((s) => {
        stream.current = s;
        setOn(true);
        setState("waiting");
        return setDoc(myRef(), { on: true, gen: 0, type: null, sdp: null, at: serverTimestamp() });
      })
      .catch(() => { setState("error"); setError("mic"); });
  }, [ready, on, stop, myRef]);

  // Rakip masadan kalkarsa (bağlantı artık geçersiz) mikrofon kapanır
  useEffect(() => {
    if (ready || !stream.current) return;
    closePc();
    stream.current.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    setOn(false);
    setState("off");
  }, [ready, closePc]);

  // Masadan çıkınca sesli sohbet kapanır
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => () => { if (stream.current) stopRef.current(); }, []);

  if (!ready) return undefined;
  return { state: on ? state : state === "error" ? "error" : "off", peerOn: !!peer.on, error, toggle };
}
