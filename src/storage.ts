import type { BotLevel } from "./game/bot";
import { containsLink } from "../functions/src/profanity";
import { containsContact } from "../functions/src/contact";
import type { GameState } from "./game/engine";
import { LANGS, LangCode, detectLang } from "./game/lang";

export interface Settings {
  /** Boşsa dilin varsayılan adı kullanılır ("Sen", "You"…). */
  name: string;
  hands: number;
  level: BotLevel;
  speed: "yavas" | "normal" | "hizli";
  /** Arayüz dili. */
  uiLang: LangCode;
  /** Kelime oyununun dili (alfabe, taşlar, sözlük). */
  gameLang: LangCode;
  /** Hamle süresi (saniye); 0 = kapalı. */
  turnSeconds: number;
  /** Hamle süresi ayarının taşıma sürümü (2 = 45 sn varsayılanı). */
  timerV?: number;
  /** Son saniyelerde tık sesi. */
  sound: boolean;
  /** Son saniyelerde titreşim. */
  vibration: boolean;
  /** Diğer oyuncuların hazır mesaj/emojilerini göster. */
  chat: boolean;
  /** Menülerde giriş müziği. */
  music: boolean;
  /** Profil fotoğrafı gösterilsin mi (kapalıysa baş harf). */
  showPhoto?: boolean;
  /** Arkadaşlardan oyun daveti alınsın mı. */
  invites?: boolean;
  /** Bildirimler: düelloda sıra gelince telefona ve ana menüye işaret (varsayılan açık). */
  notify?: boolean;
  /** Davetle kurulan (özel) masalarda sohbet. `chat` ise rastgele masalardaki sohbettir. */
  chatInvite?: boolean;
}

/** Hamle süresi: bütün masalarda 60 sn (turnSecondsFor). */
export { TABLE_TURN_SECONDS } from "./economy/config";

function deviceLang(): LangCode {
  try {
    return detectLang(navigator.languages ?? [navigator.language]);
  } catch {
    return "en";
  }
}

export function defaultSettings(): Settings {
  const ui = deviceLang();
  return { name: "", hands: 5, level: "orta", speed: "normal", uiLang: ui, gameLang: LANGS[ui].playable ? ui : "en", turnSeconds: 60, timerV: 3, sound: true, vibration: true, chat: true, music: true, showPhoto: true, invites: true, chatInvite: true };
}

const KEY_SETTINGS = "cinali.settings";
const KEY_GAME = "cinali.game";

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* depolama kullanılamıyor; oyun yine de çalışır */
  }
}

export const loadSettings = (): Settings => {
  const s = { ...defaultSettings(), ...(read<Partial<Settings>>(KEY_SETTINGS) ?? {}) };
  if (!(s.uiLang in LANGS)) s.uiLang = "en";
  if (!LANGS[s.gameLang]?.playable) s.gameLang = "en";
  // Eski sürümlerin varsayılan adı
  if (s.name === "Sen") s.name = "";
  // Telefon numarası, sosyal medya hesabı ya da bağlantı içeren ad kullanılmaz
  if (s.name && (containsLink(s.name) || containsContact(s.name))) s.name = "";
  // Hamle süresi bütün masalarda 60 sn (ayardan değiştirilemez)
  if (s.timerV !== 3 || s.turnSeconds !== 60) {
    s.turnSeconds = 60;
    s.timerV = 3;
    write(KEY_SETTINGS, s);
  }
  return s;
};
export const saveSettings = (s: Settings) => write(KEY_SETTINGS, s);

export interface SavedGame {
  /** Kimse bitiremedi: giriş ücreti yeni oyuna aktarılır (çıkılırsa iade). */
  carry?: boolean;
  version: 2;
  state: GameState;
  settings: Settings;
  /** Çipli masada oynanıyorsa masa kimliği. */
  tableId?: string;
  /** Oyun başladığındaki giriş ücreti ve birinciye ödül (fiyat değişse de bu oyun eski fiyatla biter). */
  entry?: number;
  prize?: number;
  /** Word 101 Masa 2'de oynanıyor (giriş ücretleri Masa 1 ile çakışabildiği için ayrıca tutulur). */
  duel2?: boolean;
  /** Masa ödülü ödendi mi (iki kez ödenmesin). */
  /** Bonus çipi ödenmiş el sayısı (kazanılan her el için). */
  handChipsPaid?: number;
  settled?: boolean;
  /** Ödenen çip (oyun sonu ekranı için). */
  payout?: number;
}

export const loadGame = (): SavedGame | null => {
  const g = read<SavedGame>(KEY_GAME);
  // Eski puanlama (en düşük kazanır) ile başlamış oyun: puanlar yeni sisteme
  // (en yüksek kazanır) uysun diye işaretleri çevrilir.
  if (g?.state && !g.state.results && g.state.history?.length) {
    g.state.history = g.state.history.map((h) => h.map((v) => -v));
    g.state.results = [];
  }
  return g && g.version === 2 && typeof g.state?.lang === "string" ? g : null;
};
export const saveGame = (g: SavedGame | null) => write(KEY_GAME, g);

/**
 * Word 101: aynı anda tek düello oynanır. Oyundan çıkınca yarım kalan düello burada bekler;
 * Word 101 düğmesine dokununca kaldığı yerden açılır. (Eski sürümden kalan birden çok
 * bekleyen düello olabilir: sırayla açılır.)
 */
const KEY_DUELS = "wordokey.duelsActive";
/** Eski sürüm: tek bekleyen düello (listeye taşınır). */
const KEY_DUEL_OLD = "wordokey.duelSaved";
const isActiveDuel = (g: SavedGame | null | undefined): g is SavedGame =>
  !!g && g.version === 2 && !!g.state?.duel && g.state.phase !== "gameOver";
export const loadParkedDuels = (): SavedGame[] => {
  let list = (read<SavedGame[]>(KEY_DUELS) ?? []).filter(isActiveDuel);
  const old = read<SavedGame>(KEY_DUEL_OLD);
  if (old) {
    if (isActiveDuel(old) && !list.some((g) => g.state.seed === old.state.seed)) list = [old, ...list];
    write(KEY_DUELS, list);
    write(KEY_DUEL_OLD, null);
  }
  return list;
};
/** Düelloyu bekleyen listeye koyar (aynı oyun varsa yerine yazar). */
export const parkDuel = (g: SavedGame) => {
  if (!isActiveDuel(g)) return;
  write(KEY_DUELS, [g, ...loadParkedDuels().filter((x) => x.state.seed !== g.state.seed)]);
};
/** Düelloyu bekleyen listeden çıkarır ve döndürür. */
export const unparkDuel = (seed: number): SavedGame | null => {
  const list = loadParkedDuels();
  const g = list.find((x) => x.state.seed === seed) ?? null;
  write(KEY_DUELS, list.filter((x) => x.state.seed !== seed));
  return g;
};

/** Word 101 Masa 2 oyunu mu? (Eski kayıtlarda işaret yok: o zaman Masa 2 girişleri 1.000 ve üzeriydi.) */
export const isDuel2 = (g: Pick<SavedGame, "duel2" | "entry">): boolean => g.duel2 ?? (g.entry ?? 0) >= 1000;
