/**
 * Çevrimiçi masalardaki oyunlar: masa yönetimi (oturma, başlatma, süre, ödeme) ortak,
 * kurallar oyuna özgü. Her oyun bu arayüzle bağlanır: Word Okey, Uzay, Çiftetelli, Pişti, Batak.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BotLevel, botStep } from "../../src/game/bot";
import { Dictionary } from "../../src/game/dictionary";
import {
  GameError, GameState, colorWinsOf, dealHand, discardTile, drawFromDeck, drawFromDiscard, extendWord,
  gameWinners, layWord, newGame, openHand, timeoutMove,
} from "../../src/game/engine";
import { LANGS, LangCode, setGameLang } from "../../src/game/lang";
import { TableConfig, gameOf, gameOutcome, noWinnerGame, payout, topScorerBonus, turnSecondsFor, winnerPrize } from "../../src/economy/tables";
import { publicView, type Action, type SeatInfo } from "../../src/online/view";
import { MATCH_RULES, matchView, type MatchAction, type MatchGameId } from "../../src/match/rules";
import { MatchError, type CState } from "../../src/match/engine";
import { fail } from "./common";
import { autoStep as pistiAuto, botStep as pistiBot, newPisti, playCard, type PState } from "../../src/pisti/engine";
import { pistiView } from "../../src/pisti/view";
import { botStep as batakBot, chooseTrump, newBatak, nextHand as batakNextHand, placeBid, playCard as batakPlay, type BState, type Suit } from "../../src/batak/engine";
import { batakView } from "../../src/batak/view";
import { duelAutoMove, duelBotStep, duelDiscard, duelDraw, duelEndTurn, duelExtend, duelOpen, duelPass, duelTake, newDuel } from "../../src/game/duel";

// ---- Sözlükler (sıcak örnekte bir kez yüklenir) -------------------------
const dicts = new Map<LangCode, Dictionary>();
export function dictFor(code: LangCode): Dictionary {
  let d = dicts.get(code);
  if (!d) {
    const text = readFileSync(join(__dirname, "dict", `${code}.txt`), "utf-8");
    d = Dictionary.fromText(text, LANGS[code]);
    dicts.set(code, d);
  }
  return d;
}

/** El bittikten sonra sonraki ele geçmeden önce sonuç ekranı süresi. */
const HAND_BREAK_MS = 12_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyState = any;

export interface OnlineGame {
  /** Yeni oyun (koltuklar dolu: insanlar ve botlar). */
  create(seats: SeatInfo[], cfg: TableConfig, seed: number, lang: LangCode): AnyState;
  /** Sıra insana gelene ya da oyun bitene kadar botları oynatır. */
  runBots(s: AnyState, cfg: TableConfig): AnyState;
  /** Oyuncunun hamlesi (sırası olduğu denetlenmiş). discard: sırayı kendi eliyle tamamladı. */
  act(s: AnyState, action: unknown): { next: AnyState; manual: boolean };
  /** Süre dolumu: sıradaki oyuncu için otomatik hamle ya da el arasında sonraki el; yoksa null. */
  timeout(s: AnyState): { next: AnyState; auto: boolean } | null;
  /** Sıradaki oyuncunun hamlesi bekleniyor mu. */
  awaiting(s: AnyState): boolean;
  current(s: AnyState): number;
  over(s: AnyState): boolean;
  noWinner(s: AnyState): boolean;
  outcome(s: AnyState, seat: number): "won" | "lost" | null;
  payout(cfg: TableConfig, s: AnyState, seat: number): number;
  deadline(s: AnyState, now: number, cfg: TableConfig): number | null;
  view(s: AnyState, seats: SeatInfo[]): unknown;
  rack(s: AnyState, seat: number): unknown[];
  setBot(s: AnyState, seat: number): void;
  /** Tek insanlı masada el sonucunu beklemeden sonraki el (yalnızca Word Okey). */
  nextHand?(s: AnyState): AnyState | null;
  /** Bu koltuk kazanmış gibi bitirir: bekleyen oyunda rakip 36 saatte hamle yapmayınca (hükmen) ve emülatör testleri. */
  winFor(s: AnyState, seat: number): AnyState;
  /** Sonuç başarı oranına (masalar) işlenir mi; Word 101'in kendi çetelesi var. */
  rated: boolean;
}

