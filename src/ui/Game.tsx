import { shortLeft } from "./timeLeft";
import { W101Icon } from "./BrandLogo";
import { ExitIcon } from "./ExitIcon";
import { BACK_EVENT } from "../backButton";
import type { VoiceControl } from "../online/voice";
import { VoiceButton } from "./Voice";
import { TeaGlass } from "./GiftIcon";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { CartIcon } from "./CartIcon";
import { BOT_PROFILES, BotLevel, bestArrangement, botStep, hardLettersFirst } from "../game/bot";
import { Dictionary } from "../game/dictionary";
import { duelHasMove, duelBotStep, duelCanExtend, duelNeedOf, duelEndTurn, duelExtend, duelOpen, duelPass, duelDraw, duelDiscard, duelAutoMove, duelTake } from "../game/duel";
import { openNeedOf,
  GameError,
  GameState,

  TableWord,
  WordSpec,
  colorWinOf,
  COLOR_WIN_ENABLED,
  dealHand,
  discardTile,
  drawFromDeck,
  drawFromDiscard,
  extendWord,
  jokerOptions,
  layWord,
  sameLetterProblem,
  openHand,
  prevIndex,
  timeoutMove,
  totals,
  placedValue,
  wordString,
  gameWinners,
} from "../game/engine";
import { Letter, Tile, letterValue } from "../game/tiles";
import { buzz, pop, tick, tileSound, type TileSound } from "../feedback";
import { playLose, playWin, stopJingle } from "../jingles";
import { playChipRain } from "../coinSound";
import { ChipShower } from "./ChipShower";
import { KumbaraIcon } from "./Kumbara";
import { Chips } from "./Chips";
import { TOP_SCORER_BONUS_RATE, formatChips, kumbaraBorder, topScorers } from "../economy/tables";
import { useWallet } from "../economy/useWallet";
import { lookupMeaning, type Meaning } from "../meaning";
import { BOT_REPLIES, BUBBLE_MS, CHAT_COOLDOWN_MS, CHAT_MESSAGES, EMOJIS, HELLO_MESSAGES, MAX_TEXT, helloFor, type ChatEvent, type ChatMessageId, type SendTextResult } from "../online/chat";
import { HelloFace } from "./HelloFace";
import type { Action } from "../online/view";
import { errorText, formatNumber, t, tk } from "../i18n";
import { chatBlockNote } from "../chatFilter";
import { TileView } from "./TileView";
import { Tutorial, shouldShowTutorial } from "./Tutorial";
import { Avatar, SeatStatsModal } from "./Profile";
import { myChipsWon, myRate } from "../stats";
import { useFitToScreen } from "./fit";
import { GiftSendModal } from "./Gifts";
import { type Gift } from "../economy/gifts";
import { GiftIcon } from "./GiftIcon";
import { wallet } from "../economy/wallet";
import { RACK_COLS, Slots, arrangeWords, groupsOf, initialSlots, moveGroup, moveTile, syncSlots } from "./rack";
import { TopHatIcon } from "./TopHat";
import { dealStyle, useDealAnimation } from "./deal";
import { FeedModal, momentShareError, shareMomentNow } from "./Feed";
import type { FeedAuthor } from "../feed";
import { captureElement } from "../feed";

const ME = 0;
const SPEED_MS = { yavas: 1100, normal: 650, hizli: 250 } as const;
/** Bilgisayarın sırası gelince düşünme süresi: bütün masalarda 3 sn (yalnızca otomatik testler kısaltabilir). */
const botThinkMs = () => { try { const v = localStorage.getItem("wordokey.botThinkMs"); if (v !== null) return Number(v); } catch { /* yok */ } return 3000; };
/** Son kaç saniyede ses/titreşim uyarısı verilir. */
const WARN_SECONDS = 5;

/** Istakadaki bir taş grubunun (yan yana taşlar) kelime değerlendirmesi. */
interface GroupInfo {
  ids: number[];
  slots: number[];
  word: string | null;
  value: number;
  jokerLetters: Letter[];
  /** Jokerin alabileceği harf seçenekleri (birden fazlaysa oyuncu seçebilir). */
  options: Letter[][];
  valid: boolean;
}

/** Sürükleme: ıstakadan taş(lar) ya da desteden/soldan çekilecek taş. */
interface DragState {
  kind: "tile" | "deck" | "take";
  ids: number[];
  /** Parmakla tutulan taş (seçimle birlikte sürüklenirken). */
  origin?: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  active: boolean;
  target: string | null;
}

interface JokerPrompt {
  title: string;
  words: string[];
  options: Letter[][];
  onPick: (letters: Letter[]) => void;
}

/** Çevrimiçi masa: hamleler sunucuya gider, süreyi sunucu tutar. */
export interface RemoteControl {
  send(action: Action): Promise<unknown>;
  /** Süre dolduğunda (hamle süresi ya da el arası) sunucudan otomatik ilerletmesini ister. */
  timeout(): Promise<unknown>;
  nextHand(): Promise<unknown>;
  /** Sunucunun belirlediği son an (ms) ya da null. */
  deadline: number | null;
}

/** Çevrimiçi sohbet: olaylar sunucudan gelir (seat = görünümdeki sıra). */
export interface ChatChannel {
  events: ChatEvent[];
  send(kind: "msg" | "emoji", id: string): Promise<unknown>;
  /** Serbest yazışma (yalnızca arkadaş masalarında verilir); to verilirse yalnızca o koltuktaki oyuncuya (özel). */
  sendText?: (text: string, to?: number) => Promise<SendTextResult>;
  /** Özel mesaj gönderilebilecek koltuklar (gerçek oyuncular). */
  canWhisper?: (seat: number) => boolean;
}

/** Oyuncu kartına dokununca: sustur / şikâyet et (yalnızca gerçek oyuncular). */
export interface PlayerMenu {
  /** Görünümdeki koltuk için menü açılabilir mi (bot ve siz hariç). */
  available(seat: number): boolean;
  isMuted(seat: number): boolean;
  toggleMute(seat: number): void;
  report(seat: number): Promise<unknown>;
  /** Masadaki oyuncunun Akış profili (oradan takip isteği gönderilir); yoksa null. */
  feedAuthor?(seat: number): FeedAuthor | null;
  /** Oyuncuyu takip ediyor muyum / takip et-bırak (takip listesi = arkadaş listesi). true: artık takip ediliyor. */
  isFollowing?(seat: number): boolean;
  toggleFollow?(seat: number): Promise<boolean>;
  /** Masadaki oyuncuya hediye gönder. */
  sendGift?(seat: number, giftId: string): Promise<unknown>;
  /** Oyuncu engelli mi / engelle-kaldır. */
  isBlocked?(seat: number): boolean;
  toggleBlock?(seat: number): Promise<unknown>;
  /** Oyuncunun hediyeleri (rakibin profil kartı için). */
  loadGifts?(seat: number): Promise<{ giftId: string; count: number }[]>;
}

interface Props {
  /** Verilirse çevrimiçi mod. */
  remote?: RemoteControl;
  /** Çevrimiçi sohbet kanalı; yoksa yerel (botlar cevap verir). */
  chat?: ChatChannel;
  /** Diğer oyuncuların mesajlarını göster. */
  chatEnabled?: boolean;
  /** Sohbet balonlarını aç/kapat (masadaki sohbet panelinden). */
  onChatEnabled?: (on: boolean) => void;
  /** Serbest yazışma (sohbet) açık mı: Sosyete ve Fifty Cent'te, küfür filtreli. Diğer masalarda yalnızca hazır mesaj ve emoji. */
  chatRoom?: boolean;
  /** Sosyete sesli sohbeti (masada gerçek oyuncular varken). */
  voice?: VoiceControl;
  playerMenu?: PlayerMenu;
  /** Masayı izleyen kişi sayısı (çevrimiçi). */
  dict: Dictionary;
  state: GameState;
  level: BotLevel;
  speed: keyof typeof SPEED_MS;
  /** Hamle süresi (saniye); 0 = kapalı. */
  turnSeconds: number;
  /** Son 5 saniyede ses / titreşim. */
  sound: boolean;
  vibration: boolean;
  onChange: (s: GameState) => void;
  onExit: () => void;
  onNewGame: () => void;
  /** Oyun bitince aynı masada yeni oyun (9 sn içinde masadan ayrılmazsa kendiliğinden). */
  onContinue?: () => void;
  /** Çevrimiçi masada "Masadan kalk". */
  onLeave?: () => void;
  /** Word 101: "Oyundan çık" oyunu silmez, kenara alır (odaya girince kaldığı yerden açılır). */
  onSuspend?: () => void;
  /** Word 101: "Biten oyunlarım" listesinden aynı rakiple yeni oyun. */
  /** Oyundan mağazayı aç (yerel oyunda). */
  onShop?: () => void;
  /** Çipli masa adı. */
  tableName?: string;
  /** Kimse bitiremedi: ücretsiz yeni oyun ya da iadeyle çıkış. */
  carry?: { entry: number; onReplay: () => void; onLeave: () => void };
  /** Koltuklardaki oyuncuların başarı oranı (bilgisayar oyuncusunda null); verilmezse yalnızca sizinki. */
  seatRates?: (number | null)[];
  /** Koltuklardaki oyuncuların toplam kazanılan çipi (bilgisayar oyuncusunda null). */
  seatChips?: (number | null)[];
  /** Masanın birinciye ödülü (eşitlikte paylaşılır). */
  prize?: number;
  /** Masa kimliği: başlıkta simge (Çayhane çay, Sosyete fötr şapka) */
  tableId?: string;
  /** Word 101 masaları (kullanıcının isteğiyle hepsi: Masa 1 ve Masa 2, bütün ücretler): TAŞ DİZ ıstakada, 101 PUAN AÇAR üst çubukta */
  duelArrange?: boolean;
  /** Oyun sonunda kazanılan çip. */
  payout?: number;
  /** Sohbetli odada: oyuncunun arka arkaya otomatik oynanan sıra sayısı (2 ve üstünde uyarı). */
  idleStreak?: number;
}

/** Oyun bitince yeni oyuna kadar bekleme (sn). */
export const AUTO_NEXT_SECONDS = 9;

