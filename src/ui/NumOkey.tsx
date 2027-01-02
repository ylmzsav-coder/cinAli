/**
 * Rakamlı Okey ve 101 Okey ekranı (4 kişi: oyuncu + 3 bilgisayar; tek masa, giriş 100, kazanana 400).
 * Word 101 masalarının yerine (kullanıcının isteği, Aralık 2026). Taşlar ıstakada parmakla sürüklenerek dizilir;
 * atmak için taş sağdaki "At" alanına, Okey'de bitirmek için ortadaki göstergeye sürüklenir (dokun-dokun da olur).
 * Ortadaki desteye ya da soldakinin attığı taşa dokununca taş çekilir.
 * 101'de "Aç" düğmesi elden en yüksek perleri (en az 101) masaya açar, "İşle" taşları masadaki perlere işler.
 * Oyun bitmeden masadan çıkan yenilmiş sayılır. Taşlar ve masa oyunun özgün çizimidir.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { dealStyle, useDealAnimation } from "./deal";
import { BACK_EVENT } from "../backButton";
import {
  VERSION, autoTurn, bestMelds, botStep, canTakeDiscard, discard, drawDeck, drawDiscard, isWild, layAll, layOnto, newGame, open, pairsOf, takeable,
  type Mode, type OState, type Seat, type Tile,
} from "../okey/engine";
import { NUM_OKEY_STAKES, MATCH_TURN_SECONDS } from "../economy/config";
import { wallet } from "../economy/wallet";
import { useWallet } from "../economy/useWallet";
import { formatChips, kumbaraBorder } from "../economy/tables";
import { myRate, recordMatch } from "../stats";
import { botNames, t, type StringKey } from "../i18n";
import { tileSound } from "../feedback";
import type { Settings } from "../storage";
import { Avatar } from "./Profile";
import { Chips } from "./Chips";
import { KumbaraIcon } from "./Kumbara";
import { ExitIcon } from "./ExitIcon";
import { MatchChat } from "./MatchChat";
import { WinKumbara, WIN_COUNT_FINISH } from "./WinKumbara";
import { momentShareError, shareMomentNow } from "./Feed";
import { captureElement } from "../feed";
import { LobbyRulesLink } from "./LobbyRules";
import { SitFriendChoices, TableLobby } from "./Lobby";
import { BotTag } from "./BotTag";
import { GameGuide, useGuide } from "./GameGuide";
import { GameIcon } from "./GameIcon";
import { useEndMusic } from "./endMusic";
import { RoomTag } from "./RoomTag";
import { roomHasChat } from "../chatDemo";
import { shortLeft } from "./timeLeft";
import { stopJingle } from "../jingles";

const ME: Seat = 0;
/** Istaka sütun sayısı: Okey 13 (2 × 13 = 26), 101 Okey 15 (2 × 15 = 30; 21 taş için rahat yer, kullanıcının isteği 24.12.2026) */
const colsOf = (mode: Mode) => (mode === "101" ? 15 : 13);
// Renkler Word Okey taşlarıyla aynı: turuncu (eski adıyla sarı), mavi, kırmızı, siyah
const COLORS = ["var(--c-sari)", "var(--c-mavi)", "var(--c-kirmizi)", "var(--c-siyah)"];
/** Bilgisayarın hızı: 1 sn'de çeker, 1,5 sn sonra atar; kimin hangi taşı attığı izlenebilsin (kullanıcının isteği, 02.01.2027; önce 0,5 + 0,8 sn idi). */
const BOT_MS = { draw: 1000, discard: 1500 } as const;
const botMs = (step: keyof typeof BOT_MS) => { try { const v = localStorage.getItem("wordokey.botThinkMs"); if (v !== null) return Math.min(BOT_MS[step], Number(v)); } catch { /* yok */ } return BOT_MS[step]; };

interface Saved { state: OState; entry: number; prize: number; slots: (number | null)[]; settled?: boolean; payout?: number }
const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* yok */ } };
const paid = new Set<string>();

/** Rakamlı okey taşı (özgün çizim). */
export function NumTile({ tile, okey, small = false, className = "", style, onPointerDown, onClick }: { tile: Tile; okey?: { c: number; n: number }; small?: boolean; className?: string; style?: CSSProperties; onPointerDown?: (e: React.PointerEvent) => void; onClick?: () => void }) {
  const wild = !!okey && isWild(tile, okey);
  return (
    <span className={`nt ${small ? "small" : ""} ${tile.fake ? "fake" : ""} ${wild ? "wild" : ""} ${className}`} style={style} onPointerDown={onPointerDown} onClick={onClick} data-tile={tile.id}
      role="img" aria-label={tile.fake ? "★" : `${tile.n}`}>
      {tile.fake ? <b className="nt-star">★</b> : <b style={{ color: COLORS[tile.c] }}>{tile.n}</b>}
      {!tile.fake && <i className="nt-dot" style={{ background: COLORS[tile.c] }} />}
      {wild && <em className="nt-okey" aria-label={t("okOkeyIs")}>★</em>}
    </span>
  );
}