// ---- Word Okey ----------------------------------------------------------
const okey: OnlineGame = {
  create(seats, cfg, seed, lang) {
    setGameLang(lang);
    return newGame(seats.map((s) => s.name), seats.map((s) => s.bot), cfg.hands, seed, cfg.minWord, cfg.openNeed);
  },
  runBots(state: GameState, cfg) {
    setGameLang(state.lang);
    const dict = dictFor(state.lang);
    let guard = 0;
    while ((state.phase === "draw" || state.phase === "play") && state.players[state.current].isBot) {
      // Bilgisayar hamlesinde beklenmedik bir hata olursa masa takılmasın: süre dolmuş gibi oynanır
      try {
        state = botStep(dict, state, cfg.level as BotLevel);
      } catch (e) {
        console.error("botStep", e);
        state = timeoutMove(state);
      }
      if (++guard > 400) break;
    }
    return state;
  },
  act(state: GameState, raw) {
    const action = raw as Action;
    setGameLang(state.lang);
    const dict = dictFor(state.lang);
    try {
      const next = (() => {
        switch (action?.type) {
          case "drawDeck": return drawFromDeck(state);
          case "drawDiscard": return drawFromDiscard(state);
          case "open": return openHand(dict, state, action.specs);
          case "lay": return layWord(dict, state, action.spec);
          case "extend": return extendWord(dict, state, action.wordId, action.side, action.spec);
          case "discard": return discardTile(state, action.tileId);
          default: return fail("badRequest", {}, "invalid-argument");
        }
      })();
      return { next, manual: action?.type === "discard" };
    } catch (e) {
      if (e instanceof GameError) fail(e.code, e.params);
      throw e;
    }
  },
  timeout(state: GameState) {
    setGameLang(state.lang);
    if (state.phase === "handOver") return { next: dealHand(state), auto: false };
    if (state.phase === "draw" || state.phase === "play") return { next: timeoutMove(state), auto: true };
    return null;
  },
  awaiting: (s: GameState) => s.phase === "draw" || s.phase === "play",
  current: (s: GameState) => s.current,
  over: (s: GameState) => s.phase === "gameOver",
  noWinner: (s: GameState) => noWinnerGame(s),
  outcome: (s: GameState, seat) => gameOutcome(s, gameWinners(s), seat),
  payout: (cfg, s: GameState, seat) => payout(cfg, gameWinners(s), seat, colorWinsOf(s, seat), topScorerBonus(cfg, s, seat)),
  deadline(s: GameState, now, cfg) {
    if (s.phase === "handOver") return now + HAND_BREAK_MS;
    if (s.phase === "draw" || s.phase === "play") return now + turnSecondsFor(cfg) * 1000;
    return null;
  },
  view: (s: GameState, seats) => publicView(s, seats),
  rack: (s: GameState, i) => s.players[i].rack,
  setBot: (s: GameState, i) => { s.players[i].isBot = true; },
  nextHand: (s: GameState) => (s.phase === "handOver" ? (setGameLang(s.lang), dealHand(s)) : null),
  winFor(next: GameState, winSeat) {
    const scores = next.players.map((_, i) => (i === winSeat ? 100 : 0));
    const result = { winner: winSeat, colorWin: null, scores, reason: "finished" as const };
    return { ...next, phase: "gameOver", lastResult: result, results: [...(next.results ?? []), result], history: [...next.history, scores] };
  },
  rated: true,
};