export function Game({ remote, chat, chatEnabled = true, onChatEnabled, chatRoom = false, voice, playerMenu, dict, state, level, speed, turnSeconds, sound, vibration, onChange, onExit, onNewGame, onContinue, onLeave, onSuspend, onShop, tableName, carry, tableId, duelArrange = false, seatRates, seatChips, payout, prize = 0, idleStreak = 0 }: Props) {
  // Başarı oranı rozetleri: sizinki her zaman (güncel), çevrimiçi rakiplerinki sunucudan
  const rates = state.players.map((p, i) => (i === ME && !p.isBot ? myRate().rate : seatRates?.[i] ?? null));
  const chipsTotals = state.players.map((p, i) => (i === ME && !p.isBot ? myChipsWon() : seatChips?.[i] ?? null));
  const me = state.players[ME];
  const [slots, setSlots] = useState<Slots>(() => initialSlots(me.rack.map((t) => t.id)));
  const [selected, setSelected] = useState<number[]>([]);
  const [jokerPick, setJokerPick] = useState<Record<number, Letter[]>>({});
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  // Masanın üstündeki mesaj birkaç saniye sonra kendiliğinden kalkar (kelimelerin üstünü kapatmasın)
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage((m) => (m === message ? null : m)), message.error ? 4500 : 3500);
    return () => clearTimeout(id);
  }, [message]);
  // Deste bitip yerdeki taşlar yeniden deste olunca kısa bir uyarı
  const reshuffles = state.reshuffles ?? 0;
  const reshufflesRef = useRef(reshuffles);
  useEffect(() => {
    if (reshuffles > reshufflesRef.current) setMessage({ text: t("deckReshuffled") });
    reshufflesRef.current = reshuffles;
  }, [reshuffles]);
  const [jokerPrompt, setJokerPrompt] = useState<JokerPrompt | null>(null);
  const [showScores, setShowScores] = useState(false);
  const handRef = useRef(state.handNo);
  /** Desteden/soldan sürüklenip bırakılan taşın konacağı yuva. */
  const preferredSlotRef = useRef<number | null>(null);
  const play = (kind: TileSound) => sound && tileSound(kind);
  // Rakip taş atınca hamle sesi (Uzay ve Çifte Telli'deki gibi); bütün masalarda, çevrimiçi dahil
  const oppDiscards = state.discards.reduce((n, d, i) => (i === ME ? n : n + d.length), 0);
  const oppDiscardsRef = useRef(oppDiscards);
  useEffect(() => {
    if (oppDiscards > oppDiscardsRef.current) play("discard");
    oppDiscardsRef.current = oppDiscards;
  }, [oppDiscards]); // eslint-disable-line react-hooks/exhaustive-deps
  /** İlk oyun eğitimi (yalnızca bilgisayara karşı): açıkken süre ve bilgisayar oyuncuları bekler. */
  const [tutorial, setTutorial] = useState(() => !remote && !state.duel && shouldShowTutorial(!tableId));
  /** Word 101: taş çekme/atma/işleme yok; Eli Aç, Değiştir ve Pas. */
  const duel = !!state.duel;

  // Yeni elde ıstakayı baştan diz, seçimleri sıfırla
  useEffect(() => {
    if (handRef.current !== state.handNo) {
      handRef.current = state.handNo;
      setSelected([]);
      setJokerPick({});
      setMessage(null);
      setSlots(initialSlots(state.players[ME].rack.map((t) => t.id)));
    }
  }, [state.handNo, state.players]);

  // Istakayı oyun durumuyla eşitle: giden taşın yeri boş kalır, gelen taş
  // bırakılan yuvaya ya da alt sıranın en sağına konur.
  useEffect(() => {
    const ids = me.rack.map((t) => t.id);
    setSlots((prev) => {
      const next = syncSlots(prev, ids, preferredSlotRef.current);
      preferredSlotRef.current = null;
      return next.every((x, i) => x === prev[i]) ? prev : next;
    });
    const set = new Set(ids);
    setSelected((prev) => (prev.every((id) => set.has(id)) ? prev : prev.filter((id) => set.has(id))));
  }, [me.rack]);

  // Bilgisayar oyuncuları (çevrimiçi modda botları sunucu oynatır)
  useEffect(() => {
    if (remote || tutorial) return;
    if (state.phase !== "draw" && state.phase !== "play") return;
    if (!state.players[state.current].isBot) return;
    // Sıra gelince 3 sn düşünür (taş çekmeden önce), sonra oyun hızına göre açar / atar
    const timer = setTimeout(() => onChange(safeBotStep()), state.phase === "draw" ? botThinkMs() : SPEED_MS[speed] ?? SPEED_MS.normal);
    return () => clearTimeout(timer);
  }, [remote, tutorial, state, dict, level, speed, onChange]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Bilgisayar hamlesi; bir hata olursa oyun takılmasın diye desteden çekip taş atar. */
  const safeBotStep = (): GameState => {
    const lvl = BOT_PROFILES[level] ? level : "orta";
    try {
      const next = state.duel ? duelBotStep(dict, state, lvl) : botStep(dict, state, lvl);
      if (next !== state) return next;
    } catch (e) {
      console.error("bot", e);
    }
    return state.duel ? duelAutoMove(state) : timeoutMove(state);
  };
  // Güvenlik ağı: bilgisayarın sırası herhangi bir nedenle (zamanlayıcı iptali, yavaş
  // cihaz) 3 saniyeden uzun sürerse hamle hemen yapılır; süreyi asla doldurmaz.
  const botTurnKey =
    !remote && !tutorial && (state.phase === "draw" || state.phase === "play") && state.players[state.current].isBot
      ? `${state.handNo}:${state.current}:${state.phase}:${state.log.length}`
      : "";
  const botStepRef = useRef(() => onChange(safeBotStep()));
  botStepRef.current = () => onChange(safeBotStep());
  useEffect(() => {
    if (!botTurnKey) return;
    const id = setTimeout(() => botStepRef.current(), 3000);
    return () => clearTimeout(id);
  }, [botTurnKey]);

  // ---- Sohbet (hazır mesajlar ve emojiler) ----
  // ---- Hediye gönderme ----
  const [giftSeat, setGiftSeat] = useState<number | null>(null);
  const canGift = (seat: number) => seat !== ME && (playerMenu ? playerMenu.available(seat) && !!playerMenu.sendGift : !remote);
  const giftTo = async (seat: number, g: Gift) => {
    if (playerMenu?.sendGift) {
      await playerMenu.sendGift(seat, g.id);
      return;
    }
    // Cihazda: bilgisayar rakibe hediye (çip harcanır), masada görünür, rakip teşekkür eder
    if (!wallet.spend(g.value, "hediye-gonder", g.id)) throw Object.assign(new Error("notEnoughChips"), { code: "notEnoughChips", params: { need: g.value, have: wallet.snapshot.balance } });
    setLocalChat((prev) => [...prev.slice(-20), { seat: ME, kind: "gift", id: g.id, text: state.players[seat].name, at: Date.now() }]);
    setTimeout(() => setLocalChat((prev) => [...prev.slice(-20), { seat, kind: "msg", id: "thanks", at: Date.now() }]), 1500);
  };

  /** Oyuncu kartından açılan Akış profili (kullanıcının isteği: "Arkadaş ekle" yerine; takip isteği oradan) */
  const [feedPlayer, setFeedPlayer] = useState<FeedAuthor | null>(null);
  /** Profil kartı açık olan koltuk. */
  const [profileSeat, setProfileSeat] = useState<number | null>(null);
  const [localChat, setLocalChat] = useState<ChatEvent[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const lastSentRef = useRef(0);
  const chatEvents = chat ? chat.events : localChat;
  const [chatNow, setChatNow] = useState(() => Date.now());
  const liveBubbles = chatEvents.filter((e) => chatNow - e.at < BUBBLE_MS && (e.seat === ME || chatEnabled) && (chatRoom || e.kind !== "text"));
  useEffect(() => {
    // Balon süresi dolunca bir kez yenile (sürekli sayaç yerine)
    const t = Date.now();
    const ends = chatEvents.map((e) => e.at + BUBBLE_MS).filter((x) => x > t);
    if (!ends.length) return;
    const id = window.setTimeout(() => setChatNow(Date.now()), Math.min(...ends) - t + 20);
    return () => window.clearTimeout(id);
  }, [chatEvents, chatNow]);
  // Başkasından mesaj gelince ses
  const seenChatRef = useRef(0);
  useEffect(() => {
    const fresh = chatEvents.filter((e) => e.at > seenChatRef.current);
    if (!fresh.length) return;
    seenChatRef.current = Math.max(...fresh.map((e) => e.at));
    setChatNow(Date.now());
    if (sound && chatEnabled && fresh.some((e) => e.seat !== ME && Date.now() - e.at < BUBBLE_MS)) pop();
  }, [chatEvents, sound, chatEnabled]);
  const bubbleFor = (seat: number) => {
    const e = liveBubbles.filter((x) => x.seat === seat).sort((a, b) => b.at - a.at)[0];
    if (!e) return null;
    return (
      <span key={e.at} className={`bubble ${e.kind === "emoji" ? "bubble-emoji" : ""} ${e.kind === "text" ? "bubble-text" : ""} ${e.to !== undefined ? "bubble-priv" : ""}`} role="status">
        {e.to !== undefined && <span className="bubble-lock">🔒{e.seat === ME ? ` → ${state.players[e.to]?.name ?? ""}:` : ""} </span>}
        {e.kind === "emoji" ? e.id : e.kind === "text" ? e.text : e.kind === "gift" ? <>🎁 <GiftIcon id={e.id} size="1.4em" /> → {e.text ?? ""}</> : <>{t(`chat_${e.id}` as "chat_hello")}{HELLO_MESSAGES.includes(e.id as ChatMessageId) && <> <HelloFace /></>}</>}
      </span>
    );
  };
  const [draft, setDraft] = useState("");
  /** Yazılı sohbette alıcı: null = ortaya (herkes), sayı = yalnızca o koltuktaki oyuncu (özel) */
  const [chatTo, setChatTo] = useState<number | null>(null);
  const whisperSeats = state.players.map((_, i) => i).filter((i) => i !== ME && (chat ? !!chat.canWhisper?.(i) : true));
  const chatTarget = chatTo !== null && whisperSeats.includes(chatTo) ? chatTo : null;
  const [chatNote, setChatNote] = useState<string | null>(null);
  const sendText = async () => {
    const text = draft.trim();
    if (!text || !chatRoom) return;
    const blockedNote = chatBlockNote(text);
    if (blockedNote) { setChatNote(blockedNote); return; }
    if (!chat?.sendText) {
      // Cihazda (bilgisayara karşı) sohbetli oda: mesaj yerel, bilgisayar bazen emojiyle cevap verir
      const to = chatTarget ?? undefined;
      setLocalChat((prev) => [...prev.slice(-20), { seat: ME, kind: "text", id: "", text, to, at: Date.now() }]);
      setDraft("");
      if (Math.random() < 0.5) {
        const reply = ["👍", "😂", "😮", "🔥"][Math.floor(Math.random() * 4)];
        // Özel mesaja yalnızca alıcı, yine özel olarak cevap verir
        setTimeout(() => setLocalChat((prev) => [...prev.slice(-20), { seat: to ?? 1, kind: "emoji", id: reply, ...(to !== undefined ? { to: ME } : {}), at: Date.now() }]), 1200);
      }
      return;
    }
    try {
      const res = await chat.sendText(text, chatTarget ?? undefined);
      if (res.ok) {
        setDraft("");
        setChatNote(null);
      } else if (res.muted) setChatNote(t("chatMutedNow"));
      else if (res.blocked) setChatNote(t("profanityBlocked", { n: res.strikesLeft ?? 0 }));
    } catch (e) {
      setChatNote(errorText(e));
    }
  };
  const textHistory = chatEvents.filter((e) => e.kind === "text" && (e.seat === ME || chatEnabled)).sort((a, b) => a.at - b.at).slice(-8);

  const sendChat = (kind: "msg" | "emoji", id: string) => {
    if (Date.now() - lastSentRef.current < CHAT_COOLDOWN_MS) return;
    lastSentRef.current = Date.now();
    setChatOpen(false);
    if (chat) {
      void chat.send(kind, id).catch(() => {});
      return;
    }
    setLocalChat((prev) => [...prev.slice(-20), { seat: ME, kind, id, at: Date.now() }]);
    // Bilgisayar oyuncuları bazen cevap verir
    const replies = kind === "msg" ? BOT_REPLIES[id as ChatMessageId] : ["😂", "👍", "😮"];
    if (replies?.length && Math.random() < 0.6) {
      const seat = 1 + Math.floor(Math.random() * (state.players.length - 1));
      const reply = replies[Math.floor(Math.random() * replies.length)];
      const replyKind = (EMOJIS as readonly string[]).includes(reply) ? "emoji" : "msg";
      setTimeout(() => setLocalChat((prev) => [...prev.slice(-20), { seat, kind: replyKind, id: reply, at: Date.now() }]), 900 + Math.random() * 1200);
    }
  };

  // ---- El / oyun sonu müziği: kazanana alkışlı fanfar, kaybedene hüzünlü melodi ----
  const prevPhaseRef = useRef(state.phase);
  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = state.phase;
    const ended = state.phase === "handOver" || state.phase === "gameOver";
    const wasActive = prev === "draw" || prev === "play";
    if (!ended && (prev === "handOver" || prev === "gameOver")) stopJingle(); // yeni el başladı
    if (!ended || !wasActive || !sound) return;
    let won: boolean;
    if (state.phase === "gameOver") {
      won = gameWinners(state).includes(ME);
    } else won = state.lastResult?.winner === ME;
    if (won) playWin();
    else playLose();
    if (vibration && won) navigator.vibrate?.([80, 60, 80, 60, 200]);
  }, [state, sound, vibration]);
  useEffect(() => () => stopJingle(), []);

  // ---- Kumbara (kazanınca oyun sonunda gösterilir): oyun sırasındaki bakiye, ödül eklenmeden önceki hâl ----
  const w = useWallet();
  // Masa adı kutusu (kumbara içinde): ortadaki ilk düğmeye değmesin; yer yoksa ad "…" ile kısalır
  const titleRef = useRef<HTMLDivElement>(null);
  // Başlıkta masa giriş ücreti yazılmaz ("Çayhane 25" → "Çayhane"); Word 101 "Masa 1/2" olduğu gibi kalır
  const shownName = tableName && !state.duel ? tableName.replace(/\s+\d[\d.,]*/g, "").trim() : tableName;
  useEffect(() => {
    const fit = () => {
      const el = titleRef.current; if (!el || !el.querySelector(".table-kumbara")) return;
      const bar = el.parentElement; if (!bar) return;
      const left = el.getBoundingClientRect().left;
      const next = [...bar.querySelectorAll<HTMLElement>(".topbar-center > *, .topbar-actions > *")].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0 && r.left > left);
      if (!next.length) return;
      el.style.setProperty("max-width", `${Math.max(60, Math.min(...next.map((r) => r.left)) - left - 8)}px`, "important");
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [tableName, w.balance]);
  const playBalanceRef = useRef<number | null>(null);
  if (state.phase === "draw" || state.phase === "play") playBalanceRef.current = w.balance;
  // Kazanan: düelloda oyunun sonucu, Word Okey'de en çok el kazanan(lar)
  const iWon = state.duel ? state.lastResult?.winner === ME : gameWinners(state).includes(ME);
  // En çok puan bonusu (Word Okey masaları): masa ödülünün %50'si, eşitlikte paylaşılır
  const bonusTop = !state.duel && tableName && prize > 0 ? topScorers(state) : [];
  const bonusEach = bonusTop.length ? Math.floor(Math.floor(prize * TOP_SCORER_BONUS_RATE) / bonusTop.length) : 0;
  // Oyun sonu bütün masalarda aynı ekran: el dökümü / puan tablosu, kazanan ve kazanılan çip (ayrı Kumbara ekranı yok);
  // kazanınca çipler "+… çip kazandınız" yazısına akar
  const winKumbara = false as boolean;
  const endFitRef = useFitToScreen<HTMLDivElement>(0.55, showScores || state.phase === "handOver" || state.phase === "gameOver");
  // Oyun bitince 9 sn sayaç: masadan ayrılmazsa aynı masada yeni oyun başlar (Word 101'de rövanş)
  const autoNext = state.phase !== "gameOver" ? undefined : state.duel ? (remote ? undefined : onContinue) : (carry ? carry.onReplay : onContinue);
  const [autoLeft, setAutoLeft] = useState<number | null>(null);
  const autoRef = useRef(autoNext);
  autoRef.current = autoNext;
  // Akışta paylaş: Akış sayfası açılmaz, paylaşım arka planda yapılır; oyun sonu sayacı durmadan sürer
  const [shooting, setShooting] = useState(false);
  const [moment, setMoment] = useState<{ seed: number; done?: boolean; err?: string } | null>(null);
  const hasAuto = !!autoNext;
  useEffect(() => {
    if (!hasAuto) { setAutoLeft(null); return; }
    let n = AUTO_NEXT_SECONDS;
    setAutoLeft(n);
    const id = window.setInterval(() => {
      n -= 1;
      setAutoLeft(n);
      if (n <= 0) { window.clearInterval(id); autoRef.current?.(); }
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasAuto, state.seed]);
  const kumbaraBase = playBalanceRef.current ?? Math.max(0, w.balance - (payout ?? 0));

  // ---- Kazanana çip yağmuru: çipler rakiplerden ödül yazısına uçar, metal bardağa dökülme sesi ----
  const [shower, setShower] = useState(false);
  const [shownPayout, setShownPayout] = useState<number | null>(null);
  const showeredRef = useRef<number | null>(null);
  const countRaf = useRef(0);
  useEffect(() => {
    if (state.phase !== "gameOver" || !payout || payout <= 0 || !iWon) return;
    if (showeredRef.current === state.seed) return;
    showeredRef.current = state.seed;
    setShower(true);
    if (sound) playChipRain(0.25);
    if (vibration) navigator.vibrate?.([30, 40, 30, 40, 30, 40, 30, 60, 30, 80, 60]);
    // Ödül yazısı 0'dan kazanılan miktara kadar sayar (çipler varmaya başlayınca)
    const total = payout;
    const start = performance.now() + 700;
    const dur = 1900;
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / dur));
      setShownPayout(Math.round(total * (1 - Math.pow(1 - k, 3))));
      if (k < 1) countRaf.current = requestAnimationFrame(step);
    };
    setShownPayout(0);
    countRaf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(countRaf.current);
  }, [state.phase, payout]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Hamle süresi ----
  const active = state.phase === "draw" || state.phase === "play";
  const timerOn = turnSeconds > 0 && active && !tutorial;
  // Sıra her el ve her atılan taşla değişir
  // Düelloda sıra, sayılan turla değişir (rakibin taşını almak sayacı sıfırlamasın)
  const turnKey = state.duel ? `d:${state.current}:${(state.turnsDone ?? []).join(",")}` : `${state.handNo}:${state.current}:${state.discards.reduce((n, d) => n + d.length, 0)}`;
  // Son tarih, ait olduğu turla birlikte tutulur: tur değiştiği ilk anda
  // eski (geçmiş) son tarih yüzünden yanlışlıkla süre dolmuş sayılmaz.
  const [timer, setTimer] = useState<{ key: string; at: number }>({ key: "", at: 0 });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setTimer({ key: turnKey, at: Date.now() + turnSeconds * 1000 });
    setNow(Date.now());
  }, [turnKey, turnSeconds]);
  const deadline = remote ? remote.deadline ?? 0 : timer.key === turnKey ? timer.at : 0;
  const ticking = timerOn || (!!remote && state.phase === "handOver");
  // Ekran saniyede bir kez yenilenir (saniye sınırında); çerçevedeki kayma CSS geçişiyle akar.
  useEffect(() => {
    if (!ticking) return;
    let id = 0;
    const next = () => {
      const rem = deadline - Date.now();
      return deadline && rem > 0 ? (rem % 1000) + 15 : 1000;
    };
    const loop = () => {
      setNow(Date.now());
      id = window.setTimeout(loop, next());
    };
    id = window.setTimeout(loop, next());
    return () => window.clearTimeout(id);
  }, [ticking, deadline]);
  // Çerçevedeki süre çizgisi arada (saniyede 4 kez) React'e dokunmadan kayar
  useEffect(() => {
    if (!timerOn || !deadline) return;
    const total = turnSeconds * 1000;
    const id = window.setInterval(() => {
      const f = Math.max(0, Math.min(1, (deadline - Date.now()) / total));
      document.querySelectorAll<HTMLElement>(".okey .timed").forEach((el) => el.style.setProperty("--p", `${(f * 100).toFixed(1)}%`));
    }, 250);
    return () => window.clearInterval(id);
  }, [timerOn, deadline, turnSeconds]);
  const remainingMs = timerOn ? (deadline ? Math.max(0, deadline - now) : turnSeconds * 1000) : 0;
  const fraction = timerOn ? Math.min(1, remainingMs / (turnSeconds * 1000)) : 0;
  const timerColor = fraction > 0.5 ? "var(--timer-green)" : fraction > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)";
  const secondsLeft = Math.ceil(remainingMs / 1000);

  const myTurn = state.current === ME && (state.phase === "draw" || state.phase === "play");
  const canPlay = myTurn && state.phase === "play";
  const tileById = useMemo(() => new Map(me.rack.map((t) => [t.id, t])), [me.rack]);
  // Yeni elin başında ıstaka boş görünür, taşlar sırayla ıstakaya dizilir (dağıtım animasyonu)
  const freshHand = state.phase !== "gameOver" && !state.table.length && state.discards.every((d) => !d.length);
  const dealing = useDealAnimation(freshHand ? `okey:${tableId ?? ""}:${state.seed}:${state.handNo}` : null, me.rack.length, sound);
  const selectedTiles = selected.map((id) => tileById.get(id)!).filter(Boolean);
  // Sizin alabileceğiniz taş: soldaki oyuncunun attığı en üst taş
  const leftPile = state.discards[prevIndex(state, ME)];
  const discardTop = leftPile.length ? leftPile[leftPile.length - 1] : null;

  // ---- Istakadaki gruplar: yan yana taşlar = kelime adayı ----
  const groups: GroupInfo[] = useMemo(() => {
    return groupsOf(slots).map((g) => {
      const tiles = g.ids.map((id) => tileById.get(id)).filter((x): x is Tile => !!x);
      const base: GroupInfo = { ids: g.ids, slots: g.slots, word: null, value: 0, jokerLetters: [], options: [], valid: false };
      // Sosyete (profesyonel masa): en az 3 harfli kelime; iki harfli grup kelime sayılmaz
      if (tiles.length < (state.minWord ?? 2)) return { ...base, word: tiles.map((x) => x.letter ?? "?").join("") };
      if (tiles.length < 2) return base;
      const pattern = tiles.map((x) => x.letter);
      if (!pattern.includes(null)) {
        const word = pattern.join("");
        const valid = dict.has(word) && !sameLetterProblem(word, tiles);
        return { ...base, word, valid, value: valid ? [...word].reduce((s, ch) => s + letterValue(ch), 0) : 0 };
      }
      const options = jokerOptions(dict, pattern).filter((o) => { let j = 0; return !sameLetterProblem(pattern.map((p) => p ?? o[j++]).join(""), tiles); });
      if (!options.length) return { ...base, word: pattern.map((p) => p ?? "?").join("") };
      // Oyuncunun seçtiği harf; yoksa en yüksek değerli seçenek
      const jokerId = tiles.find((x) => x.letter === null)!.id;
      const picked = jokerPick[jokerId];
      const score = (o: Letter[]) => o.reduce((s, l) => s + letterValue(l), 0);
      const choice = options.find((o) => picked && o.join() === picked.join()) ?? options.slice().sort((a, b) => score(b) - score(a))[0];
      let j = 0;
      const word = pattern.map((p) => p ?? choice[j++]).join("");
      return { ...base, word, valid: true, jokerLetters: choice, options, value: [...word].reduce((s, ch) => s + letterValue(ch), 0) };
    });
  }, [slots, tileById, dict, jokerPick, state.minWord]);
  const validGroups = groups.filter((g) => g.valid);
  const groupTotal = validGroups.reduce((s, g) => s + g.value, 0);
  /** Istakadaki puan sayacı: açmadan önce ıstakadaki geçerli perlerin toplamı (Sosyete'de 101'e doğru), açtıktan sonra yere açılan ve işlenen puan. */
  const liveScore = (me.points ?? 0) + (me.opened ? 0 : groupTotal);
  /** Süre dolunca otomatik atılmaması gereken taşlar: geçerli kelime grupları. */
  const groupKeepIds = new Set(validGroups.flatMap((g) => g.ids));

  /**
   * Hamle yapar: yerel modda motoru doğrudan çalıştırır, çevrimiçi modda
   * hamleyi sunucuya gönderir. Başarılıysa true döner.
   */
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => GameState, action: Action, okMsg?: string, okSound?: TileSound): Promise<boolean> => {
    // Taş çekmek seçimi bozmaz: oyuncu çekmeden önce kelimesini seçmiş olabilir.
    const keepSelection = action.type === "drawDeck" || action.type === "drawDiscard";
    if (remote) {
      if (busy) return false;
      setBusy(true);
      try {
        await remote.send(action);
        if (!keepSelection) setSelected([]);
        setMessage(okMsg ? { text: okMsg } : null);
        if (okSound) play(okSound);
        return true;
      } catch (e) {
        setMessage({ text: errorText(e), error: true });
        return false;
      } finally {
        setBusy(false);
      }
    }
    try {
      onChange(fn());
      if (!keepSelection) setSelected([]);
      setMessage(okMsg ? { text: okMsg } : null);
      if (okSound) play(okSound);
      return true;
    } catch (e) {
      if (e instanceof GameError) setMessage({ text: tk(`err.${e.code}`, e.params), error: true });
      else throw e;
      return false;
    }
  };

  // Sohbetli odada sıra arka arkaya 2 kez otomatik oynandıysa uyarı (her yeni otomatik sırada tekrar)
  const [idleSeen, setIdleSeen] = useState(0);
  const idleWarn = idleStreak >= 2 && idleSeen !== idleStreak && state.phase !== "gameOver";
  useEffect(() => {
    if (idleWarn && vibration) buzz(true);
  }, [idleWarn, idleStreak]); // eslint-disable-line react-hooks/exhaustive-deps

  // Son 5 saniye: sizin sıranızda her saniye tık sesi ve titreşim (saniye başına bir kez)
  const warnedRef = useRef("");
  useEffect(() => {
    if (!timerOn || state.current !== ME || !deadline) return;
    if (secondsLeft < 1 || secondsLeft > WARN_SECONDS) return;
    const key = `${turnKey}:${secondsLeft}`;
    if (warnedRef.current === key) return;
    warnedRef.current = key;
    const final = secondsLeft === 1;
    if (sound) tick(final);
    if (vibration) buzz(final);
  });

  // Süre dolunca: sizin sıranızdaysa otomatik çek/at (her tur için bir kez).
  // Çevrimiçi modda süreyi sunucu denetler: herhangi bir oyuncunun süresi ya da
  // el arası dolunca (küçük bir payla) sunucudan ilerletmesi istenir.
  const firedRef = useRef("");
  useEffect(() => {
    if (!remote) return;
    if (!deadline || now < deadline + 1800) return;
    if (state.phase !== "handOver" && !active) return;
    const key = `r:${deadline}`;
    if (firedRef.current === key) return;
    firedRef.current = key;
    setJokerPrompt(null);
    remote.timeout().catch(() => {
      firedRef.current = ""; // bağlantı hatasında bir sonraki saniyede tekrar dene
    });
  });
  useEffect(() => {
    if (remote) return;
    if (!timerOn || state.current !== ME || remainingMs > 0 || !deadline) return;
    if (firedRef.current === turnKey) return;
    firedRef.current = turnKey;
    setJokerPrompt(null);
    setSelected([]);
    // Düello: süre dolunca sistem taş çekip bir taş atar (işlek yaptıysa sırayı bitirir)
    onChange(state.duel ? duelAutoMove(state) : timeoutMove(state, groupKeepIds));
    setMessage(null);
  });

  /** Sıradaki oyuncunun çerçevesine süre göstergesi. */
  const timerStyle = (player: number) =>
    timerOn && state.current === player
      ? ({ "--p": `${(fraction * 100).toFixed(1)}%`, "--tc": timerColor } as CSSProperties)
      : undefined;

  /** Yere açılabilecek grup: sözlükte olan kelime. */
  const isLayableGroup = (g: GroupInfo) => g.valid;
  const toggle = (id: number) => {
    play("pick");
    // Geçerli bir per'in (sözlükte olan kelime) herhangi bir
    // taşına dokunmak bütün per'i seçer; anlamsız gruplarda yalnızca o taş seçilir.
    const g = groups.find((x) => x.ids.includes(id));
    if (g && isLayableGroup(g)) {
      setSelected((prev) => (g.ids.every((x) => prev.includes(x)) && prev.length === g.ids.length ? [] : g.ids.slice()));
      return;
    }
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  /** Seçili per (çerçeve çizmek için): seçim tam olarak geçerli bir per'in taşlarıysa. */
  const selectedGroup = groups.find((g) => isLayableGroup(g) && g.ids.length === selected.length && g.ids.every((x) => selected.includes(x)));

  /** Jokerli desen için harf seçtirir; tek seçenek varsa doğrudan uygular. */
  const resolveJokers = (pattern: (Letter | null)[], title: string, then: (letters: Letter[]) => void) => {
    if (!pattern.includes(null)) return then([]);
    const options = jokerOptions(dict, pattern);
    if (!options.length) {
      setMessage({ text: t("jokerNoWord"), error: true });
      return;
    }
    if (options.length === 1) return then(options[0]);
    const words = options.map((opt) => {
      let j = 0;
      return pattern.map((p) => p ?? opt[j++]).join("");
    });
    setJokerPrompt({ title, words, options, onPick: then });
  };

  // Taş çekme düğmelerine kısa süre dikkat çek
  const [nudgeDraw, setNudgeDraw] = useState(0);
  useEffect(() => {
    if (!nudgeDraw) return;
    const id = setTimeout(() => setNudgeDraw(0), 900);
    return () => clearTimeout(id);
  }, [nudgeDraw]);

  /** Eli açmış oyuncu yalnızca kendi sırasında, taş çektikten sonra koyabilir. */
  const needDrawFirst = () => {
    if (canPlay) return false;
    const drawFirst = state.current === ME && state.phase === "draw";
    setMessage({ text: drawFirst ? t("drawBeforeLay") : t("playAfterDraw"), error: true });
    if (drawFirst) setNudgeDraw(Date.now());
    return true;
  };

  /** Seçili taşlarla (seçim sırasıyla) kelime koy. */
  const laySelected = () => {
    if (needDrawFirst()) return;
    const pattern = selectedTiles.map((x) => x.letter);
    resolveJokers(pattern, t("jokerWhich"), (jokerLetters) => {
      let j = 0;
      const word = pattern.map((p) => p ?? jokerLetters[j++]).join("");
      const same = sameLetterProblem(word, selectedTiles);
      if (same || !dict.has(word)) {
        setMessage({ text: same ? t(`err.${same}`, { word, max: 4 }) : t("err.notInDict", { word }), error: true });
        return;
      }
      const spec: WordSpec = { tileIds: selected.slice(), jokerLetters };
      void act(() => layWord(dict, state, spec), { type: "lay", spec }, t("wordLaid", { word }), "open");
    });
  };

  /** Istakadaki geçerli kelime gruplarını aç (ilk açılış) ya da yere koy (açtıktan sonra). */
  const layGroups = async () => {
    if (duel) {
      if (!canPlay) {
        setMessage({ text: t("hintOther", { name: state.players[state.current].name }), error: true });
        return;
      }
      if (!validGroups.length) {
        setMessage({ text: t("noValidGroups"), error: true });
        return;
      }
      const dspecs = validGroups.map((g) => ({ tileIds: g.ids, jokerLetters: g.jokerLetters }));
      await act(() => duelOpen(dict, state, dspecs), { type: "open", specs: dspecs }, t("duelOpenedOk", { n: groupTotal }), "open");
      return;
    }
    if (!me.opened && !canPlay) {
      if (needDrawFirst()) return;
    }
    if (me.opened && needDrawFirst()) return;
    if (!validGroups.length) {
      setMessage({ text: t("noValidGroups"), error: true });
      return;
    }
    const specs = validGroups.map((g) => ({ tileIds: g.ids, jokerLetters: g.jokerLetters }));
    if (!me.opened) {
      await act(() => openHand(dict, state, specs), { type: "open", specs }, t("openedOk"), "open");
      return;
    }
    if (remote) {
      for (const spec of specs) if (!(await act(() => state, { type: "lay", spec }, undefined, "open"))) break;
      return;
    }
    await act(() => specs.reduce((s, spec) => layWord(dict, s, spec), state), { type: "lay", spec: specs[0] }, t("wordLaid", { word: validGroups.map((g) => g.word).join(", ") }), "open");
  };

  const extendWith = (w: TableWord, side: "start" | "end", ids: number[]) => {
    if (needDrawFirst()) return;
    const tiles = ids.map((id) => tileById.get(id)).filter((x): x is Tile => !!x);
    const added = tiles.map((x) => x.letter);
    const base = w.tiles.map((x) => x.letter);
    const pattern = side === "start" ? [...added, ...base] : [...base, ...added];
    resolveJokers(pattern, t("jokerWhich"), (jokerLetters) =>
      void act(
        () => (duel ? duelExtend(dict, state, w.id, side, { tileIds: ids, jokerLetters }) : extendWord(dict, state, w.id, side, { tileIds: ids, jokerLetters })),
        { type: "extend", wordId: w.id, side, spec: { tileIds: ids, jokerLetters } },
        undefined,
        "drop",
      ),
    );
  };

  const discardId = (id: number) => {
    if (duel) {
      if (!canPlay) return setMessage({ text: t("hintOther", { name: state.players[state.current].name }), error: true });
      if (!state.drew) { setMessage({ text: t("err.duelDrawFirst"), error: true }); setNudgeDraw(Date.now()); return; }
      void act(() => duelDiscard(state, id), { type: "discard", tileId: id }, undefined, "discard");
      return;
    }
    if (needDrawFirst()) return;
    void act(() => discardTile(state, id), { type: "discard", tileId: id }, undefined, "discard");
  };

  /** Düello: At alanına dokunma: önce taş çekilmeli, sonra tek taş seçilip atılır. */
  const discardTapDuel = () => {
    if (!canPlay) return setMessage({ text: t("hintOther", { name: state.players[state.current].name }), error: true });
    if (!state.drew) { setMessage({ text: t("err.duelDrawFirst"), error: true }); setNudgeDraw(Date.now()); return; }
    discard();
  };
  const discard = () => {
    if (selected.length !== 1) {
      setMessage({ text: t("oneToDiscard"), error: true });
      return;
    }
    discardId(selected[0]);
  };

  /** Düello: işlek/açma yaptıysa sırayı bitirir; deste bittiyse pas (onay sorulur). */
  const duelEndOrPass = () => {
    if (!canPlay) {
      setMessage({ text: t("hintOther", { name: state.players[state.current].name }), error: true });
      return;
    }
    if (state.turnPlays) {
      void act(() => duelEndTurn(state), { type: "endTurn" }, undefined, "drop");
      return;
    }
    if (!confirm(t("duelPassAsk"))) return;
    void act(() => duelPass(state), { type: "pass" }, undefined, "drop");
  };
  const drawDeck = () => void act(() => (state.duel ? duelDraw(state) : drawFromDeck(state)), { type: "drawDeck" }, undefined, "drop");
  const drawTake = () => void act(() => (state.duel ? duelTake(state) : drawFromDiscard(state)), { type: "drawDiscard" }, undefined, "drop");

  // ---- Kelimeye harf eklenince genel toplam kısa bir süre parlar (yeni değer yerinde yazılır) ----
  const prevTotalsRef = useRef<Map<number, number> | null>(null);
  const [wordGain, setWordGain] = useState<Record<number, { n: number; key: number }>>({});
  useEffect(() => {
    const now = new Map(state.table.map((w) => [w.id, placedValue(w.tiles)]));
    const prev = prevTotalsRef.current;
    prevTotalsRef.current = now;
    if (!prev) return;
    const gains: Record<number, { n: number; key: number }> = {};
    now.forEach((v, id) => {
      const before = prev.get(id);
      if (before !== undefined && v > before) gains[id] = { n: v - before, key: Date.now() };
    });
    if (!Object.keys(gains).length) return;
    setWordGain((g) => ({ ...g, ...gains }));
    const ids = Object.keys(gains).map(Number);
    const timer = setTimeout(() => setWordGain((g) => {
      const next = { ...g };
      ids.forEach((id) => { if (next[id]?.key === gains[id].key) delete next[id]; });
      return next;
    }), 3500);
    return () => clearTimeout(timer);
  }, [state.table]);

  // ---- Oyundan çıkış (onaylı) ----
  const [quitAsk, setQuitAsk] = useState(false);
  const askQuit = () => (onSuspend ? onSuspend() : setQuitAsk(true));
  // Android geri tuşu oyunda: çıkış onayı (masa yoksa menüye)
  useEffect(() => {
    const onBack = () => (onLeave && !handOver ? askQuit() : onExit());
    window.addEventListener(BACK_EVENT, onBack);
    return () => window.removeEventListener(BACK_EVENT, onBack);
  });
  const [surrenderAsk, setSurrenderAsk] = useState(false);
  // Düello hamle süresi (36 saat): kalan süre her dakika güncellenir; dolarsa sırası gelen kaybeder
  // ---- Kelime anlamı: yerdeki kelimeye dokununca Vikisözlük'ten ----
  const [meaning, setMeaning] = useState<{ word: string; status: "loading" | "ok" | "none" | "error" | "same" | "run"; data?: Meaning } | null>(null);
  const meaningReq = useRef(0);
  const showMeaning = (word: string) => {
    if (suppressClickRef.current) return;
    const req = ++meaningReq.current;
    // Aynı harf per'i (III, JJJ…) sözlük kelimesi değildir: anlam aranmaz, kural açıklaması gösterilir
    if (dict.isSameLetter(word)) { setMeaning({ word, status: "same" }); return; }
    // Alfabe per'i (ABC, ABCÇ…) de sözlük kelimesi değildir
    if (dict.isAlphaRun(word)) { setMeaning({ word, status: "run" }); return; }
    setMeaning({ word, status: "loading" });
    lookupMeaning(word, state.lang)
      .then((data) => req === meaningReq.current && setMeaning({ word, status: data ? "ok" : "none", data: data ?? undefined }))
      .catch(() => req === meaningReq.current && setMeaning({ word, status: "error" }));
  };

  /**
   * TAŞ DİZ (Çayhane, Çarli, Fifty Cent): ıstakadaki taşlarla en çok puanlı kelimeleri (ve aynı harf
   * per'lerini) bulup yan yana dizer; kalan taşlar sağa dizilir. Yalnızca ıstakayı düzenler, hamle yapmaz.
   */
  // Her oyunda yalnızca bir kez (sayfa yenilense de hatırlanır)
  /** TAŞ DİZ (Çayhane ve Word 101 Masa 1) yalnızca 3 harfli kelimeleri dizer */
  const ARRANGE_LEN = 3;
  /** TAŞ DİZ olan masalar: Çayhane 25/50/100 (100 kullanıcının isteğiyle eklendi), Çarli (100/250/500) ve Fifty Cent (100/500/5000), arkadaş odaları dahil; ayrıca Pratik (çipsiz) masa */
  const ARRANGE_TABLES = /^(caylak(ozel)?(25|50)?|carli(ozel)?\d*|ozel2[ub]?(ozel)?)$/;
  /** En çok per sayısı: Word 101'de ve Pratik masada 3 (9 taş); Çayhane, Çarli ve Fifty Cent'te 2 (6 taş) ve
   *  önce per yapması zor sesli harfli kelimeler (I, İ, O, Ö, U, Ü), sonra A/E'li kelimeler (kullanıcının isteği, Aralık 2026) */
  const hardFirst = !duel && ARRANGE_TABLES.test(tableId ?? "");
  const ARRANGE_MAX_WORDS = hardFirst ? 2 : 3;
  const arrangeKey = `wordokey.arranged:${tableId ?? "off"}:${state.seed}:${state.handNo}`;
  const [arranged, setArranged] = useState(false);
  useEffect(() => {
    try { setArranged(localStorage.getItem(arrangeKey) === "1"); } catch { setArranged(false); }
  }, [arrangeKey]);
  const arrangeTiles = () => {
    if (arranged) {
      setMessage({ text: t("arrangeUsed"), error: true });
      return;
    }
    const min = state.minWord ?? 2;
    // TAŞ DİZ yalnızca 3 harfli kelimeleri dizer
    // Bütün taşlar dizilmesin: Word 101 Masa 1'de en çok 4 per (12 taş), Çayhane'de en çok 3 per (9 taş)
    const res = bestArrangement(dict, me.rack, ARRANGE_MAX_WORDS, { min: ARRANGE_LEN, max: ARRANGE_LEN }, hardFirst ? hardLettersFirst(me.rack) : undefined).filter((r) => [...r.word].length >= min);
    if (!res.length) {
      setMessage({ text: t("autoNone"), error: true });
      return;
    }
    const used = new Set(res.flatMap((r) => r.spec.tileIds));
    const rest = slots.filter((id): id is number => id !== null && !used.has(id));
    setSlots(arrangeWords(res.map((r) => r.spec.tileIds), rest));
    setArranged(true);
    try {
      // Eski oyunların kayıtları birikmesin: önceki TAŞ DİZ kayıtları silinir
      for (const k of Object.keys(localStorage)) if (k.startsWith("wordokey.arranged:")) localStorage.removeItem(k);
      localStorage.setItem(arrangeKey, "1");
    } catch { /* depolama kapalı: bu oturumda yine bir kez */ }
    // Jokerin seçilen harfini hatırla (ıstakada ve el açarken kullanılsın)
    const picks: Record<number, Letter[]> = {};
    for (const r of res) {
      const jokerId = r.spec.tileIds.find((id) => tileById.get(id)?.letter === null);
      if (jokerId !== undefined && r.spec.jokerLetters?.length) picks[jokerId] = r.spec.jokerLetters;
    }
    setJokerPick((p) => ({ ...p, ...picks }));
    setSelected([]);
    const total = res.reduce((n, r) => n + [...r.word].reduce((a, ch) => a + letterValue(ch), 0), 0);
    setMessage({ text: t("autoDone", { words: res.map((r) => r.word).join(", "), total }) });
    play("open");
  };

  /** Grup etiketine dokununca: jokerli grupta harf seçtir. */
  const chooseGroupJoker = (g: GroupInfo) => {
    if (g.options.length < 2) return;
    const tiles = g.ids.map((id) => tileById.get(id)!);
    const pattern = tiles.map((x) => x.letter);
    const jokerId = tiles.find((x) => x.letter === null)!.id;
    resolveJokers(pattern, t("jokerWhich"), (letters) => setJokerPick((p) => ({ ...p, [jokerId]: letters })));
  };

  // ---- Parmakla sürükleme ----
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const canDraw = state.duel ? myTurn && state.phase === "play" && !state.drew && !state.turnPlays && state.deck.length > 0 : myTurn && state.phase === "draw";
  // Yeşil parlama: soldakinin (düelloda rakibin) taşı işe yarıyorsa "Rakipten al" yeşil parlar.
  // İşe yarar: joker ya da ıstakadaki kelimelere en az 2 taş daha kazandıran harf (yeni kelime açar ya da kelimeyi büyütür).
  const [takeUseful, setTakeUseful] = useState(false);
  const rackKey = me.rack.map((x) => x.id).join(",");
  useEffect(() => {
    setTakeUseful(false);
    if (!canDraw || !discardTop || tutorial) return;
    if (discardTop.letter === null) { setTakeUseful(true); return; }
    const id = window.setTimeout(() => {
      const used = (r: typeof me.rack) => bestArrangement(dict, r).reduce((n, w) => n + w.spec.tileIds.length, 0);
      setTakeUseful(used([...me.rack, discardTop]) - used(me.rack) >= 2);
    }, 30);
    return () => window.clearTimeout(id);
  }, [canDraw, discardTop?.id, rackKey, dict, tutorial]); // eslint-disable-line react-hooks/exhaustive-deps

  const targetAt = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y)?.closest("[data-drop]") as HTMLElement | null;
    return el?.dataset.drop ?? null;
  };

  /**
   * Bırakma hedefi, parmağın değil sürüklenen taşın (parmağın üstünde görünen)
   * ortasına göre bulunur: oyuncu taşı nereye götürdüğünü görür, oraya düşer.
   * Istakanın içinde ya da kenarındaysa en yakın yuvaya oturur (iki kat arası,
   * raf dudağı gibi boşluklar da yuva sayılır).
   */
  const resolveTarget = (fx: number, fy: number): string | null => {
    const ghost = document.querySelector(".drag-ghost .tile, .drag-ghost .tile-back");
    let px = fx;
    let py = fy;
    if (ghost) {
      const g = ghost.getBoundingClientRect();
      // Taşın ortası parmağa göre sabit uzaklıkta durur (bir önceki konumdan ölçülür)
      const prev = dragRef.current;
      if (prev) {
        px = fx + (g.left + g.width / 2 - prev.x);
        py = fy + (g.top + g.height / 2 - prev.y);
      }
    }
    let t = targetAt(px, py);
    if (!t || t === "rack" || !t.startsWith("slot:")) {
      const rack = document.querySelector(".okey-rack")?.getBoundingClientRect();
      const pad = 24;
      if (rack && px >= rack.left - pad && px <= rack.right + pad && py >= rack.top - pad && py <= rack.bottom + pad && (!t || t === "rack")) {
        let best: string | null = null;
        let bestD = Infinity;
        document.querySelectorAll<HTMLElement>(".okey-rack .rack-slot").forEach((el) => {
          const r = el.getBoundingClientRect();
          const dx = Math.max(r.left - px, 0, px - r.right);
          const dy = Math.max(r.top - py, 0, py - r.bottom);
          const dist = dx * dx + dy * dy * 1.5;
          if (dist < bestD) {
            bestD = dist;
            best = el.dataset.drop ?? null;
          }
        });
        if (best) t = best;
      }
    }
    return t ?? targetAt(fx, fy);
  };

  // Sürükleme pencere düzeyinde izlenir (pointer capture kullanılmaz; böylece
  // taşa normal dokunma/tıklama seçme olarak çalışmaya devam eder).
  const startDrag = (e: React.PointerEvent, kind: DragState["kind"], ids: number[]) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragRef.current = { kind, ids, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, active: false, target: null };
    const move = (ev: PointerEvent) => moveDrag(ev);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      // Dokunma (sürüklemeden): taşı seç. Tarayıcının "click" olayına güvenilmez;
      // bir sürüklemeden sonraki ilk dokunuşta bazı tarayıcılar click üretmiyor.
      const d = dragRef.current;
      if (d && !d.active) {
        dragRef.current = null;
        suppressClickRef.current = true;
        setTimeout(() => (suppressClickRef.current = false), 450);
        if (d.kind === "tile") toggleRef.current(d.ids[0]);
        else if (canDrawRef.current) (d.kind === "deck" ? drawDeckRef.current : drawTakeRef.current)();
        return;
      }
      endDrag();
    };
    const cancel = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      dragRef.current = null;
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };

  const moveDrag = (e: { clientX: number; clientY: number; preventDefault?: () => void }) => {
    const d = dragRef.current;
    if (!d) return;
    const dist = Math.hypot(e.clientX - d.sx, e.clientY - d.sy);
    if (!d.active && dist < 8) return;
    if (!d.active) {
      d.active = true;
      // Seçili bir taş sürükleniyorsa tüm seçim birlikte taşınır (işleme için)
      d.origin = d.ids[0];
      if (d.kind === "tile" && selectedRef.current.includes(d.ids[0]) && selectedRef.current.length > 1) d.ids = selectedRef.current.slice();
      play("pick");
    }
    d.target = resolveTarget(e.clientX, e.clientY);
    d.x = e.clientX;
    d.y = e.clientY;
    setDrag({ ...d });
  };

  const endDrag = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d || !d.active) return;
    suppressClickRef.current = true;
    setTimeout(() => (suppressClickRef.current = false), 80);
    const target = d.target ?? "";
    if (d.kind === "deck" || d.kind === "take") {
      if (!canDrawRef.current) return;
      if (target.startsWith("slot:")) preferredSlotRef.current = Number(target.slice(5));
      if (target.startsWith("slot:") || target === "rack") (d.kind === "deck" ? drawDeckRef.current : drawTakeRef.current)();
      return;
    }
    // Istakadan taş
    if (target.startsWith("slot:")) {
      const to = Number(target.slice(5));
      if (d.ids.length === 1) {
        setSlots((sl) => moveTile(sl, d.ids[0], to));
        play("drop");
        return;
      }
      // Seçili per bütün olarak taşınır (ıstakadaki sırasıyla); sığmazsa yalnızca tutulan taş
      setSlots((sl) => {
        const ordered = sl.filter((x): x is number => x !== null && d.ids.includes(x));
        const grabbed = d.origin ?? d.ids[0];
        const start = to - Math.max(0, ordered.indexOf(grabbed));
        return moveGroup(sl, ordered, start) ?? moveTile(sl, grabbed, to);
      });
      play("drop");
      return;
    }
    dropActionRef.current(target, d.ids);
  };

  // Pencere dinleyicileri eski kapanışları tutmasın diye güncel değerler ref'te
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const canDrawRef = useRef(canDraw);
  canDrawRef.current = canDraw;
  const drawDeckRef = useRef(drawDeck);
  drawDeckRef.current = drawDeck;
  const drawTakeRef = useRef(drawTake);
  drawTakeRef.current = drawTake;
  const dropActionRef = useRef((_target: string, _ids: number[]) => {});
  dropActionRef.current = (target: string, ids: number[]) => {
    if (target === "discard") {
      if (ids.length === 1) discardId(ids[0]);
      else setMessage({ text: t("oneToDiscard"), error: true });
      return;
    }
    if (target.startsWith("extend:")) {
      const [, wid, side] = target.split(":");
      const w = state.table.find((x) => x.id === Number(wid));
      if (w) extendWith(w, side as "start" | "end", ids);
    }
  };

  const tileHandlers = (id: number) => ({
    onPointerDown: (e: React.PointerEvent) => startDrag(e, "tile", [id]),
  });

  // Rakipler: sol (taşını aldığınız), karşı, sağ
  // İki kişilik masada rakip karşıda oturur; sol ve sağ koltuk yoktur
  const duo = state.players.length === 2;
  const seatLabel = (i: number) => t(duo || i === 2 ? "seat_across" : i === 3 ? "seat_left" : "seat_right");

  let hint = "";
  // Düello: deste bitti; elindeki taşlarla hamle kalmadıysa Pas'a basması söylenir (iki pas: oyun biter)
  const duelDeckOut = !!duel && !state.deck.length && !state.drew && !state.turnPlays && state.phase === "play";
  const duelNoMove = useMemo(
    () => duelDeckOut && canPlay && !duelHasMove(dict, state, ME),
    [duelDeckOut, canPlay, dict, state], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (duel) hint = canPlay ? (duelDeckOut ? (duelNoMove ? t("duelHintNoMove") : t("duelHintDeckOut")) : state.duelV === 2 && !state.drew && !state.turnPlays ? t("duelHintDraw") : state.duelV === 2 && state.drew && !state.turnPlays ? (!me.opened && duelNeedOf(state) ? t("duelHintOpen", { need: duelNeedOf(state) }) : t("duelHintMine")) : state.drew ? t("duelHintDrew") : state.turnPlays ? t("duelHintAfter") : !me.opened && duelNeedOf(state) ? t("duelHintOpen", { need: duelNeedOf(state) }) : t("duelHintMine")) : active ? t("hintOther", { name: state.players[state.current].name }) : "";
  else if (state.phase === "draw" && state.current === ME) hint = t("hintDraw");
  else if (canPlay) hint = me.opened ? t("hintPlayOpened") : openNeedOf(state) ? t("hintPlayClosed", { n: openNeedOf(state) }) : t("hintPlayClosedAny");
  else if (state.phase === "draw" || state.phase === "play") hint = t("hintOther", { name: state.players[state.current].name });

  const myTotal = totals(state);
  const result = state.lastResult;
  const handOver = state.phase === "handOver" || state.phase === "gameOver";
  const colorNow = COLOR_WIN_ENABLED && me.opened ? colorWinOf(me) : null;
  const dragTiles = drag?.active ? (drag.kind === "tile" ? drag.ids.map((id) => tileById.get(id)).filter((x): x is Tile => !!x) : []) : [];
  const draggingTile = !!drag?.active && drag.kind === "tile";
  const showExtendZones = draggingTile && canPlay && (duel ? duelCanExtend(state, ME) : me.opened);

  const renderOpp = (i: number, compact = false) => {
    const p = state.players[i];
    const top = state.discards[i][state.discards[i].length - 1];
    return (
      <div key={i} className={`opp ${compact ? "opp-compact" : ""} ${state.current === i && !handOver ? "active" : ""} ${timerStyle(i) ? "timed" : ""}`}
        style={timerStyle(i)}>
        {bubbleFor(i)}
        <div className="opp-name">
          <Avatar name={p.name} seat={i} size="sm" rate={rates[i]} onClick={() => setProfileSeat(i)} />{" "}
          {playerMenu?.available(i) ? (
            <button type="button" className="name-btn" onClick={() => setProfileSeat(i)}
              aria-label={t("profileOf", { name: p.name })}>
              {p.name} {playerMenu.isMuted(i) && <span aria-label={t("mutedTag")}>🔇</span>}{playerMenu.isBlocked?.(i) && <span aria-label={t("blockedTag")}>🚫</span>}
            </button>
          ) : (
            <button type="button" className="name-btn" onClick={() => setProfileSeat(i)}>{p.name}</button>
          )}{" "}
          <span className="muted">({seatLabel(i)})</span>
        </div>
        <div className="opp-info">
          <span className="badge">{t("tilesN", { n: p.rack.length })}</span>
          {p.opened && <span className="badge ok">{t("openedBadge")}</span>}
          <span className="muted small">{t("pointsN", { n: myTotal[i] + (handOver ? 0 : p.points ?? 0) })}</span>
          {compact && top && <TileView tile={top} size="sm" />}
        </div>
        {!compact && i !== 3 && (
          <div className="opp-discard">{top ? <TileView tile={top} size="sm" /> : <span className="slot" />}</div>
        )}
      </div>
    );
  };

  return (
    <div className={`game okey ${duo ? "duo" : "quad"} ${draggingTile ? "dragging" : ""}`}>
      {tutorial && <Tutorial onDone={() => { setTutorial(false); setTimer({ key: turnKey, at: Date.now() + turnSeconds * 1000 }); }} />}
      {shower && <ChipShower target={winKumbara ? ".win-target .kumbara-icon" : ".win-target"} onDone={() => setShower(false)} />}
      {idleWarn && (
        <div className="idle-warn" role="alert">
          <b>⚠️ {t("idleWarnTitle")}</b>
          <span>{t("idleWarnText", { n: idleStreak })}</span>
          <button type="button" className="primary" onClick={() => setIdleSeen(idleStreak)}>{t("idleWarnOk")}</button>
        </div>
      )}
      <header className="topbar">
        {/* Menü bağlantısı yalnızca "Oyundan çık" yokken (el bittiğinde, izlerken) */}
        {!(onLeave && !handOver) && <button type="button" className="link" onClick={onExit}>{t("menu")}</button>}
        <div className="title" ref={titleRef}>
          <span className="title-name">{tableId?.startsWith("caylak") && <span className="title-ico"><TeaGlass size="1.25em" /></span>}{tableId?.startsWith("usta") && <><TopHatIcon size="1.2em" />{" "}</>}{state.duel && <span className="title-ico"><W101Icon /></span>}{shownName ?? <>🎓 {t("practice")}</>} {state.totalHands > 1 && <span className="muted">· {t("handOf", { n: state.handNo, total: state.totalHands })}</span>}</span>
          {/* Oyuncunun kumbarası: masa adının sağında, ayrı kutuda (Uzay gibi) */}
          {tableName && <span className="table-kumbara tier-kumbara" style={kumbaraBorder(myRate().rate)} aria-label={`${t("kumbara")} ${formatChips(w.balance)}`}><KumbaraIcon size="1.45em" /><b>{formatChips(w.balance)}</b></span>}
          {/* Word 101 Masa 1: TAŞ DİZ kumbaranın yanında (Masa 2'de yok) */}
          {/* Word 101 Masa 1: "101 PUAN AÇAR" üst çubukta, kumbaranın yanında (TAŞ DİZ ıstakanın solunda) */}
          {duel && duelArrange && !!duelNeedOf(state) && !me.opened && !handOver && (
            <span className="top-need" aria-label={t("openNeedShort", { need: openNeedOf(state) })}>
              <b>{openNeedOf(state)}</b>
              <span><small>{t("pointsWord")}</small><small>{t("opensWord")}</small></span>
            </span>
          )}
        </div>
        <div className="topbar-center">
          {onShop && (
            <button type="button" className="buy-btn" onClick={onShop}>
              <CartIcon />
              {t("buyChips")}
            </button>
          )}
          {/* Karşıdaki oyuncu: üst çubukta, Satın al'ın sağında */}
          <div className="topbar-opp">{renderOpp(duo ? 1 : 2, true)}</div>
        </div>
        <div className="topbar-actions">
          {/* Sosyete: sesli sohbet (oyuncular mikrofonu açınca konuşulur) */}
          {voice && <VoiceButton voice={voice} onNote={(text, error) => setMessage({ text, error })} />}
          {/* Sarı mesaj düğmesi: bütün masalarda aynı (Sosyete ve Fifty Cent'te serbest yazı, diğerlerinde hazır mesaj ve emoji) */}
          <button type="button" className={`chat-btn chat-room-btn ${chatOpen ? "on" : ""}`} onClick={() => setChatOpen((v) => !v)}
            aria-label={t("chatOpen")} aria-expanded={chatOpen}>💬<span className="chat-room-label"> {t("chatNow")}</span></button>
          {onLeave && !handOver && (
            <button type="button" className="scores-btn surrender-btn" onClick={() => setSurrenderAsk(true)} title={t("surrender")}>🏳️<span className="scores-label">{t("surrender")}</span></button>
          )}
          <button type="button" className="scores-btn" onClick={() => setShowScores(true)} title={t("scores")}>📊<span className="scores-label">{t("scores")}</span></button>
          {/* Oyundan çık: ana menüdeki Kapat gibi en sağ köşede (bütün salonlarda) */}
          {onLeave && !handOver && (
            <button type="button" className="quit-btn exit-square" onClick={askQuit} aria-label={t("exitShort")} title={t("exitShort")}><ExitIcon /></button>
          )}
        </div>
      </header>
      {feedPlayer && <FeedModal player={feedPlayer} start="all" onClose={() => setFeedPlayer(null)} />}
      {profileSeat !== null && (
        <SeatStatsModal loadGifts={playerMenu?.loadGifts && playerMenu.available(profileSeat) ? () => playerMenu.loadGifts!(profileSeat) : undefined} state={state} seat={profileSeat} rate={rates[profileSeat]} chipsWon={chipsTotals[profileSeat]} onClose={() => setProfileSeat(null)}
          following={playerMenu?.isFollowing?.(profileSeat)}
          onFollow={playerMenu?.toggleFollow && playerMenu.available(profileSeat) ? () => {
            const name = state.players[profileSeat].name;
            if (playerMenu.isFollowing?.(profileSeat) && !confirm(t("feedUnfollowAsk", { name }))) return;
            playerMenu.toggleFollow!(profileSeat).then(
              (on) => setMessage({ text: on ? t("feedFollowDone", { name }) : t("feedUnfollowDone", { name }) }),
              (e) => setMessage({ text: errorText(e), error: true }),
            );
          } : undefined}
          onFeed={(() => { const a = playerMenu?.available(profileSeat) ? playerMenu.feedAuthor?.(profileSeat) : null; return a ? () => setFeedPlayer(a) : undefined; })()}
          onGift={canGift(profileSeat) ? () => setGiftSeat(profileSeat) : undefined}
          actions={playerMenu && playerMenu.available(profileSeat) ? (() => {
            const i = profileSeat;
            const name = state.players[i].name;
            const blocked = !!playerMenu.isBlocked?.(i);
            return [
              { key: "mute", label: playerMenu.isMuted(i) ? `🔈 ${t("unmute")}` : `🔇 ${t("mute")}`, onClick: () => playerMenu.toggleMute(i) },
              { key: "report", label: `⚠️ ${t("report")}`, onClick: () => {
                if (!confirm(t("reportConfirm", { name }))) return;
                playerMenu.report(i).then(() => setMessage({ text: t("reported") }), (e) => setMessage({ text: errorText(e), error: true }));
              } },
              ...(playerMenu.toggleBlock ? [{ key: "block", danger: !blocked, label: blocked ? `✅ ${t("unblock")}` : `🚫 ${t("block")}`, onClick: () => {
                if (!blocked && !confirm(t("blockConfirm", { name }))) return;
                playerMenu.toggleBlock!(i).then(() => setMessage({ text: t(blocked ? "unblocked" : "blockedDone", { name }) }), (e) => setMessage({ text: errorText(e), error: true }));
              } }] : []),
            ];
          })() : undefined} />
      )}
      {giftSeat !== null && (
        <GiftSendModal toName={state.players[giftSeat].name} onSend={(g) => giftTo(giftSeat, g)} onClose={() => setGiftSeat(null)} />
      )}

      <div className="board">
        <aside className="side side-left">
          {!duo && renderOpp(3)}
          {/* Soldaki (düelloda rakibin) attığı taş: dokun ya da ıstakaya sürükle */}
          <button type="button" className={`take ${nudgeDraw && discardTop ? "nudge" : ""}${takeUseful && canDraw && discardTop ? " helpful" : ""}`} disabled={!(canDraw && discardTop)}
            onClick={() => !suppressClickRef.current && drawTake()}
            onPointerDown={(e) => canDraw && discardTop && startDrag(e, "take", [])}
            aria-label={duel ? t("duelTakeOpp") : t("takeLeft")}>
            {discardTop ? <TileView tile={discardTop} /> : <span className="slot slot-lg" />}
            <span className="small">{duel ? t("duelTakeOpp") : t("takeLeft")}</span>
          </button>
        </aside>

        <main className="felt">
          {/* Kullanıcının isteğiyle masanın üstündeki sürekli yönerge satırı ("Sıra sizde…") kaldırıldı: yer açılan
              kelimeler o alanı da kullanır. Yalnızca uyarı ve bilgi mesajları masanın üstünde kısa süre belirir
              (Word 101'de deste bitince yapılacak hamle notu da). */}
          {(message || (duelDeckOut && canPlay)) && (
            <div className={`hint felt-toast ${message?.error ? "error" : ""}${!message && duelDeckOut && canPlay ? " wrap" : ""}`} role="status">{message?.text ?? hint}</div>
          )}
          <section className="table" aria-label={t("tableAria")}>
            {state.table.length === 0 && <div className="empty">{t("noWordsYet")}</div>}
            {state.table.map((w) => {
              const canExtend = canPlay && (duel ? duelCanExtend(state, ME) : me.opened) && selected.length > 0 && !draggingTile;
              return (
                <div key={w.id} className={`word owner-${w.owner}`}>
                  <div className="word-row">
                  {showExtendZones && (
                    <span className={`word-drop ${drag?.target === `extend:${w.id}:start` ? "over" : ""}`} data-drop={`extend:${w.id}:start`}>+</span>
                  )}
                  {canExtend && (
                    <button type="button" className="plus" onClick={() => extendWith(w, "start", selected.slice())} aria-label={t("addStart")}>+</button>
                  )}
                  <div className="word-tiles" role="button" tabIndex={0} title={t("tapForMeaning")}
                    onClick={() => showMeaning(wordString(w.tiles))}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && showMeaning(wordString(w.tiles))}>
                    {w.tiles.map((pt) => (
                      <TileView key={pt.tile.id} tile={pt.tile} as={pt.letter} size="sm" />
                    ))}
                  </div>
                  {canExtend && (
                    <button type="button" className="plus" onClick={() => extendWith(w, "end", selected.slice())} aria-label={t("addEnd")}>+</button>
                  )}
                  {showExtendZones && (
                    <span className={`word-drop ${drag?.target === `extend:${w.id}:end` ? "over" : ""}`} data-drop={`extend:${w.id}:end`}>+</span>
                  )}
                  </div>
                  <div className="word-foot">
                    <span className="word-owner">{state.players[w.owner].name} <span className="word-info" aria-hidden>📖</span></span>
                    <span className={`word-total ${wordGain[w.id] ? "gained" : ""}`} key={wordGain[w.id]?.key ?? 0}>
                      {t("wordTotal", { n: placedValue(w.tiles) })}
                    </span>
                  </div>
                </div>
              );
            })}
          </section>
          {/* Deste: masanın içinde, sağ alt köşede (sağ taraf boş kalmasın; At kutusu büyür) */}
          <button type="button" className={`deck felt-deck ${nudgeDraw ? "nudge" : ""}`} disabled={!canDraw}
            onClick={() => !suppressClickRef.current && drawDeck()}
            onPointerDown={(e) => canDraw && startDrag(e, "deck", [])}
            aria-label={t("drawDeck")}>
            <span className="deck-stack" aria-hidden><span className="deck-count">{state.deck.length}</span></span>
            {/* Her masada: DESTE, altında ÇEK */}
            <span className="deck-words">
              <span className={`deck-word ${t("duelDeck").length > 5 ? "long" : ""}`}>{t("duelDeck")}</span>
              <span className={`deck-word deck-sub ${t("drawShort").length > 5 ? "long" : ""}`}>{t("drawShort")}</span>
            </span>
          </button>
          <div className="felt-bottom">
            {colorNow && <div className="color-hint">{t("colorPath", { color: t(`color_${colorNow}`) })}</div>}
          </div>
          {chatOpen && (
            <section className="chat-panel" aria-label={t("chat")}>
              {onChatEnabled && (
                <button type="button" className={`chat-bubbles-toggle ${chatEnabled ? "on" : "off"}`} aria-pressed={chatEnabled}
                  onClick={() => onChatEnabled(!chatEnabled)}>
                  {chatEnabled ? "💬" : "🔕"} {t(chatEnabled ? "toggleOn" : "toggleOff", { name: t("chatSetting") })}
                </button>
              )}
              <div className="chat-emojis">
                {EMOJIS.map((e) => (
                  <button type="button" key={e} onClick={() => sendChat("emoji", e)}>{e}</button>
                ))}
              </div>
              <div className="chat-msgs">
                {/* Masaya selam (yalnızca bu masanınki) en başta, ardından genel hazır mesajlar */}
                {[...(helloFor(tableId) ? [helloFor(tableId)!] : []), ...CHAT_MESSAGES.filter((m) => !HELLO_MESSAGES.includes(m))].map((m) => (
                  <button type="button" key={m} className={HELLO_MESSAGES.includes(m) ? "chat-hello" : undefined} onClick={() => sendChat("msg", m)}>{t(`chat_${m}`)}{HELLO_MESSAGES.includes(m) && <> <HelloFace /></>}</button>
                ))}
              </div>
              {chatRoom && (
                <>
                  {textHistory.length > 0 && (
                    <ul className="chat-history">
                      {textHistory.map((e) => (
                        <li key={`${e.at}-${e.seat}`} className={e.to !== undefined ? "priv" : undefined}
                          onClick={e.to !== undefined && e.seat !== ME ? () => setChatTo(e.seat) : undefined}>
                          {e.to !== undefined ? <b>🔒 {state.players[e.seat]?.name} → {state.players[e.to]?.name}:</b> : <b>{state.players[e.seat]?.name}:</b>} {e.text}
                        </li>
                      ))}
                    </ul>
                  )}
                  {/* Kime: ortaya (herkes görür) ya da tek oyuncuya özel (yalnızca o görür) */}
                  {whisperSeats.length > 0 && (
                    <div className="chat-to" role="radiogroup" aria-label={t("chatTo")}>
                      <span className="chat-to-label">{t("chatTo")}</span>
                      <button type="button" role="radio" aria-checked={chatTarget === null} className={chatTarget === null ? "on" : ""} onClick={() => setChatTo(null)}>🌐 {t("chatToAll")}</button>
                      {whisperSeats.map((i) => (
                        <button type="button" role="radio" key={i} aria-checked={chatTarget === i} className={`priv ${chatTarget === i ? "on" : ""}`} onClick={() => setChatTo(i)}>🔒 {state.players[i]?.name}</button>
                      ))}
                    </div>
                  )}
                  <form className={`chat-input ${chatTarget !== null ? "priv" : ""}`} onSubmit={(e) => { e.preventDefault(); void sendText(); }}>
                    <input value={draft} maxLength={MAX_TEXT} onChange={(e) => setDraft(e.target.value)}
                      placeholder={chatTarget !== null ? t("textPlaceholderTo", { name: state.players[chatTarget]?.name ?? "" }) : t("textPlaceholder")}
                      aria-label={t("textPlaceholder")} enterKeyHint="send" />
                    <button type="submit" className="primary" disabled={!draft.trim()}>{t("send")}</button>
                  </form>
                  {chatNote && <div className="chat-note" role="alert">{chatNote}</div>}
                  <p className="chat-logged">🗂️ {t("chatLogged")}</p>
                </>
              )}
            </section>
          )}
        </main>

        {/* Sağdaki oyuncu (attığınız taş ıstakanın yanındaki kutuda görünür) */}
        <aside className="side side-right">
          {!duo && renderOpp(1, true)}
          {/* Ayşe'nin altında: At (deste masanın sağ alt köşesinde; Eli Aç ıstakanın yanında) */}
          <div className="side-controls">

            {/* Düello: taş çektiyse (ya da çekebilecekken) At; çekmeden işlek/açma yaptıysa Bitir; deste bittiyse Pas */}
            {duel && (state.turnPlays && !state.drew || !state.drew && !state.deck.length) ? (
              <button type="button" className={`rack-discard duel-swap ${canPlay ? "ready" : ""}${canPlay && duelNoMove ? " pass-now" : ""}`} disabled={!canPlay} onClick={duelEndOrPass}>
                <span className="rack-discard-arrow" aria-hidden>{state.turnPlays ? "✅" : "⏭"}</span>
                <span className="rack-discard-word">{state.turnPlays ? t("duelEndTurn") : t("duelPass")}</span>
              </button>
            ) : (
            <div className={`rack-discard ${(duel ? state.drew : draggingTile) && canPlay ? "ready" : ""} ${drag?.target === "discard" ? "over" : ""}`} data-drop="discard"
              aria-label={t("yourDiscard")} onClick={() => (duel ? discardTapDuel() : canPlay && selected.length === 1 && discard())}>
              {state.discards[ME].length ? (
                <TileView tile={state.discards[ME][state.discards[ME].length - 1]} />
              ) : (
                <span className="rack-discard-arrow" aria-hidden>➜</span>
              )}
              <span className="rack-discard-word">{t("discardShort")}</span>
            </div>
            )}
          </div>
        </aside>
      </div>

      <div className="rack-area">
        <div className="rack-groups" aria-live="polite">
          {groups.filter((g) => g.ids.length >= 2 && (g.valid || g.ids.length <= 8)).map((g) => (
            <button type="button" key={g.slots[0]} className={`group-chip ${g.valid ? "ok" : "bad"} ${g.options.length > 1 ? "has-joker" : ""}`}
              onClick={() => chooseGroupJoker(g)} disabled={g.options.length < 2}>
              {g.word ?? "…"} {g.valid ? `· ${g.value}` : "✗"}{g.options.length > 1 ? " ★" : ""}
            </button>
          ))}
        </div>
        <div className="rack-row">
          <section className={`rack okey-rack ${myTurn ? "my-turn" : ""} ${timerStyle(ME) ? "timed" : ""} ${dealing ? "dealing" : ""}`} aria-label={t("rackAria")}
            style={timerStyle(ME)} data-drop="rack">
            {bubbleFor(ME)}
            {(duel ? !!duelNeedOf(state) && !duelArrange : openNeedOf(state) > 0) && !me.opened && !handOver && (
              <span className="rack-need" aria-label={t("openNeedShort", { need: openNeedOf(state) })}>
                <b>{openNeedOf(state)}</b>
                <small>{t("pointsWord")}</small>
                <small>{t("opensWord")}</small>
              </span>
            )}
            {/* Solda: TAŞ DİZ düğmesi Çayhane 25, 50 ve 100'de, Çarli'de, Fifty Cent'te ve Word 101 Masa 1'in 100'lük masasında (Sosyete ve Masa 2'de yok) */}
            {(duel ? duelArrange : !openNeedOf(state) && (ARRANGE_TABLES.test(tableId ?? "") || (!tableId && !remote))) && !handOver && (
              <button type="button" className={`rack-arrange ${arranged ? "used" : ""}`} onClick={arrangeTiles} disabled={arranged}
                aria-label={t(arranged ? "arrangeUsed" : "arrangeTilesAria")} title={t(arranged ? "arrangeUsed" : "arrangeTilesAria")}>
                <span>{t("arrangeTop")}</span>
                <span>{t("arrangeBottom")}</span>
              </button>
            )}
            {/* Sağda: yere açtığı ve işlediği kelimelerden topladığı puan */}
            <span className={`rack-score ${!me.opened && groupTotal > 0 ? "live" : ""}`} aria-label={t("myTableScore", { n: liveScore })}>
              <small>{t("totalWord")}</small>
              <b key={liveScore}>{liveScore}</b>
              <small>{t("pointsWord")}</small>
            </span>
            {timerStyle(ME) && (
              <span className={`timer-badge ${secondsLeft <= WARN_SECONDS ? "urgent" : ""}`} style={{ background: timerColor }} role="timer" aria-label={t("timeLeft", { n: secondsLeft })}>
                ⏱ {shortLeft(secondsLeft)}
              </span>
            )}
            {slots.map((id, i) => {
              const tile = id !== null ? tileById.get(id) : undefined;
              const idx = id !== null ? selected.indexOf(id) : -1;
              const isDragged = !!drag?.active && drag.kind === "tile" && id !== null && drag.ids.includes(id);
              // İki joker aynı grupta olabilir: her joker, gruptaki sırasına göre kendi harfini gösterir
              let jokerAs: Letter | undefined;
              if (tile && tile.letter === null) {
                const g = groups.find((x) => x.ids.includes(tile.id));
                if (g) {
                  const jokersInGroup = g.ids.filter((x) => tileById.get(x)?.letter === null);
                  jokerAs = g.jokerLetters[jokersInGroup.indexOf(tile.id)];
                }
              }
              const inSel = !!selectedGroup && selectedGroup.slots.includes(i);
              // Geçerli per (sözlükte olan kelime): yeşil çerçeve; seçili per: sarı çerçeve
              const okGroup = !inSel ? validGroups.find((g) => g.slots.includes(i)) : undefined;
              const fg = inSel ? selectedGroup! : okGroup;
              const frame = fg
                ? `${inSel ? "grp-sel" : "grp-sel grp-ok"} ${fg.slots[0] === i ? "grp-start" : ""} ${fg.slots[fg.slots.length - 1] === i ? "grp-end" : ""}`
                : "";
              return (
                <div key={i} className={`rack-slot ${i % RACK_COLS === 0 ? "edge-l" : i % RACK_COLS === RACK_COLS - 1 ? "edge-r" : ""} ${frame} ${drag?.target === `slot:${i}` ? "over" : ""}`} data-drop={`slot:${i}`}>
                  {tile && (
                    <div className={`rack-tile ${isDragged ? "ghosted" : ""}`} {...tileHandlers(tile.id)} style={dealing ? dealStyle(slots.slice(0, i).filter((x) => x !== null).length) : undefined}>
                      <TileView tile={tile} as={jokerAs} selected={idx >= 0} order={idx >= 0 && selected.length > 1 && !selectedGroup ? idx + 1 : undefined}
                        onClick={() => !suppressClickRef.current && toggle(tile.id)} />
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          <div className="rack-actions">
            {duel ? (
              <button type="button" className="primary duel-open" disabled={!canPlay || !validGroups.length} onClick={() => void layGroups()}>
                <span className="open-title">{t("duelOpen")}{groupTotal > 0 ? ` · ${groupTotal}` : ""}</span>
                {validGroups.length > 0 && (
                  <span className="open-words">
                    {validGroups.map((g) => <span key={g.ids.join("-")} className="open-word">{g.word}<small>{g.value}</small></span>)}
                  </span>
                )}
              </button>
            ) : <>
            {!me.opened && !handOver && (
              <span className="group-total actions-total">
                {groupTotal > 0 && (openNeedOf(state) ? `${groupTotal} / ${openNeedOf(state)}` : `${groupTotal}`)}
              </span>
            )}
            {me.opened && selected.length >= 2 ? (
              <button type="button" className="primary" onClick={laySelected}>{t("openHandNeed")}</button>
            ) : (
              <button type="button" className="primary" disabled={me.opened || !openNeedOf(state) ? !validGroups.length : groupTotal < openNeedOf(state)}
                onClick={() => void layGroups()}>
                <span className="open-title">{me.opened ? t("openHandNeed") : t(groupTotal > 0 && openNeedOf(state) ? "openHand" : "openHandNeed", { total: groupTotal, need: openNeedOf(state) })}</span>
                {validGroups.length > 0 && (
                  <span className="open-words">
                    {validGroups.map((g) => <span key={g.ids.join("-")} className="open-word">{g.word}<small>{g.value}</small></span>)}
                  </span>
                )}
              </button>
            )}
            </>}
          </div>
        </div>
      </div>

      {/* Sürüklenen taş parmağın hemen üstünde görünür */}
      {drag?.active && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden>
          {drag.kind === "tile" ? dragTiles.map((x) => <TileView key={x.id} tile={x} />) : <span className="tile tile-back" />}
        </div>
      )}

      {surrenderAsk && onLeave && (
        <div className="modal-bg" onClick={() => setSurrenderAsk(false)}>
          <div className="modal quit-modal" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label={t("surrenderTitle")}>
            <h3>🏳️ {t("surrenderTitle")}</h3>
            <p>{remote ? t("surrenderOnline") : duel ? t("surrenderDuel") : t("surrenderChip")}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setSurrenderAsk(false); onLeave(); }}>🏳️ {t("surrenderYes")}</button>
              <button type="button" onClick={() => setSurrenderAsk(false)}>{t("cancel")}</button>
            </div>
          </div>
        </div>
      )}

      {quitAsk && onLeave && (
        <div className="modal-bg" onClick={() => setQuitAsk(false)}>
          <div className="modal quit-modal" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label={t("quitTitle")}>
            <h3>🚪 {t("quitTitle")}</h3>
            <p>{remote ? t("leaveConfirm") : t("quitChip")}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setQuitAsk(false); onLeave(); }}>{t("quitYes")}</button>
              <button type="button" onClick={() => setQuitAsk(false)}>{t("cancel")}</button>
            </div>
          </div>
        </div>
      )}

      {meaning && (
        <div className="modal-bg" onClick={() => setMeaning(null)}>
          <div className="modal meaning" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={meaning.word}>
            <h3>📖 {meaning.word}</h3>
            {meaning.status === "loading" && <p className="muted">{t("meaningLoading")}</p>}
            {meaning.status === "none" && <p className="muted">{t("meaningNone")}</p>}
            {meaning.status === "same" && <p className="muted">{t("meaningSame", { n: [...meaning.word].length })}</p>}
            {meaning.status === "run" && <p className="muted">{t("meaningRun", { n: [...meaning.word].length })}</p>}
            {meaning.status === "error" && <p className="error">{t("meaningError")}</p>}
            {meaning.status === "ok" && meaning.data && (
              <>
                <ol className="senses">
                  {meaning.data.senses.map((x, i) => <li key={i}>{x}</li>)}
                </ol>
                <a className="meaning-src" href={meaning.data.url} target="_blank" rel="noopener noreferrer">{t("meaningSource")} ↗</a>
              </>
            )}
            <div className="modal-actions">
              <button type="button" onClick={() => setMeaning(null)}>{t("close")}</button>
            </div>
          </div>
        </div>
      )}

      {jokerPrompt && (
        <div className="modal-bg" onClick={() => setJokerPrompt(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{jokerPrompt.title}</h3>
            <div className="choices">
              {jokerPrompt.words.slice(0, 40).map((w, i) => (
                <button type="button" key={w} onClick={() => {
                  const pick = jokerPrompt.options[i];
                  setJokerPrompt(null);
                  jokerPrompt.onPick(pick);
                }}>{w}</button>
              ))}
            </div>
            <button type="button" className="link" onClick={() => setJokerPrompt(null)}>{t("cancel")}</button>
          </div>
        </div>
      )}
      {(showScores || handOver) && (
        <div className="modal-bg">
          <div ref={endFitRef} className={`modal end-modal ${winKumbara ? "win-modal" : ""}`}>
            {winKumbara && (
              // Kazandın: kart yerine Kumbara; çipler içine akar, bakiye sayarak artar
              <div className="win-kumbara">
                <div className="win-kumbara-title">🏆 {t("youWon")}</div>
                <div className="win-kumbara-box win-target">
                  <KumbaraIcon size="4.2em" />
                  <span className="win-kumbara-text">
                    <span className="kumbara-label">{t("kumbara")}</span>
                    <Chips amount={kumbaraBase + (shownPayout ?? payout ?? 0)} big icon={null} />
                  </span>
                </div>
                <div className="win-kumbara-plus">{t("chipsWon", { n: shownPayout ?? payout ?? 0 })}</div>
                {result?.colorWin && <div className="banner">{t("colorBanner", { color: t(`color_${result.colorWin}`) })}</div>}
              </div>
            )}
            {bonusEach > 0 && (
              <div className={`banner top-bonus ${bonusTop.includes(ME) ? "mine" : ""}`}>
                ⭐ {bonusTop.includes(ME) ? t("topBonusMe", { n: bonusEach }) : t("topBonusOther", { names: bonusTop.map((i) => state.players[i].name).join(", "), n: bonusEach })}
              </div>
            )}
            {duel && handOver && result && <DuelResult state={state} payout={winKumbara ? undefined : payout} hideTitle={winKumbara} />}
            {!duel && !winKumbara && handOver && result && (
              <>
                <h3>
                  {result.winner === null
                    ? t("deckEmptyTitle")
                    : t("finishedTitle", { name: state.players[result.winner].name })}
                </h3>
                {result.colorWin && (
                  <div className="banner">{t("colorBanner", { color: t(`color_${result.colorWin}`) })}</div>
                )}
                {result.laidPoints && <HandBreakdown state={state} />}
              </>
            )}
            {winKumbara || duel ? null : state.phase === "gameOver" && state.lastResult?.reason === "deckEmpty" ? (
              <p className="winner">🤝 {t("noWinnerTitle")}</p>
            ) : state.phase === "gameOver" && (gameWinners(state).length > 1 ? (
              <>
                <p className="winner">🤝 {t("tieIs", { names: winnerName(state) })}</p>
                {tableName && prize > 0 && <p className="muted">{t("tieSplit", { prize, n: gameWinners(state).length, each: Math.floor(prize / gameWinners(state).length) })}</p>}
              </>
            ) : (
              <p className="winner">🏆 {t("winnerIs", { names: winnerName(state) })}</p>
            ))}
            {/* Tek elli oyunda el dökümü yeterli; çok elli (eski) oyunlarda toplam tablosu da gösterilir */}
            {!winKumbara && !duel && !(handOver && state.totalHands === 1 && result?.laidPoints) && <ScoreTable state={state} />}
            {duel && !handOver && <DuelResult state={state} />}
            {state.phase === "gameOver" && duel ? (
              // Word 101: rövanş (aynı rakiple yeni oyun) ya da menü; 9 sn içinde menüye dönülmezse rövanş başlar
              <>
                <div className="modal-actions">
                  {onContinue && <button type="button" className="primary next-continue" onClick={onContinue}>🔁 {t("duelRematch")}{autoLeft !== null && autoLeft > 0 ? ` · ${autoLeft}` : ""}</button>}
                  <button type="button" className="next-leave" onClick={onNewGame}>{t("menu")}</button>
                </div>
                {autoLeft !== null && autoLeft > 0 && <p className="muted small next-auto no-shot">{t("autoNextIn", { n: autoLeft })}</p>}
              </>
            ) : state.phase === "gameOver" ? (
              <>
                {carry ? (
                  <>
                    <div className="banner">{t("noWinnerCarry", { n: carry.entry })}</div>
                    <div className="modal-actions">
                      <button type="button" className="primary next-continue" onClick={carry.onReplay}>🔁 {t("noWinnerReplay")}{autoLeft !== null && autoLeft > 0 ? ` · ${autoLeft}` : ""}</button>
                      <button type="button" className="next-leave" onClick={carry.onLeave}>🚪 {t("noWinnerLeave", { n: carry.entry })}</button>
                    </div>
                    {autoLeft !== null && autoLeft > 0 && <p className="muted small next-auto no-shot">{t("autoNextIn", { n: autoLeft })}</p>}
                  </>
                ) : (
                  <>
                    {(tableName || remote) && state.lastResult?.reason === "deckEmpty" ? (
                      // Sohbetli odada hiç hamle yapmayan oyuncuya iade yok (sunucu ödemeyi 0 yazar)
                      remote && payout === 0
                        ? <div className="banner idle-burn">{t("noWinnerIdle")}</div>
                        : <div className="banner">{t("noWinnerRefund")}</div>
                    ) : tableName && !winKumbara && (
                      <div className={payout ? "banner win-target" : "muted"}>
                        {payout ? t("chipsWon", { n: shownPayout ?? payout }) : t("noChipsWon")}
                      </div>
                    )}
                    {/* Kazanılan oyunun anı (Oyuna devam et düğmesinin üstünde, mavi; kullanıcının isteği): pencerenin ekran görüntüsü alınıp Akış'ta paylaşılabilir (oyuncu isterse) */}
                    {state.phase === "gameOver" && iWon && (
                      <>
                        <button type="button" className="feed-moment-btn no-shot" disabled={shooting || (moment?.seed === state.seed && moment.done)} onClick={async () => {
                          const el = endFitRef.current;
                          const seed = state.seed;
                          setShooting(true);
                          // Ödül yazısı hâlâ sayıyorsa (59.881 gibi ara değer) sayım bitirilir: resimde tam ödül görünsün
                          cancelAnimationFrame(countRaf.current);
                          if (payout) setShownPayout(payout);
                          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
                          try {
                            const image = el ? await captureElement(el) : null;
                            if (!image) throw new Error("capture");
                            await shareMomentNow(image);
                            setMoment({ seed, done: true });
                          } catch (e) {
                            setMoment({ seed, err: momentShareError(e) });
                          } finally { setShooting(false); }
                        }}>{moment?.seed === state.seed && moment.done ? `✅ ${t("feedMomentShared")}` : `📸 ${t("feedShareMoment")}`}</button>
                        {moment?.seed === state.seed && moment.err && <p className="muted small">{moment.err}</p>}
                      </>
                    )}
                    {onContinue ? (
                      <>
                        {/* no-shot: paylaşılan oyun sonu resminde düğmeler görünmez (kullanıcının isteği) */}
                        <div className="modal-actions no-shot">
                          <button type="button" className="primary next-continue" onClick={onContinue}>🔁 {t("continueGame")}{autoLeft !== null && autoLeft > 0 ? ` · ${autoLeft}` : ""}</button>
                          <button type="button" className="next-leave" onClick={onNewGame}>🚪 {t("leaveTableEnd")}</button>
                        </div>
                        {autoLeft !== null && autoLeft > 0 && <p className="muted small next-auto no-shot">{t("autoNextIn", { n: autoLeft })}</p>}
                      </>
                    ) : (
                      <button type="button" className="primary next-leave no-shot" onClick={onNewGame}>🚪 {t("leaveTableEnd")}</button>
                    )}
                  </>
                )}
              </>
            ) : handOver ? (
              <button type="button" className="primary" onClick={() => {
                setShowScores(false);
                if (remote) void remote.nextHand().catch(() => {});
                else onChange(dealHand(state));
              }}>
                {t("nextHand")}
                {remote && deadline > now ? ` · ${t("nextHandIn", { n: Math.ceil((deadline - now) / 1000) })}` : ""}
              </button>
            ) : (
              <button type="button" className="primary" onClick={() => setShowScores(false)}>{t("close")}</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Word 101 sonucu / ara skor: oyuncuların kelime sayısı, en değerli kelimesi ve toplam puanı. */
function DuelResult({ state, payout, hideTitle }: { state: GameState; payout?: number; hideTitle?: boolean }) {
  const over = state.phase === "gameOver";
  const r = state.lastResult;
  const best = (i: number) => {
    let b: { word: string; value: number } | null = null;
    for (const w of state.table) if (w.owner === i) { const v = placedValue(w.tiles); if (!b || v > b.value) b = { word: wordString(w.tiles), value: v }; }
    return b;
  };
  return (
    <>
      {over && r && !hideTitle && (
        <h3 className="duel-title">{r.winner === null ? `🤝 ${t(r.reason === "deckEmpty" ? "ctDrawn" : "duelTieTitle")}` : `🏆 ${t("duelWinTitle", { name: state.players[r.winner].name })}`}</h3>
      )}
      {over && !!payout && <p className="duel-payout">🪙 {r?.winner === 0 ? t("duelPrizeWon", { n: payout.toLocaleString() }) : t("duelRefund", { n: payout.toLocaleString() })}</p>}
      <table className="scores breakdown duel-scores">
        <thead>
          <tr><th />{state.players.map((p, i) => <th key={i}>{p.name}</th>)}</tr>
        </thead>
        <tbody>
          <tr><td>{t("duelWords")}</td>{state.players.map((_, i) => <td key={i}>{state.table.filter((w) => w.owner === i).length}</td>)}</tr>
          <tr><td>{t("duelBestWord")}</td>{state.players.map((_, i) => { const b = best(i); return <td key={i}>{b ? `${b.word} (${b.value})` : "—"}</td>; })}</tr>
        </tbody>
        <tfoot>
          <tr><th>{t("totalRow")}</th>{state.players.map((p, i) => <th key={i}>{p.points ?? 0}</th>)}</tr>
        </tfoot>
      </table>
    </>
  );
}

function winnerName(state: GameState): string {
  return gameWinners(state).map((i) => state.players[i].name).join(", ");
}

/** El sonu dökümü: açtığı puan + bitirme puanı − elde kalan = el puanı. */
function HandBreakdown({ state }: { state: GameState }) {
  const r = state.lastResult;
  if (!r?.laidPoints) return null;
  return (
    <table className="scores breakdown">
      <thead>
        <tr><th />{state.players.map((p, i) => <th key={i}>{p.name}</th>)}</tr>
      </thead>
      <tbody>
        <tr><td>{t("bdLaid")}</td>{r.laidPoints.map((v, i) => <td key={i}>{v}</td>)}</tr>
        {!!r.bonus && <tr><td>{t("bdBonus")}</td>{state.players.map((_, i) => <td key={i}>{i === r.winner ? `+${r.bonus}` : ""}</td>)}</tr>}
        <tr><td>{t("bdRack")}</td>{(r.rackPoints ?? []).map((v, i) => <td key={i} className={v ? "neg" : ""}>{v ? `−${v}` : ""}</td>)}</tr>
      </tbody>
      <tfoot>
        <tr><th>{t("bdTotal")}</th>{r.scores.map((v, i) => <th key={i} className={v < 0 ? "neg" : ""}>{v}</th>)}</tr>
      </tfoot>
    </table>
  );
}

function ScoreTable({ state }: { state: GameState }) {
  const sums = totals(state);
  return (
    <table className="scores">
      <thead>
        <tr>
          <th>{t("handCol")}</th>
          {state.players.map((p, i) => <th key={i}>{p.name}</th>)}
        </tr>
      </thead>
      <tbody>
        {state.history.map((h, k) => (
          <tr key={k}>
            <td>{k + 1}</td>
            {h.map((v, i) => <td key={i} className={v < 0 ? "neg" : ""}>{v}</td>)}
          </tr>
        ))}
        {state.history.length === 0 && (
          <tr><td colSpan={state.players.length + 1} className="muted">{t("noHandsYet")}</td></tr>
        )}
      </tbody>
      <tfoot>
        <tr>
          <th>{t("totalRow")}</th>
          {sums.map((v, i) => <th key={i}>{formatNumber(v)}</th>)}
        </tr>
      </tfoot>
    </table>
  );
}

