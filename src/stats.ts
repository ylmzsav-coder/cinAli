/**
 * Oyuncu istatistikleri (cihazda saklanır). El ve oyun sonuçları App'teki
 * durum güncellemesinden bir kez işlenir; aynı el iki kez sayılmaz.
 */
import type { GameState } from "./game/engine";
import { gameWinners, placedValue, totals, wordString } from "./game/engine";
import { wordValue } from "./game/tiles";

export interface PlayerStats {
  /** Biten oyun (sonuna kadar oynanan). */
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  /** Birinciliği başka oyuncuyla paylaşılan oyun. */
  gamesDrawn: number;
  /** Bitmeden bırakılan oyun (teslim olma). */
  quits: number;
  /** En yüksek oyun puanı (oyun sonu toplamı). */
  bestGame: number;
  /** Hamle sayısı, hamle puanları toplamı ve en yüksek puanlı hamle. */
  moves: number;
  movePoints: number;
  bestMove: number;
  handsPlayed: number;
  handsWon: number;
  colorWins: number;
  /** Bütün ellerin puan toplamı. */
  totalPoints: number;
  /** Tek eldeki en yüksek puan. */
  bestHand: number;
  /** Yere açılan kelime sayısı. */
  wordsLaid: number;
  /** En değerli kelime. */
  bestWord: { word: string; value: number } | null;
  /** En uzun kelime. */
  longestWord: string | null;
  /** Çipli masada kazanılan çip. */
  chipsWon: number;
  /** İlk kayıt tarihi (ms). */
  since: number;
  /** Oyun türüne göre biten oyun sayısı (uzay, cifte); geri kalan oyunlar Word Okey masalarıdır. */
  byGame?: Record<string, number>;
}

const KEY = "wordokey.stats";
const DONE_KEY = "wordokey.stats.done";

export const emptyStats = (): PlayerStats => ({
  gamesPlayed: 0,
  gamesWon: 0,
  gamesLost: 0,
  gamesDrawn: 0,
  quits: 0,
  bestGame: 0,
  moves: 0,
  movePoints: 0,
  bestMove: 0,
  handsPlayed: 0,
  handsWon: 0,
  colorWins: 0,
  totalPoints: 0,
  bestHand: 0,
  wordsLaid: 0,
  bestWord: null,
  longestWord: null,
  chipsWon: 0,
  since: Date.now(),
});

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* depolama yoksa yok say */
  }
}

export function loadStats(): PlayerStats {
  const s = { ...emptyStats(), ...(read<Partial<PlayerStats>>(KEY) ?? {}) };
  // Eski "teslim olma" kayıtları artık yenilgi sayılır (bir kez taşınır)
  // En uzun kelime, en yüksek puanlı kelimeden daha değerliyse o da rekor puanlı kelimedir
  // (aynı kelime iki rekorda birden görünür)
  if (s.longestWord) {
    try {
      const v = wordValue(s.longestWord);
      if (v > 0 && (!s.bestWord || v > s.bestWord.value)) s.bestWord = { word: s.longestWord, value: v };
    } catch {
      /* başka dilin harfleri: atla */
    }
  }
  // Eski beraberlikler artık galibiyet sayılır (bir kez taşınır)
  if (s.quits > 0 || s.gamesDrawn > 0) {
    s.gamesPlayed += s.quits;
    s.gamesLost += s.quits;
    s.quits = 0;
    s.gamesWon += s.gamesDrawn;
    s.gamesDrawn = 0;
    write(KEY, s);
  }
  return s;
}

/** İşlenmiş el ve oyunlar: "seed:el" ve "seed:oyun". */
function loadDone(): string[] {
  return read<string[]>(DONE_KEY) ?? [];
}

/**
 * Yeni biten elleri ve oyunu istatistiğe işler (yalnızca oyuncu 0 = siz).
 * Bir eli bitirmeden önce yerdeki sizin kelimeleriniz sayılır.
 */