// ---- Word 101 (iki kişilik puan oyunu) -------------------------------------
const w101: OnlineGame = {
  create(seats, cfg, seed, lang) {
    setGameLang(lang);
    return newDuel([seats[0].name, seats[1].name], [seats[0].bot, seats[1].bot], seed, cfg.minWord);
  },
  runBots(state: GameState, cfg) {
    setGameLang(state.lang);
    const dict = dictFor(state.lang);
    for (let guard = 0; state.phase === "play" && state.players[state.current].isBot && guard < 400; guard++) {
      try {
        state = duelBotStep(dict, state, cfg.level as BotLevel);
      } catch (e) {
        console.error("duelBotStep", e);
        state = duelAutoMove(state);
      }
    }
    return state;
  },
  act(state: GameState, raw) {
    const a = raw as Action;
    setGameLang(state.lang);
    const dict = dictFor(state.lang);
    try {
      const next = (() => {
        switch (a?.type) {
          case "drawDeck": return duelDraw(state);
          case "drawDiscard": return duelTake(state);
          case "open": return duelOpen(dict, state, a.specs);
          case "extend": return duelExtend(dict, state, a.wordId, a.side, a.spec);
          case "discard": return duelDiscard(state, a.tileId);
          case "endTurn": return duelEndTurn(state);
          case "pass": return duelPass(state);
          default: return fail("badRequest", {}, "invalid-argument");
        }
      })();
      return { next, manual: next.current !== state.current || next.phase === "gameOver" };
    } catch (e) {
      if (e instanceof GameError) fail(e.code, e.params);
      throw e;
    }
  },
  timeout(state: GameState) {
    if (state.phase !== "play") return null;
    setGameLang(state.lang);
    return { next: duelAutoMove(state), auto: true };
  },
  awaiting: (s: GameState) => s.phase === "play",
  current: (s: GameState) => s.current,
  over: (s: GameState) => s.phase === "gameOver",
  // Berabere (eşit puan) ya da deste ikinci kez bitti: kazanan yok, girişler iade
  noWinner: (s: GameState) => s.phase === "gameOver" && (s.lastResult?.winner ?? null) === null,
  outcome: () => null,
  payout: (cfg, s: GameState, seat) => (s.phase === "gameOver" && s.lastResult?.winner === seat ? winnerPrize(cfg) : 0),
  deadline: (s: GameState, now, cfg) => (s.phase === "play" ? now + turnSecondsFor(cfg) * 1000 : null),
  view: (s: GameState, seats) => publicView(s, seats),
  rack: (s: GameState, i) => s.players[i].rack,
  setBot: (s: GameState, i) => { s.players[i].isBot = true; },
  winFor(s: GameState, seat) {
    const scores = s.players.map((_, i) => (i === seat ? 150 : 0));
    const result = { winner: seat, colorWin: null, scores, laidPoints: scores, rackPoints: s.players.map(() => 0), bonus: 0, reason: "finished" as const };
    return { ...s, phase: "gameOver", lastResult: result, results: [...(s.results ?? []), { winner: seat, colorWin: null }], history: [...s.history, scores] };
  },
  rated: false,
};

// ---- Uzay ve Çiftetelli (çek-at) ------------------------------------------
function matchGame(id: MatchGameId): OnlineGame {
  const R = MATCH_RULES[id];
  type S = CState<string>;
  const run = (s: S) => {
    for (let guard = 0; s.phase !== "over" && s.players[s.current].bot && guard < 400; guard++) s = R.botStep(s);
    return s;
  };
  return {
    create: (seats, _cfg, seed) => R.newGame(seats.map((s) => s.name), seats.map((s) => s.bot), seed),
    runBots: (s: S) => run(s),
    act(s: S, raw) {
      const a = raw as MatchAction;
      try {
        const next = a?.type === "draw" ? R.draw(s) : a?.type === "take" ? R.take(s) : a?.type === "discard" ? R.discard(s, Number(a.tileId)) : fail("badRequest", {}, "invalid-argument");
        // Sırasını kendi eliyle tamamladı (Çiftetelli'de işe yarayan taşı alınca taş atmadan sıra geçer)
        return { next, manual: next.current !== s.current || next.phase === "over" };
      } catch (e) {
        if (e instanceof MatchError) fail(`ct_${e.message}`);
        throw e;
      }
    },
    timeout(s: S) {
      if (s.phase === "over") return null;
      // Süre dolunca: taş çekilir ve atılır (sıra bir sonrakine geçene kadar)
      const who = s.current;
      let next = s;
      for (let k = 0; k < 3 && next.phase !== "over" && next.current === who; k++) next = R.autoStep(next);
      return { next, auto: true };
    },
    awaiting: (s: S) => s.phase !== "over",
    current: (s: S) => s.current,
    over: (s: S) => s.phase === "over",
    noWinner: (s: S) => s.phase === "over" && (s.winner === null || s.winner === undefined),
    outcome: (s: S, seat) => (s.phase !== "over" || s.winner === null || s.winner === undefined ? null : s.winner === seat ? "won" : "lost"),
    payout: (cfg, s: S, seat) => (s.phase === "over" && s.winner === seat ? winnerPrize(cfg) : 0),
    deadline: (s: S, now, cfg) => (s.phase === "over" ? null : now + turnSecondsFor(cfg) * 1000),
    view: (s: S) => matchView(s),
    rack: (s: S, i) => s.players[i].rack,
    setBot: (s: S, i) => { s.players[i].bot = true; },
    winFor: (s: S, seat) => ({ ...s, phase: "over", winner: seat }),
    rated: true,
  };
}