/** Istakadaki yerleri elle uyumlu tutar: giden taşlar çıkar, gelenler ilk boş yere girer. */
function syncSlots(slots0: (number | null)[], hand: Tile[], cols: number): (number | null)[] {
  const ids = new Set(hand.map((x) => x.id));
  // Eski kayıt başka sütun sayısıyla: her sırayı yeni genişliğe taşı (taşların yeri bozulmasın)
  let slots = slots0;
  if (slots.length !== cols * 2) {
    const old = Math.max(1, Math.round(slots.length / 2));
    slots = [0, 1].flatMap((r) => { const row = slots0.slice(r * old, r * old + old); return [...row, ...Array(cols).fill(null)].slice(0, cols); });
    const kept = new Set(slots.filter((x) => x !== null));
    for (const x of slots0) if (x !== null && !kept.has(x)) { const i = slots.indexOf(null); if (i >= 0) slots[i] = x; }
  }
  const out = slots.map((s) => (s !== null && ids.has(s) ? s : null));
  const have = new Set(out.filter((x): x is number => x !== null));
  for (const x of hand) if (!have.has(x.id)) { const i = out.indexOf(null); if (i >= 0) out[i] = x.id; }
  return out;
}
/** Gruplar arasında birer boşluk bırakarak sıralı dizer. */
function layout(groups: Tile[][], rest: Tile[], row: number): (number | null)[] {
  const SLOTS = row * 2;
  const out: (number | null)[] = [];
  const put = (g: Tile[]) => {
    const col = out.length % row;
    if (col + g.length > row && col !== 0) while (out.length % row) out.push(null);
    for (const x of g) out.push(x.id);
    if (out.length % row) out.push(null);
  };
  for (const g of groups) put(g);
  for (const x of rest) out.push(x.id);
  while (out.length < SLOTS) out.push(null);
  return out.slice(0, SLOTS).length === SLOTS && out.length <= SLOTS ? out : [...rest.map((x) => x.id), ...groups.flat().map((x) => x.id)].concat(Array(SLOTS).fill(null)).slice(0, SLOTS);
}
const sortRest = (ts: Tile[]) => ts.slice().sort((a, b) => (a.fake ? 9 : a.c) - (b.fake ? 9 : b.c) || a.n - b.n);