export function recordProgress(state: GameState, payout?: number) {
  const results = state.results ?? [];
  const done = new Set(loadDone());
  const s = loadStats();
  let changed = false;
  results.forEach((r, i) => {
    const key = `${state.seed}:${i}`;
    if (done.has(key)) return;
    done.add(key);
    changed = true;
    const score = state.history[i]?.[0] ?? 0;
    s.handsPlayed++;
    s.totalPoints += score;
    s.bestHand = Math.max(s.bestHand, score);
    const me = state.players[0];
    s.moves += me.plays ?? 0;
    s.movePoints += me.points ?? 0;
    s.bestMove = Math.max(s.bestMove, me.bestPlay ?? 0);
    if (r.winner === 0) {
      s.handsWon++;
      if (r.colorWin) s.colorWins++;
    }
    // Son elin kelimeleri hâlâ yerde: sizin açtıklarınız
    if (i === results.length - 1) {
      for (const w of state.table.filter((x) => x.owner === 0)) {
        s.wordsLaid++;
        const word = wordString(w.tiles);
        const value = placedValue(w.tiles);
        if (!s.bestWord || value > s.bestWord.value) s.bestWord = { word, value };
        if (!s.longestWord || [...word].length > [...s.longestWord].length) s.longestWord = word;
      }
    }
  });
  const gameKey = `${state.seed}:oyun`;
  // Kimse bitiremedi (deste bitti): kazanan ya da kaybeden sayılmaz
  if (state.phase === "gameOver" && state.lastResult?.reason === "deckEmpty") {
    if (!done.has(gameKey)) { done.add(gameKey); changed = true; }
  } else if (state.phase === "gameOver" && !done.has(gameKey)) {
    done.add(gameKey);
    changed = true;
    s.gamesPlayed++;
    const winners = gameWinners(state);
    if (!winners.includes(0)) s.gamesLost++;
    else s.gamesWon++; // berabere biten oyun da kazanılmış sayılır
    s.bestGame = Math.max(s.bestGame, totals(state)[0]);
    if (payout && payout > 0) s.chipsWon += payout;
  }
  if (!changed) return;
  write(KEY, s);
  write(DONE_KEY, [...done].slice(-400));
}

/** Oyun bitmeden bırakıldı: oyundan çıkan oyuncu yenilmiş sayılır. Aynı oyun bir kez sayılır. */
export function recordQuit(state: GameState) {
  const done = new Set(loadDone());
  const key = `${state.seed}:oyun`;
  if (done.has(key) || state.phase === "gameOver") return;
  done.add(key);
  const s = loadStats();
  s.gamesPlayed++;
  s.gamesLost++;
  write(KEY, s);
  write(DONE_KEY, [...done].slice(-400));
}

/**
 * Word Okey dışındaki oyunların (Word 101, Çifte Telli, Uzay) sonucu da aynı başarı
 * oranına işlenir: hepsi tek çatı altında. Aynı oyun (key) bir kez sayılır.
 */
export function recordMatch(key: string, won: boolean, payout = 0) {
  const done = new Set(loadDone());
  if (done.has(key)) return;
  done.add(key);
  const s = loadStats();
  s.gamesPlayed++;
  if (won) s.gamesWon++;
  else s.gamesLost++;
  if (won && payout > 0) s.chipsWon += payout;
  // "uzay:seed" → uzay: Akış'taki "en çok oynadığı oyun" için oyun türü ayrıca sayılır
  const game = key.split(":")[0];
  s.byGame = { ...(s.byGame ?? {}), [game]: (s.byGame?.[game] ?? 0) + 1 };
  write(KEY, s);
  write(DONE_KEY, [...done].slice(-400));
}

/**
 * Oyun skoruna işlenmeyen oyun (Pişti, kullanıcının kararı Aralık 2026): oynanan/kazanılan oyun, başarı oranı ve
 * kazanılan çip değişmez, liderlik listelerine girmez. Yalnızca "en çok oynadığı oyun" için oyun türü sayılır.
 */
export function recordUnscored(key: string) {
  const done = new Set(loadDone());
  if (done.has(key)) return;
  done.add(key);
  const s = loadStats();
  const game = key.split(":")[0];
  s.byGame = { ...(s.byGame ?? {}), [game]: (s.byGame?.[game] ?? 0) + 1 };
  write(KEY, s);
  write(DONE_KEY, [...done].slice(-400));
}

/** Ortalama hamle puanı (iki ondalık). */
export const avgMove = (s: PlayerStats) => (s.moves ? s.movePoints / s.moves : 0);

/** Kazanma oranı (yüzde, tam sayı). */
export const winRate = (won: number, played: number) => (played ? Math.round((won / played) * 100) : 0);

/** Çevrimiçi modda sunucudaki oyun sayıları (Sosyete şartı sunucuda bunlarla denetlenir). */
let serverCounts: { played: number; won: number; chipsWon: number } | null = null;
export function setServerCounts(played: number, won: number, chipsWon = 0) {
  serverCounts = { played, won, chipsWon };
}