// ---- Pişti (2 kişilik kâğıt oyunu) ----------------------------------------
const pisti: OnlineGame = {
  create: (seats, _cfg, seed) => newPisti(seats.map((s) => s.name), seats.map((s) => s.bot), seed),
  runBots(s: PState) {
    for (let guard = 0; s.phase !== "over" && s.players[s.current].bot && guard < 100; guard++) s = pistiBot(s);
    return s;
  },
  act(s: PState, raw) {
    const a = raw as { type?: string; cardId?: number };
    try {
      if (a?.type !== "play") return fail("badRequest", {}, "invalid-argument");
      return { next: playCard(s, Number(a.cardId)), manual: true };
    } catch (e) {
      if (e instanceof MatchError) fail(`ct_${e.message}`);
      throw e;
    }
  },
  timeout: (s: PState) => (s.phase === "over" ? null : { next: pistiAuto(s), auto: true }),
  awaiting: (s: PState) => s.phase !== "over",
  current: (s: PState) => s.current,
  over: (s: PState) => s.phase === "over",
  noWinner: (s: PState) => s.phase === "over" && (s.winner === null || s.winner === undefined),
  outcome: (s: PState, seat) => (s.phase !== "over" || s.winner === null || s.winner === undefined ? null : s.winner === seat ? "won" : "lost"),
  payout: (cfg, s: PState, seat) => (s.phase === "over" && s.winner === seat ? winnerPrize(cfg) : 0),
  deadline: (s: PState, now, cfg) => (s.phase === "over" ? null : now + turnSecondsFor(cfg) * 1000),
  view: (s: PState) => pistiView(s),
  rack: (s: PState, i) => s.players[i].hand,
  setBot: (s: PState, i) => { s.players[i].bot = true; },
  winFor: (s: PState, seat) => ({ ...s, phase: "over", winner: seat }),
  rated: true,
};

// ---- Batak (4 kişilik, ihaleli; 4 el) --------------------------------------
const batakTurn = (s: BState) => s.phase === "bid" || s.phase === "trump" || s.phase === "play";
const batak: OnlineGame = {
  create: (seats, _cfg, seed) => newBatak(seats.map((s) => s.name), seats.map((s) => s.bot), seed),
  runBots(s: BState) {
    for (let guard = 0; batakTurn(s) && s.players[s.current].bot && guard < 400; guard++) s = batakBot(s);
    return s;
  },
  act(s: BState, raw) {
    const a = raw as { type?: string; n?: number; suit?: Suit; cardId?: number };
    try {
      const next = a?.type === "bid" ? placeBid(s, Number(a.n)) : a?.type === "trump" ? chooseTrump(s, a.suit as Suit)
        : a?.type === "play" ? batakPlay(s, Number(a.cardId)) : fail("badRequest", {}, "invalid-argument");
      return { next, manual: true };
    } catch (e) {
      if (e instanceof MatchError) fail(`ct_${e.message}`);
      throw e;
    }
  },
  timeout(s: BState) {
    if (s.phase === "over") return null;
    // El arası bitti: sonraki el dağıtılır; oyun sırasında süre dolunca bilgisayar yerine oynar
    return s.phase === "handEnd" ? { next: batakNextHand(s), auto: false } : { next: batakBot(s), auto: true };
  },
  awaiting: batakTurn,
  current: (s: BState) => s.current,
  over: (s: BState) => s.phase === "over",
  noWinner: (s: BState) => s.phase === "over" && (s.winner === null || s.winner === undefined),
  outcome: (s: BState, seat) => (s.phase !== "over" || s.winner === null || s.winner === undefined ? null : s.winner === seat ? "won" : "lost"),
  payout: (cfg, s: BState, seat) => (s.phase === "over" && s.winner === seat ? winnerPrize(cfg) : 0),
  deadline: (s: BState, now, cfg) => (s.phase === "over" ? null : s.phase === "handEnd" ? now + HAND_BREAK_MS : now + turnSecondsFor(cfg) * 1000),
  view: (s: BState) => batakView(s),
  rack: (s: BState, i) => s.players[i].hand,
  setBot: (s: BState, i) => { s.players[i].bot = true; },
  nextHand: (s: BState) => (s.phase === "handEnd" ? batakNextHand(s) : null),
  winFor: (s: BState, seat) => ({ ...s, phase: "over", winner: seat }),
  rated: true,
};

const GAMES: Record<string, OnlineGame> = { okey, w101, uzay: matchGame("uzay"), cifte: matchGame("cifte"), pisti, batak };
/** Masanın oyunu. */
export function gameFor(cfg: TableConfig): OnlineGame {
  return GAMES[gameOf(cfg)] ?? fail("badRequest", {}, "invalid-argument");
}