export function NumOkey({ mode, settings, onBack, onShop, friend = false }: { mode: Mode; settings: Settings; onBack: () => void; onShop: () => void; /** Oyun isteğinden: "Arkadaşla oyna" bekleme masasıyla açılır */ friend?: boolean }) {
  const SAVE_KEY = mode === "okey" ? "wordokey.numokey" : "wordokey.okey101";
  const INTRO_KEY = `${SAVE_KEY}IntroHide`;
  const STAT = mode === "okey" ? "okeyn" : "okey101";
  const title = t(mode === "okey" ? "okTitle" : "ok101Title");
  const bank = useWallet();
  const STAKE_KEY = `${SAVE_KEY}Stake`;
  const [entry, setEntry] = useState(() => { const v = Number(read<number>(STAKE_KEY)); return NUM_OKEY_STAKES.some((x) => x.entry === v) ? v : NUM_OKEY_STAKES[0].entry; });
  const pickStake = (e: number) => { setEntry(e); write(STAKE_KEY, e); };
  const stakeNow = NUM_OKEY_STAKES.find((x) => x.entry === entry) ?? NUM_OKEY_STAKES[0];
  const stake = stakeNow;
  const loadSaved = (): Saved | null => { const s = read<Saved>(SAVE_KEY); return s?.state?.v === VERSION && s.state.mode === mode ? s : null; };
  const [forfeited] = useState(() => {
    const s = loadSaved();
    if (s && s.state.phase !== "over") { recordMatch(`${STAT}:${s.state.seed}`, false); write(SAVE_KEY, null); return true; }
    return false;
  });
  const [saved, setSaved] = useState<Saved | null>(() => loadSaved());
  const game = mode === "okey" ? "okey" as const : "okey101" as const;
  const [sitWait, setSitWait] = useState(false);
  const [friendWait, setFriendWait] = useState(friend);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const name = settings.name || t("defaultName");
  const sound = settings.sound !== false;

  const save = (s: Saved | null) => { setSaved(s); write(SAVE_KEY, s); };
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const forfeit = (s: Saved | null) => { if (s && s.state.phase !== "over") recordMatch(`${STAT}:${s.state.seed}`, false); write(SAVE_KEY, null); };
  useEffect(() => () => { const s = savedRef.current; if (s && s.state.phase !== "over") forfeit(s); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopJingle(), []);
  useEffect(() => {
    const onHwBack = () => { const s = savedRef.current; if (s && s.state.phase !== "over") setLeaveAsk(true); else exit(); };
    window.addEventListener(BACK_EVENT, onHwBack);
    return () => window.removeEventListener(BACK_EVENT, onHwBack);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(null), 2800); return () => clearTimeout(id); }, [msg]);

  const exit = () => { save(null); onBack(); };
  const start = (again?: { entry: number; prize: number }) => {
    const stake = again ?? stakeNow;
    if (!wallet.spend(stake.entry, "masa-giris", STAT)) { setMsg(t("ctNeedChips", { need: stake.entry.toLocaleString() })); return false; }
    const pool = botNames().slice().sort(() => Math.random() - 0.5);
    const state = newGame(mode, [name, pool[0], pool[1], pool[2]], Date.now() % 1_000_000);
    setSel(null);
    stopJingle();
    const me = state.players[ME].hand;
    const bm = bestMelds(me, state.okey);
    const used = new Set(bm.melds.flat().map((x) => x.id));
    save({ state, entry: stake.entry, prize: stake.prize, slots: layout(bm.melds, sortRest(me.filter((x) => !used.has(x.id))), colsOf(mode)) });
  };

  // Ödeme: kazanana ödül; Okey'de deste biter de kimse bitiremezse giriş iade
  useEffect(() => {
    if (!saved || saved.settled || saved.state.phase !== "over") return;
    const key = `${STAT}:${saved.state.seed}`;
    if (paid.has(key)) return;
    paid.add(key);
    const w = saved.state.winner;
    const amount = w === ME ? saved.prize : w === null ? saved.entry : 0;
    if (amount > 0) wallet.add(amount, w === ME ? "masa-odul" : "iade", STAT);
    if (w !== null) recordMatch(key, w === ME, w === ME ? amount : 0);
    save({ ...saved, settled: true, payout: amount });
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const st = saved?.state;
  const guide = useGuide(INTRO_KEY, !st && !friend);
  useEndMusic(st?.phase === "over", st?.winner === null || st?.winner === undefined ? null : st.winner === ME, sound);
  const myTurn = !!st && st.phase === "play" && st.current === ME;
  const hand = st?.players[ME].hand ?? [];
  const slots = saved ? syncSlots(saved.slots, hand, colsOf(mode)) : [];
  const setState = (n: OState) => { const cur = savedRef.current; if (!cur) return; save({ ...cur, state: n, slots: syncSlots(cur.slots, n.players[ME].hand, colsOf(mode)) }); };

  // Bilgisayarlar
  useEffect(() => {
    if (!saved || !st || st.phase !== "play" || st.current === ME) return;
    const id = setTimeout(() => {
      const cur = savedRef.current;
      if (!cur || cur.state.current === ME || cur.state.phase !== "play") return;
      const n = botStep(cur.state);
      if (sound && n.last?.kind === "discard") tileSound("discard");
      setState(n);
    }, botMs(st.step));
    return () => clearTimeout(id);
  }, [st]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hamle süresi
  const turnKey = myTurn ? st!.turns : null;
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setDeadline(turnKey === null ? null : Date.now() + MATCH_TURN_SECONDS * 1000); setNow(Date.now()); }, [turnKey]);
  useEffect(() => { if (deadline === null) return; const id = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(id); }, [deadline]);
  useEffect(() => {
    if (deadline === null || now < deadline || !saved || saved.state.current !== ME || saved.state.phase !== "play") return;
    setDeadline(null); setSel(null); setMsg(t("ctTimeUp"));
    setState(autoTurn(saved.state));
  }, [now, deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  const secondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const timeFrac = deadline === null ? null : Math.min(1, Math.max(0, (deadline - now) / (MATCH_TURN_SECONDS * 1000)));
  const tc = timeFrac === null ? undefined : timeFrac > 0.5 ? "var(--timer-green)" : timeFrac > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)";
  // Yeni elin başında ıstaka boş görünür, taşlar sırayla ıstakaya iner (Word Okey'deki dağıtım animasyonu)
  const freshHand = !!st && st.phase === "play" && st.turns < 4 && !st.players[ME].discards.length;
  const dealing = useDealAnimation(freshHand ? `numokey:${mode}:${st!.seed}` : null, st?.players[ME].hand.length ?? 0, sound);

  const err = (e: unknown) => {
    const code = (e as Error).message;
    const map: Record<string, StringKey> = { notFinished: "okNotFinished", mustOpen: "okMustOpen", cantTake: "okCantTake", need101: "okNeed101", needPairs: "okNeedPairs", keepOne: "okKeepOne", cantAttach: "okCantAttach", nothingToLay: "okNothingToLay" };
    setMsg(map[code] ? t(map[code]) : code);
  };
  const act = (f: (s: OState) => OState) => { const cur = savedRef.current; if (!cur) return; try { setState(f(cur.state)); setSel(null); } catch (e) { err(e); } };
  const doDrawDeck = () => { if (myTurn && st!.step === "draw") { if (sound) tileSound("open"); act(drawDeck); } };
  const leftTileNow = () => { const c = savedRef.current?.state; return c ? c.players[3].discards[c.players[3].discards.length - 1] : undefined; };
  const canTakeNow = () => { const c = savedRef.current?.state; return !!c && !!takeable(c) && canTakeDiscard(c); };
  const doDrawDiscard = () => { if (myTurn && st!.step === "draw") act(drawDiscard); };
  const doDiscard = (id: number, finish = false) => { if (myTurn && st!.step === "discard") { if (sound) tileSound("discard"); act((s) => discard(s, id, finish || (s.mode === "101" && s.players[ME].hand.length === 1))); } };

  // Istakada sürükleme: yer değiştirme, "At" alanına atma, göstergeye bitirme
  const [drag, setDrag] = useState<{ id: number; x: number; y: number; over: string | null } | null>(null);
  const suppress = useRef(false);
  const dropAt = (x: number, y: number): string | null => (document.elementFromPoint(x, y)?.closest("[data-drop]") as HTMLElement | null)?.dataset.drop ?? null;
  const moveSlot = (id: number, to: number) => {
    const cur = savedRef.current; if (!cur) return;
    const sl = syncSlots(cur.slots, cur.state.players[ME].hand, colsOf(mode));
    const from = sl.indexOf(id);
    if (from < 0 || from === to) return;
    [sl[from], sl[to]] = [sl[to], sl[from]];
    if (sound) tileSound("drop");
    save({ ...cur, slots: sl });
  };
  const startDrag = (e: React.PointerEvent, id: number) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    let active = false;
    const mv = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      if (!active && sound) tileSound("pick");
      active = true;
      setDrag({ id, x: ev.clientX, y: ev.clientY, over: dropAt(ev.clientX, ev.clientY) });
    };
    const end = (ev: PointerEvent | null) => {
      window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel);
      setDrag(null);
      if (!active) return;
      suppress.current = true; setTimeout(() => (suppress.current = false), 150);
      const d = ev ? dropAt(ev.clientX, ev.clientY) : null;
      if (!d) return;
      if (d.startsWith("slot:")) moveSlot(id, Number(d.slice(5)));
      else if (d === "discard") doDiscard(id);
      else if (d === "finish") doDiscard(id, true);
      // 101: taşı masadaki pere bırakınca işler ya da okeyi değiştirir (Word Okey'deki gibi; kullanıcının isteği, 26.12.2026)
      else if (d.startsWith("meld:") && savedRef.current?.state.current === ME) { if (sound) tileSound("drop"); act((s) => layOnto(s, Number(d.slice(5)), id)); }
    };
    const up = (ev: PointerEvent) => end(ev);
    const cancel = () => end(null);
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel);
  };
  // Yerden / desteden taş çekme: parmakla sürükleyip ıstakada istenen yuvaya bırakılır (Word Okey'deki gibi); dokunmak da çeker
  const [pull, setPull] = useState<{ src: "deck" | "discard"; x: number; y: number; over: string | null } | null>(null);
  const pullTo = (src: "deck" | "discard", slot: number | null) => {
    const cur = savedRef.current; if (!cur || cur.state.current !== ME || cur.state.step !== "draw") return;
    let n: OState;
    try { n = src === "deck" ? drawDeck(cur.state) : drawDiscard(cur.state); } catch (e) { err(e); return; }
    if (sound) tileSound("open");
    const before = new Set(cur.state.players[ME].hand.map((x) => x.id));
    const nt = n.players[ME].hand.find((x) => !before.has(x.id));
    const sl = syncSlots(cur.slots, n.players[ME].hand, colsOf(mode));
    if (nt && slot !== null && slot >= 0 && slot < sl.length) { const from = sl.indexOf(nt.id); if (from >= 0 && from !== slot) [sl[from], sl[slot]] = [sl[slot], sl[from]]; }
    save({ ...cur, state: n, slots: sl }); setSel(null);
  };
  const startPull = (e: React.PointerEvent, src: "deck" | "discard") => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!myTurn || st!.step !== "draw") return;
    if (src === "discard" && !canTakeNow()) { if (leftTileNow()) setMsg(t("okCantTake")); return; }
    e.preventDefault();
    suppress.current = true;
    const sx = e.clientX, sy = e.clientY;
    let active = false;
    const mv = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      active = true;
      setPull({ src, x: ev.clientX, y: ev.clientY, over: dropAt(ev.clientX, ev.clientY) });
    };
    const end = (ev: PointerEvent | null) => {
      window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel);
      setPull(null);
      setTimeout(() => (suppress.current = false), 150);
      if (!ev) return;
      if (!active) { pullTo(src, null); return; }
      const d = dropAt(ev.clientX, ev.clientY);
      const overRack = !!document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".okey-rack");
      if (d?.startsWith("slot:")) pullTo(src, Number(d.slice(5)));
      else if (overRack) pullTo(src, null);
    };
    const up = (ev: PointerEvent) => end(ev);
    const cancel = () => end(null);
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel);
  };
  const tapTile = (id: number) => { if (suppress.current) return; if (sound && sel !== id) tileSound("pick"); setSel(sel === id ? null : id); };
  const tapSlot = (i: number) => { if (suppress.current || sel === null) return; if (slots[i] === null) { moveSlot(sel, i); setSel(null); } };

  const arrange = (kind: "runs" | "pairs") => {
    const cur = savedRef.current; if (!cur) return;
    const h = cur.state.players[ME].hand;
    const groups = kind === "runs" ? bestMelds(h, cur.state.okey).melds : pairsOf(h, cur.state.okey).filter((p) => p.length === 2);
    const used = new Set(groups.flat().map((x) => x.id));
    save({ ...cur, slots: layout(groups, sortRest(h.filter((x) => !used.has(x.id))), colsOf(mode)) });
  };

  if (!st && sitWait) return <TableLobby name={name} entry={stake.entry} prize={stake.prize} className="pisti-lobby numokey-lobby" players={4} friends={false} onStart={() => { setSitWait(false); start(); }} onLeave={() => setSitWait(false)} />;
  if (!st && friendWait) return <TableLobby name={name} entry={stake.entry} prize={stake.prize} className="pisti-lobby numokey-lobby" players={4} friends onStart={() => { setFriendWait(false); start(); }} onLeave={() => setFriendWait(false)} />;
  if (!st || !saved) {
    return (
      <div className="lobby ozel-lobby duel-lobby ct-lobby pisti-lobby numokey-lobby">
        <div className="lobby-felt">
          <button type="button" className="leave-round" onClick={onBack}>{t("back")}</button>
          <div className="seat-top room-seat"><GameIcon game={game} /> {title} · {t("okFourPlayers")}</div>
          <div className="lobby-me"><Avatar name={name} seat={0} size="md" /><span>{name}</span></div>
          <div className="lobby-panel">
            <div className="lobby-info">
              <RoomTag voice />
              <div className="room-stake ozel-stake" role="radiogroup" aria-label={t("entry")}>
                {NUM_OKEY_STAKES.map((x) => (
                  <button key={x.entry} type="button" role="radio" aria-checked={entry === x.entry} className={entry === x.entry ? "on" : ""} onClick={() => pickStake(x.entry)}>
                    <span><Chips amount={x.entry} /></span>
                    <span className="room-stake-arrow">→ <Chips amount={x.prize} /></span>
                  </button>
                ))}
              </div>
              <SitFriendChoices onSit={() => (wallet.snapshot.balance < stake.entry ? start() : (setMsg(null), setSitWait(true)))} onFriend={() => setFriendWait(true)} note={t(roomHasChat() ? "okFriendNote" : "friendRoomNote4")} />
              <LobbyRulesLink onOpen={guide.show} />
              {forfeited && !msg && <p className="duel-soon ct-forfeit">⚠️ {t("okForfeited")}</p>}
              {msg && <p className="duel-soon">{msg} <button type="button" className="link" onClick={onShop}>{t("shop")}</button></p>}
            </div>
          </div>
        </div>
        {guide.open && <GameGuide game={game} onClose={guide.close} />}
      </div>
    );
  }

  const over = st.phase === "over";
  const me = st.players[ME];
  const leftTile = st.players[3].discards[st.players[3].discards.length - 1];
  // Masaya en son atılan taş (rakibin): yenisi atılana ya da alınana kadar parlak çerçeveyle işaretli kalır
  const prevSeat = ((st.current + 3) % 4) as Seat;
  const freshSeat = !over && prevSeat !== ME && (st.step === "draw" || st.last?.kind === "draw-deck") ? prevSeat : null;
  const canTake = myTurn && st.step === "draw" && !!takeable(st) && canTakeDiscard(st);
  const byId = new Map(hand.map((x) => [x.id, x]));
  const bm = mode === "101" && myTurn && st.step === "discard" && !me.opened ? bestMelds(hand, st.okey) : null;
  const pairCount = mode === "101" && myTurn && st.step === "discard" && !me.opened ? pairsOf(hand, st.okey).filter((p) => p.length === 2).length : 0;
  const hint = over ? "" : !myTurn ? t("okHintOther", { name: st.players[st.current].name }) : st.step === "draw" ? t("okHintDraw") : t(mode === "okey" ? "okHintDiscard" : "ok101HintDiscard");
  const seatBox = (s: Seat, pos: string) => {
    const p = st.players[s];
    const top = p.discards[p.discards.length - 1];
    return (
      <div className={`ok-seat ok-${pos} ${st.current === s && !over ? "turn" : ""}`}>
        <Avatar name={p.name} seat={s} size="sm" />
        <span className="ok-seat-name">{p.name}{p.bot && <BotTag />}</span>
        <small>{p.hand.length} {t("okTiles")}{mode === "101" && p.opened ? ` · ${t("okOpened")}` : ""}</small>
        {top && s !== 3 && <span className="ok-seat-discard"><NumTile key={top.id} tile={top} okey={st.okey} small className={freshSeat === s ? "just-thrown" : ""} /></span>}
      </div>
    );
  };

  const deckZone = (
    <>
          <button type="button" className={`ok-deck ${myTurn && st.step === "draw" ? "can" : ""}`} onClick={() => { if (!suppress.current) doDrawDeck(); }} onPointerDown={(e) => startPull(e, "deck")} style={{ touchAction: "none" }} disabled={!(myTurn && st.step === "draw")} aria-label={`${t("okDeck")} ${st.deck.length}`}>
              <span className="nt nt-back" /><b>{st.deck.length}</b>
            </button>
          <div className={`ok-discard-zone ${myTurn && st.step === "discard" ? "ready" : ""} ${drag?.over === "discard" ? "drop-over" : ""}`} data-drop="discard"
            onClick={() => { if (sel !== null) doDiscard(sel); }}>
            {me.discards.length ? <NumTile tile={me.discards[me.discards.length - 1]} okey={st.okey} /> : <span className="ok-discard-label">{t("okDiscardHere")}</span>}
          </div>
    </>
  );

  return (
    <div className={`ct-game numokey-game mode-${mode}`}>
      <div className="ct-top seat-up pisti-top">
        <span className="ct-title"><GameIcon game={game} /> <span className="ct-title-text">{title}</span>
          <span className="table-kumbara tier-kumbara" style={kumbaraBorder(myRate().rate)} aria-label={`${t("kumbara")} ${formatChips(bank.balance)}`}><KumbaraIcon size="1.5em" /><b>{formatChips(bank.balance)}</b></span></span>
        {/* Karşıdaki oyuncu üst çubukta ortada; sohbet ve mikrofon sağda, çıkışın yanında */}
        <span className="ok-top-seat">
          {seatBox(2, "top")}
        </span>
        <span className="ok-chat"><MatchChat room="okey" names={st.players.map((p) => p.name)} sound={sound} onNote={setMsg} /></span>
        <button type="button" className="ct-leave exit-square" onClick={() => (over ? exit() : setLeaveAsk(true))} aria-label={t("exitShort")} title={t("exitShort")}><ExitIcon /></button>
      </div>

      <div className="ok-table">
        <div className="ok-side left">
          {seatBox(3, "left")}
          {/* Soldakinin attığı taş: dokununca alınır */}
          {/* Gösterge, soldakinin attığı taşın yanında; orta masa açılan perlere kalır (kullanıcının isteği) */}
          <div className="ok-side-row">
          <button type="button" className={`ok-pick ${canTake ? "can" : ""}`} onClick={() => { if (!suppress.current) doDrawDiscard(); }} onPointerDown={(e) => startPull(e, "discard")} style={{ touchAction: "none" }} aria-disabled={!canTake} aria-label={t("okTakeDiscard")}>
            {leftTile ? <NumTile key={leftTile.id} tile={leftTile} okey={st.okey} className={freshSeat === 3 ? "just-thrown" : ""} /> : <span className="nt-empty" />}
          </button>
            <div className={`ok-indicator ${mode === "okey" && myTurn && st.step === "discard" ? "finish-ready" : ""} ${drag?.over === "finish" ? "drop-over" : ""}`} {...(mode === "okey" ? { "data-drop": "finish" } : {})}>
              {/* Gösterge ve onun gösterdiği okey taşı yan yana, adlarıyla */}
              <span className="ok-ind-one"><NumTile tile={st.indicator} /><small>{t("okIndicator")}</small></span>
              <svg className="ok-ind-arrow" viewBox="0 0 12 12" aria-hidden><path d="M1 6 H10 M6.5 2.5 L10 6 L6.5 9.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span className="ok-ind-one is-okey"><NumTile tile={{ id: -1, c: st.okey.c, n: st.okey.n }} okey={st.okey} /><small>{t("okOkeyIs")}</small></span>
            </div>
          </div>
        </div>
        <div className="ok-center">
          <div className="ok-mid">
            {/* Okey: bitirme alanı ortada, yazısıyla (göstergeye bırakmak da bitirir) */}
            {mode === "okey" && <div className={`ok-finish ${myTurn && st.step === "discard" ? "ready" : ""} ${drag?.over === "finish" ? "drop-over" : ""}`} data-drop="finish" onClick={() => { if (sel !== null) doDiscard(sel, true); }}><svg viewBox="0 0 24 24" aria-hidden><path d="M5 21 V4 H18 L15 8.5 L18 13 H5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" /></svg><span>{t("okFinishHere")}</span></div>}
              {mode === "101" && (
              <div className="ok-melds" aria-label={t("okTableMelds")}>
                {st.melds.map((m, i) => (
                  <span key={i} className={`ok-meld owner-${m.owner} ${drag?.over === `meld:${i}` ? "drop-over" : ""}`} data-drop={`meld:${i}`}>{m.tiles.map((x) => <NumTile key={x.id} tile={x} okey={st.okey} small />)}</span>
                ))}
              </div>
            )}
          </div>
          <div className="ok-hint-row">
            <p className="ct-hint ok-hint">{hint}</p>
          <div className="ok-actions">
            {mode === "101" && myTurn && st.step === "discard" && !me.opened && (
              <button type="button" className="primary ok-open" disabled={!bm || bm.points < 101} onClick={() => act((s) => open(s, bestMelds(s.players[ME].hand, s.okey).melds))}>{t("okOpen")} {bm?.points ?? 0}</button>
            )}
            {mode === "101" && myTurn && st.step === "discard" && me.opened && <button type="button" className="primary ok-lay" onClick={() => act(layAll)}>{t("okLay")}</button>}
            {mode === "101" && myTurn && st.step === "discard" && !me.opened && pairCount >= 5 && <button type="button" className="ok-open-pairs" onClick={() => act((s) => { const ps = pairsOf(s.players[ME].hand, s.okey).filter((p) => p.length === 2); return open(s, ps.slice(0, Math.min(ps.length, Math.floor((s.players[ME].hand.length - 1) / 2))), true); })}>{t("okOpenPairs")}</button>}
            </div>
          </div>
        </div>
        <div className="ok-side right">
          {seatBox(1, "right")}
          {/* Deste ve "At" alanı iki oyunda da aynı yerde: sağda, yan yana (orta: Okey'de bitirme alanı, 101'de açılan perler) */}
          <div className="ok-side-row">{deckZone}</div>
        </div>
      </div>

      {/* Istaka: Okey 2 raf × 13 = 26 yuva; 101 Okey 2 × 15 = 30 yuva (taşlar biraz küçük) */}
      <div className="rack-row ok-rack-row">
        <section className={`rack okey-rack rack-cols-${colsOf(mode)} ${myTurn ? "my-turn" : ""} ${timeFrac !== null ? "timed" : ""} ${dealing ? "dealing" : ""}`} aria-label={t("rackAria")}
          style={tc ? ({ "--p": `${((timeFrac ?? 0) * 100).toFixed(1)}%`, "--tc": tc } as CSSProperties) : undefined}>
          {secondsLeft !== null && <span className={`timer-badge ok-timer ${secondsLeft <= 10 ? "urgent" : ""}`} style={{ background: tc }} role="timer" aria-label={t("ctTimer", { n: secondsLeft })}>⏱ {shortLeft(secondsLeft)}</span>}
          {slots.map((id, i) => {
            const tile = id !== null ? byId.get(id) : undefined;
            return (
              <div key={i} className={`rack-slot ${drag?.over === `slot:${i}` || pull?.over === `slot:${i}` ? "over" : ""}`} data-drop={`slot:${i}`} onClick={() => tapSlot(i)}>
                {tile && <span className={`rack-tile ${drag?.id === tile.id ? "ghosted" : ""}`} style={dealing ? dealStyle(slots.slice(0, i).filter((x) => x !== null && byId.has(x)).length) : undefined}>
                  <NumTile tile={tile} okey={st.okey} className={sel === tile.id ? "picked" : ""}
                    onPointerDown={(e) => startDrag(e, tile.id)} onClick={() => tapTile(tile.id)} /></span>}
              </div>
            );
          })}
        </section>
        {/* Seri diz ve Çift diz ıstakanın yanında, parmakla rahat basılacak boyda (önce üst çubuktaydı; küçük telefonda mikrofonun altında kalıyordu) */}
        <div className="ok-sorts">
          <button type="button" className="ok-sort" onClick={() => arrange("runs")}>{t("okSortRuns")}</button>
          <button type="button" className="ok-sort" onClick={() => arrange("pairs")}>{t("okSortPairs")}</button>
        </div>
      </div>

      {msg && <div className="ct-msg" role="status" onClick={() => setMsg(null)}>{msg}</div>}
      {pull && <span className="ok-ghost" style={{ left: pull.x, top: pull.y }} aria-hidden>{pull.src === "discard" && leftTile ? <NumTile tile={leftTile} okey={st.okey} /> : <span className="nt nt-back" />}</span>}
      {drag && byId.get(drag.id) && <span className="ok-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden><NumTile tile={byId.get(drag.id)!} okey={st.okey} /></span>}

      {leaveAsk && (
        <div className="modal-bg" onClick={() => setLeaveAsk(false)}>
          <div className="modal quit-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h3>🚪 {t("ctLeaveTitle")}</h3>
            <p>{t("ctLeaveAsk", { n: saved.entry.toLocaleString() })}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setLeaveAsk(false); forfeit(saved); exit(); }}>{t("ctLeaveYes")}</button>
              <button type="button" onClick={() => setLeaveAsk(false)}>{t("ctLeaveLater")}</button>
            </div>
          </div>
        </div>
      )}
      {over && <OkeyOver st={st} entry={saved.entry} prize={saved.prize} settled={!!saved.settled} payout={saved.payout} sound={sound} vibration={settings.vibration !== false} again={() => { const r = start({ entry: saved.entry, prize: saved.prize }); if (r === false) save(null); }} onMenu={exit} />}
    </div>
  );
}