/** Hayatı boyunca masalardan kazandığı toplam çip (çevrimiçi: sunucu, değilse bu cihaz). */
export function myChipsWon(): number {
  return serverCounts ? serverCounts.chipsWon : loadStats().chipsWon ?? 0;
}

/**
 * Oyuncunun başarı oranı (yüzde), kazanılan ve oynanan oyun sayısı. Çevrimiçi modda
 * sunucudaki sayılar, değilse bu cihazdaki istatistik kullanılır.
 */
export function myRate(): { rate: number; won: number; played: number } {
  if (serverCounts) return { rate: winRate(serverCounts.won, serverCounts.played), won: serverCounts.won, played: serverCounts.played };
  const s = loadStats();
  return { rate: winRate(s.gamesWon, s.gamesPlayed), won: s.gamesWon, played: s.gamesPlayed };
}

// ---- Word 101 çetelesi (masalardaki başarı oranına karışmaz) ----
export interface DuelStats {
  played: number;
  won: number;
  lost: number;
  drawn: number;
  bestScore: number;
}
const DUEL_KEY = "wordokey.duelStats";
const DUEL_DONE_KEY = "wordokey.duelStats.done";
export function loadDuelStats(): DuelStats {
  return { played: 0, won: 0, lost: 0, drawn: 0, bestScore: 0, ...(read<Partial<DuelStats>>(DUEL_KEY) ?? {}) };
}
/** Biten düelloyu çeteleye bir kez işler (oyuncu 0 = siz). */
/** Biten düello kaydı ("Biten oyunlarım" listesi). */
export interface DuelRecord {
  id: string;
  opp: string;
  level?: string;
  me: number;
  them: number;
  /** "won" | "lost" | "drawn"; teslim olunduysa resigned. */
  result: "won" | "lost" | "drawn";
  resigned?: boolean;
  /** 36 saat içinde hamle yapılmadı. */
  timedOut?: boolean;
  endedAt: number;
}
const DUEL_HISTORY_KEY = "wordokey.duelHistory";
const DUEL_HISTORY_MAX = 100;
export const loadDuelHistory = (): DuelRecord[] => read<DuelRecord[]>(DUEL_HISTORY_KEY) ?? [];
/** Seçilen kayıtları siler (ids verilmezse hepsini). */
export function deleteDuelHistory(ids?: string[]) {
  const keep = ids ? loadDuelHistory().filter((r) => !ids.includes(r.id)) : [];
  write(DUEL_HISTORY_KEY, keep);
}

export function recordDuel(state: GameState, resigned = false, level?: string) {
  // Teslim olunan düello bitmemiş olsa da yenilgi sayılır
  if (!state.duel || (!resigned && (state.phase !== "gameOver" || !state.lastResult))) return;
  const done = read<string[]>(DUEL_DONE_KEY) ?? [];
  const key = String(state.seed);
  if (done.includes(key)) return;
  const s = loadDuelStats();
  const w = resigned ? 1 : state.lastResult!.winner;
  s.played++;
  if (w === null) s.drawn++;
  else if (w === 0) s.won++;
  else s.lost++;
  s.bestScore = Math.max(s.bestScore, state.players[0].points ?? 0);
  write(DUEL_KEY, s);
  write(DUEL_DONE_KEY, [...done.slice(-200), key]);
  // Genel başarı oranına da işlenir (berabere: birinciliği paylaşan kazanmış sayılır, masalardaki gibi)
  recordMatch(`duel:${key}`, w !== 1 && (w === 0 || w === null));
  const rec: DuelRecord = {
    id: key,
    opp: state.players[1]?.name ?? "",
    level,
    me: state.players[0].points ?? 0,
    them: state.players[1]?.points ?? 0,
    result: w === null ? "drawn" : w === 0 ? "won" : "lost",
    ...(resigned ? { resigned: true } : {}),
    ...(state.lastResult?.reason === "timeout" ? { timedOut: true } : {}),
    endedAt: Date.now(),
  };
  write(DUEL_HISTORY_KEY, [rec, ...loadDuelHistory().filter((r) => r.id !== key)].slice(0, DUEL_HISTORY_MAX));
}
/** Galibiyet oranı (yüzde): kazanılan / oynanan. */
export const duelRate = (s: DuelStats) => (s.played ? Math.round((s.won / s.played) * 100) : 0);