function OkeyOver({ st, entry, prize, settled, payout, sound, vibration, again, onMenu }: { st: OState; entry: number; prize: number; settled: boolean; payout?: number; sound: boolean; vibration: boolean; again: () => void; onMenu: () => void }) {
  const w = st.winner;
  // Kazanılan oyunun anı: pencerenin resmi Akış'ta paylaşılabilir; düğmeler resimde görünmez (no-shot; kullanıcının isteği)
  const overRef = useRef<HTMLDivElement>(null);
  const [shooting, setShooting] = useState(false);
  const [moment, setMoment] = useState<{ seed: number; done?: boolean; err?: string } | null>(null);
  const shareMoment = async () => {
    const seed = st.seed;
    setShooting(true);
    window.dispatchEvent(new Event(WIN_COUNT_FINISH));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const image = overRef.current ? await captureElement(overRef.current) : null;
      if (!image) throw new Error("capture");
      await shareMomentNow(image);
      setMoment({ seed, done: true });
    } catch (e) {
      setMoment({ seed, err: momentShareError(e) });
    } finally { setShooting(false); }
  };
  return (
    <div className="modal-bg">
      <div ref={overRef} className="modal ct-over pisti-over numokey-over" role="dialog">
        <div className="pisti-over-head">
          {w === ME && settled && (payout ?? prize) > 0 ? <WinKumbara prize={payout ?? prize} from=".ok-seat.ok-top" sound={sound} vibration={vibration} />
            : <h3>{w === ME ? `🎉 ${t("okWin")}` : w === null ? `🤝 ${t("okDrawn")}` : t("okLost", { name: st.players[w].name })}</h3>}
          {w === null ? <p>{t("ctRefund")} <Chips amount={entry} /></p> : w !== ME ? <p>{t("ctLostChips", { n: entry.toLocaleString() })}</p> : null}
          {st.reason === "deck" && w !== null && <p className="muted">{t("okDeckEnd")}</p>}
        </div>
        {st.penalties && (
          <table className="pisti-result">
            <thead><tr>{st.players.map((p, i) => <th key={i}>{p.name}</th>)}</tr></thead>
            <tbody><tr>{st.penalties.map((x, i) => <td key={i}>{x}</td>)}</tr></tbody>
          </table>
        )}
        {w === ME && (
          <>
            <button type="button" className="feed-moment-btn no-shot" disabled={shooting || (moment?.seed === st.seed && moment.done)} onClick={() => void shareMoment()}>
              {moment?.seed === st.seed && moment.done ? `✅ ${t("feedMomentShared")}` : `📸 ${t("feedShareMoment")}`}
            </button>
            {moment?.seed === st.seed && moment.err && <p className="muted small no-shot">{moment.err}</p>}
          </>
        )}
        <div className="modal-actions no-shot">
          <button type="button" className="primary ct-again" onClick={again}>{t("ctAgain")}</button>
          <button type="button" className="ct-menu" onClick={onMenu}>{t("ctMenu")}</button>
        </div>
      </div>
    </div>
  );
}
