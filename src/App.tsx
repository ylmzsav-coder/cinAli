import { SETTINGS_EVENT, ensurePhotoChecked, loadPhoto } from "./ui/Profile";
import { WordNumber } from "./ui/WordNumber";
import { BACK_EVENT, setupBackButton } from "./backButton";
import { useCallback, useEffect, useRef, useState } from "react";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { PLAYERS_PER_TABLE, TableConfig, duelTable, friendTableForRate, matchTable, noWinnerGame, payout, rateAllows, topScorerBonus, tableById, turnSecondsFor, winnerPrize } from "./economy/tables";
import { DUEL_TURN_SECONDS, TABLE_TURN_SECONDS, matchStakes } from "./economy/config";
import { isOwner, wallet } from "./economy/wallet";
import { Dictionary } from "./game/dictionary";
import { GAME_HANDS, GameState, colorWinsOf, newGame, gameWinners } from "./game/engine";
import { LangCode, setGameLang } from "./game/lang";
import { CLOUD, currentUser, firestore } from "./online/cloud";
import { loadDictionary } from "./online/dicts";
import { botNames, setUiLang, t } from "./i18n";
import { SavedGame, Settings, isDuel2, loadGame, loadParkedDuels, loadSettings, parkDuel, saveGame, unparkDuel, saveSettings } from "./storage";
import { Game } from "./ui/Game";
import { DuelSetup, Hub, Practice } from "./ui/Menu";
import { Uzay } from "./ui/Uzay";
import { Pisti } from "./ui/Pisti";
import { Tavla } from "./ui/Tavla";
import { Batak } from "./ui/Batak";
import { tableLabel } from "./ui/tableLabel";
import { NumOkey } from "./ui/NumOkey";
import { Cifte } from "./ui/Cifte";
import { newDuel } from "./game/duel";
import { onDuelNotificationTap, syncDuelNotifications } from "./duelNotify";
import { onPushTap, syncPush } from "./push";
import { DUEL_STAKES, DUEL_PRIZE, DUEL2_MIN_RATE, DUEL2_STAKES } from "./economy/config";
import { PortraitHint, RotateHint, Splash } from "./ui/Splash";
import type { TwoMode } from "./ui/TwoPlayer";
import { enterFullscreenLandscape } from "./display";
import { startMusic, stopMusic } from "./music";
import { flushFeedback } from "./feedbackBox";
import { isAdult } from "./age";
import { rateBlockMessage } from "./ui/rateBlock";
import { myRate, recordDuel, recordProgress, recordQuit, setServerCounts } from "./stats";
import { OnlineTable, type OnlineEntry } from "./ui/OnlineTable";
import { Terms } from "./ui/Terms";
import { Admin } from "./ui/Admin";
import { Rules } from "./ui/Rules";
import { TableLobby } from "./ui/Lobby";
import { startHeartbeat } from "./online/social";
import { syncPhoto } from "./online/feed";
import { Shop } from "./ui/Shop";
import { Tables } from "./ui/Tables";

type Screen = "hub" | "practice" | "duel" | "duel2" | "uzay" | "cifte" | "pisti" | "tavla" | "batak" | "numokey" | "okey101" | "tables" | "shop" | "rules" | "game" | "online" | "lobby" | "terms" | "privacy" | "community" | "licenses" | "admin" | "wordnum";

const paidGames = new Set<number>();

/**
 * Çipli masa bittiyse ödülü BİR KEZ öder. Önce "ödendi" işareti kaydedilir,
 * sonra çip eklenir; aynı oyun için tekrar çağrılırsa (React'in çift
 * çağrısı, sayfa yenileme vb.) ikinci kez ödeme yapılmaz.
 */
/** Oyunun kendi fiyatıyla masa: oyun başladığındaki giriş ücreti ve ödül geçerlidir. */
function tableOf(saved: SavedGame | null): TableConfig | undefined {
  const tb = tableById(saved?.tableId);
  if (!tb || !saved) return tb;
  return { ...tb, entry: saved.entry ?? tb.entry, prize: saved.prize ?? tb.prize };
}

/** Fiyatlar değişmeden önce başlamış (kaydında fiyat olmayan) oyunlar eski fiyatla biter. */
const OLD_PRICES: Record<string, [number, number]> = { usta: [500, 2_000], usta5: [5_000, 20_000], ozel2u: [250, 500], ozel2b: [500, 1_000] };

/** Word 101 ödemesi: kazanana ödül, berabere biterse giriş ücreti iade (ücretli düellolarda). */
function settleDuel(saved: SavedGame): SavedGame {
  if (saved.settled || saved.state.phase !== "gameOver" || !saved.entry) return saved;
  const stored = loadGame();
  if (paidGames.has(saved.state.seed) || (stored?.settled && stored.state.seed === saved.state.seed)) {
    return { ...saved, settled: true, payout: stored?.payout ?? saved.payout };
  }
  const w = saved.state.lastResult?.winner;
  const amount = w === 0 ? saved.prize ?? DUEL_PRIZE : w === null ? saved.entry : 0;
  const next = { ...saved, settled: true, payout: amount };
  paidGames.add(saved.state.seed);
  saveGame(next);
  if (amount > 0) wallet.add(amount, w === 0 ? "masa-odul" : "iade", "duel");
  return next;
}

function settle(saved: SavedGame): SavedGame {
  if (saved.state.duel) return settleDuel(saved);
  const table = tableOf(saved);
  if (!table || saved.settled || saved.state.phase !== "gameOver") return saved;
  const stored = loadGame();
  if (paidGames.has(saved.state.seed) || (stored?.settled && stored.state.seed === saved.state.seed)) {
    return { ...saved, settled: true, payout: stored?.payout ?? saved.payout };
  }
  // Kimse bitiremedi: ödeme yok, giriş ücreti yeni oyunda kullanılır (çıkarsa iade edilir)
  if (noWinnerGame(saved.state)) {
    const next = { ...saved, settled: true, payout: 0, carry: true };
    paidGames.add(saved.state.seed);
    saveGame(next);
    return next;
  }
  const colorWins = colorWinsOf(saved.state, 0);
  const amount = payout(table, gameWinners(saved.state), 0, colorWins, topScorerBonus(table, saved.state, 0));
  const next = { ...saved, settled: true, payout: amount };
  paidGames.add(saved.state.seed);
  saveGame(next);
  if (amount > 0) wallet.add(amount, "masa-odul", table.id);
  return next;
}


/** Oturum içinde açılış ekranı geçildi mi (yenilemede menüye dönmek için). */
const STARTED_KEY = "wordokey.started";

export function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  setUiLang(settings.uiLang);

  const [screen, setScreen] = useState<Screen>("hub");
  /** Oyun isteğinden açılan Tavla / Okey: "Arkadaşla oyna" bekleme masasıyla başlar */
  const [friendStart, setFriendStart] = useState(false);
  /** Mağazadan geri dönülecek ekran (oyundan açılınca oyuna döner). */
  const [shopBack, setShopBack] = useState<Screen>("hub");
  /** İzlenen arkadaş masası. */
  /** Bekleme masasındaki (oyun başlamadan önce) masa. */
  const [lobbyTable, setLobbyTable] = useState<TableConfig | null>(null);
  // Açılış ekranı (dokunmadan tam ekran/müzik başlatılamaz)
  // Aynı oturumda sayfa yenilenirse (ör. yeni sürüm yüklenince) açılışa geri dönülmez
  const [started, setStarted] = useState(() => {
    try {
      return sessionStorage.getItem(STARTED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [saved, setSaved] = useState<SavedGame | null>(() => {
    let g = loadGame();
    // Fiyatı kayıtlı olmayan (güncellemeden önce başlamış) Sosyete / Teke Tek oyunu eski fiyatla biter
    if (g?.tableId && g.entry === undefined && OLD_PRICES[g.tableId] && !(g.settled && !g.carry)) {
      const [entry, prize] = OLD_PRICES[g.tableId];
      g = { ...g, entry, prize };
      saveGame(g);
    }
    // Eski sürümün hatası: 4 kişilik masada (Çayhane, Sosyete) 2 kişilik başlamış, bitmemiş oyun
    // silinir ve giriş ücreti iade edilir; masaya yeniden oturulunca 4 kişilik başlar.
    // Kaldırılan VIP Oda'da yarım kalmış oyun: giriş iade edilir, oyun silinir
    if (g?.tableId?.startsWith("vip")) {
      if (g.state.phase !== "gameOver" && !g.settled) wallet.add(g.entry ?? 100, "iade", g.tableId);
      saveGame(null);
      return null;
    }
    const tb = tableById(g?.tableId);
    if (g && tb && g.state.phase !== "gameOver" && g.state.players.length !== (tb.players ?? PLAYERS_PER_TABLE)) {
      wallet.add(g.entry ?? tb.entry, "iade", tb.id);
      saveGame(null);
      return null;
    }
    return g ? settle(g) : null;
  });
  const [dict, setDict] = useState<Dictionary | null>(null);
  // Yeni sürüm yalnızca menüdeyken (oyun dışında) yenilenerek yüklenir (main.tsx)
  useEffect(() => {
    document.documentElement.dataset.screen = started ? screen : "splash";
  }, [screen, started]);
  const [loadError, setLoadError] = useState(false);
  /** Çevrimiçi modda oturulan masa (menüden dönülebilir). */
  const [online, setOnline] = useState<OnlineEntry | null>(null);

  // Davet linki: ...#join=KOD
  useEffect(() => {
    if (!CLOUD) return;
    const m = location.hash.match(/join=([A-Za-z0-9]{6})/);
    if (!m) return;
    history.replaceState(null, "", location.pathname + location.search);
    setOnline({ kind: "join", code: m[1].toUpperCase() });
    setScreen("online");
  }, []);

  // Sunucu modu: oturum aç, kumbarayı başlat, yarım kalan masa varsa hatırla
  // Sunucu kurulduysa cihazda bekleyen şikâyet/öneri mesajlarını ilet
  useEffect(() => {
    void flushFeedback();
  }, []);

  useEffect(() => {
    if (!CLOUD) return;
    wallet.start?.(settings.name);
    currentUser()
      .then(async (u) => {
        // Başarı oranı sunucuda tutulur (Sosyete şartı): lobi ve uyarılar bu sayıları gösterir
        onSnapshot(doc(firestore(), "users", u.uid), (snap) => {
          const d = snap.data() ?? {};
          setServerCounts(Number(d.gamesPlayed ?? 0), Number(d.gamesWon ?? 0), Number(d.chipsWon ?? 0));
        }, () => {});
        const active = (await getDoc(doc(firestore(), "users", u.uid))).data()?.activeTable as string | undefined;
        if (!active) return;
        const tb = (await getDoc(doc(firestore(), "tables", active))).data();
        const cfg = tb && (tb.status === "waiting" || tb.status === "playing") ? tableById(tb.type) : undefined;
        if (cfg) setOnline((prev) => prev ?? { kind: "public", table: cfg });
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Oyun dili: süren bir oyun varsa onun dili, yoksa ayardaki kelime dili.
  const activeLang: LangCode = saved?.state.lang ?? settings.gameLang;
  setGameLang(activeLang);

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    loadDictionary(activeLang)
      .then((d) => alive && setDict(d))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [activeLang]);

  // Oyun masasındaki profil kartından değişen ayarlar
  useEffect(() => {
    const onChange = () => setSettings(loadSettings());
    window.addEventListener(SETTINGS_EVENT, onChange);
    return () => window.removeEventListener(SETTINGS_EVENT, onChange);
  }, []);
  const changeSettings = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };

  const update = useCallback((s: GameState) => {
    setSaved((prev) => {
      if (!prev) return prev;
      const next = settle({ ...prev, state: s });
      if (next.tableId) recordProgress(next.state, next.payout);
      // Word 101: ayrı çetele (masalardaki başarı oranına karışmaz)
      if (next.state.duel) recordDuel(next.state, false, next.settings.level);
      saveGame(next);
      return next;
    });
  }, []);

  const startGame = (s: Settings, table?: TableConfig) => {
    if (saved?.state.duel && saved.state.phase !== "gameOver") parkDuel(saved);
    setGameLang(s.gameLang);
    // Pratik (çipsiz) iki kişilik; çipli masalarda masanın oyuncu sayısı (belirtilmemişse 4: Çayhane, Sosyete)
    const size = table ? table.players ?? PLAYERS_PER_TABLE : 2;
    const bots = botNames();
    const names = [s.name || t("defaultName"), ...bots].slice(0, size);
    // Oyun tek el: taşlarını ilk bitiren olunca oyun biter
    const hands = table?.hands ?? GAME_HANDS;
    const g = newGame(names, names.map((_, i) => i > 0), hands, Date.now() % 1_000_000, table?.minWord, table?.openNeed);
    const next: SavedGame = {
      version: 2,
      state: g,
      settings: { ...s, level: table?.level ?? s.level, turnSeconds: table ? turnSecondsFor(table) : TABLE_TURN_SECONDS },
      tableId: table?.id,
      ...(table ? { entry: table.entry, prize: winnerPrize(table) } : {}),
    };
    setSaved(next);
    saveGame(next);
    setScreen("game");
  };

  /** Word 101: bilgisayara karşı, iki kişilik, giriş ücretli. */
  const startDuel = (s: Settings, opp?: string, entry: number = DUEL_STAKES[0].entry, second = false) => {
    const STAKES = second ? DUEL2_STAKES : DUEL_STAKES;
    const stake = STAKES.find((x) => x.entry === entry) ?? STAKES[0];
    // Aynı anda tek düello: yarım kalan varsa yeni oyun açılmaz, o oyun açılır
    if ((saved?.state.duel && saved.state.phase !== "gameOver") || loadParkedDuels().length) return openDuel();
    // Giriş ücreti: çip yetmezse mağazaya
    if (!wallet.spend(stake.entry, "masa-giris", "duel")) {
      setShopNotice(t("needChipsTable", { table: t(second ? "duel2Title" : "duelTitle"), need: stake.entry.toLocaleString(), have: wallet.snapshot.balance.toLocaleString() }));
      setShopBack("hub");
      setScreen("shop");
      return;
    }
    setGameLang(s.gameLang);
    const bots = botNames();
    const g = newDuel([s.name || t("defaultName"), opp || bots[Math.floor(Math.random() * bots.length)]], [false, true], Date.now() % 1_000_000, duelTable(stake.entry, second)?.minWord);
    const next: SavedGame = { version: 2, state: g, settings: { ...s, turnSeconds: 0, level: duelTable(stake.entry, second)?.level ?? (second ? "usta" : "orta") }, entry: stake.entry, prize: stake.prize, ...(second ? { duel2: true } : {}) };
    setSaved(next);
    saveGame(next);
    setScreen("game");
  };

  /** Word 101 "Otur" (cihazda): bekleme masasına geçmeden önce şartlar (başarı oranı, çip, yarım düello). */
  const canSitDuel = (entry: number, second = false) => {
    if ((saved?.state.duel && saved.state.phase !== "gameOver") || loadParkedDuels().length) { openDuel(); return false; }
    const me = myRate();
    if (second && !isOwner() && me.rate < DUEL2_MIN_RATE) {
      setRateBlock({ title: t("rateBlockTitleDuel2"), text: t("rateBlockTextDuel2", { need: DUEL2_MIN_RATE, rate: me.rate, played: me.played, won: me.won }) });
      return false;
    }
    if (wallet.snapshot.balance < entry) {
      setShopNotice(t("needChipsTable", { table: t(second ? "duel2Title" : "duelTitle"), need: entry.toLocaleString(), have: wallet.snapshot.balance.toLocaleString() }));
      setShopBack("hub");
      setScreen("shop");
      return false;
    }
    return true;
  };

  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [rateBlock, setRateBlock] = useState<{ title: string; text: string } | null>(null);
  /** Başarı oranı şartı (Sosyete %76, Teke Tek %50): karşılanmıyorsa nedeni uyarıyla söylenir. */
  const blockedByRate = (tb: TableConfig) => {
    const me = myRate();
    if (isOwner() || rateAllows(tb, me.rate, me.played)) return false; // sahip modunda şart yok
    setRateBlock(rateBlockMessage(tb, me));
    return true;
  };
  const sitAt = (tb: TableConfig) => {
    // Sosyete: başarı oranı %76'nın altındaki oyuncu oturamaz; nedeni uyarıyla söylenir
    if (blockedByRate(tb)) return;
    if (CLOUD) {
      // Giriş ücretini ve masayı sunucu yönetir
      setOnline({ kind: "public", table: tb });
      setScreen("online");
      return;
    }
    if (wallet.snapshot.balance < tb.entry) {
      setShopNotice(t("needChipsTable", { table: t(`table_${tb.id}` as "table_caylak"), need: tb.entry.toLocaleString(), have: wallet.snapshot.balance.toLocaleString() }));
      setShopBack("hub");
      setScreen("shop");
      return;
    }
    // Önce bekleme masası: boş koltuklara davet, süre dolunca bilgisayar oyuncuları
    setLobbyTable(tb);
    setScreen("lobby");
  };

  /** İki kişilik oda (Fifty Cent) ve Sosyete: rastgele oyuncu, arkadaşla (özel masa) ya da bilgisayara karşı. */
  const playTwo = (tb: TableConfig, mode: TwoMode) => {
    if (blockedByRate(tb)) return;
    if (mode === "random") return sitAt(tb);
    if (mode === "friend") {
      if (!CLOUD) return sitAt(tb); // bekleme masasında "+ DAVET ET"
      setOnline({ kind: "create", table: tb });
      setScreen("online");
      return;
    }
    // Bilgisayara karşı: beklemeden başlar
    if (CLOUD) {
      setOnline({ kind: "public", table: tb, bot: true });
      setScreen("online");
      return;
    }
    if (!wallet.spend(tb.entry, "masa-giris", tb.id)) {
      setShopBack("hub");
      setScreen("shop");
      return;
    }
    startGame(settings, tb);
  };

  /** Bekleme masasından oyuna: giriş ücreti şimdi alınır. */
  const startFromLobby = () => {
    const tb = lobbyTable;
    if (!tb || screen !== "lobby") return;
    setLobbyTable(null);
    if (!wallet.spend(tb.entry, "masa-giris", tb.id)) {
      setShopBack("hub");
      setScreen("shop");
      return;
    }
    startGame(settings, tb);
  };

  /** Kimse bitiremedi: aynı masada ücretsiz yeni oyun (giriş ücreti aktarılır). */
  const replayCarry = () => {
    const tb = tableOf(saved);
    if (!saved?.carry || !tb) return;
    saveGame(null);
    // Aktarılan ücret eski fiyattansa yeni oyun da o fiyatla oynanır
    startGame(settings, tb);
  };
  /** Kimse bitiremedi ve masadan çıkılıyor: giriş ücreti kesintisiz iade. */
  const leaveCarry = () => {
    const tb = tableOf(saved);
    if (saved?.carry && tb) wallet.add(tb.entry, "iade", tb.id);
    setSaved(null);
    saveGame(null);
    setScreen("hub");
  };

  /**
   * Oyun bitti, oyuncu masadan ayrılmadı: aynı masada yeni oyun. Giriş ücreti yeniden alınır;
   * çip yetmezse mağazaya, başarı oranı masanın şartının altına düştüyse uyarıyla menüye.
   */
  const continueGame = () => {
    const prev = saved;
    if (!prev || prev.state.phase !== "gameOver") return;
    const tb = tableOf(prev);
    setSaved(null);
    saveGame(null);
    if (prev.state.duel) return startDuel(prev.settings, prev.state.players[1]?.name, prev.entry, isDuel2(prev));
    // Pratik (çipsiz) masada yeni Pratik oyunu
    if (!tb) return startGame(prev.settings);
    if (blockedByRate(tb)) return setScreen("hub");
    if (!wallet.spend(tb.entry, "masa-giris", tb.id)) {
      setShopNotice(t("needChipsTable", { table: t(`table_${tb.id}` as "table_caylak"), need: tb.entry.toLocaleString(), have: wallet.snapshot.balance.toLocaleString() }));
      setShopBack("hub");
      setScreen("shop");
      return;
    }
    startGame(settings, tb);
  };

  /**
   * Düello odasına giriş: aynı anda tek düello oynanır. Yarım kalan düello varsa doğrudan kaldığı
   * yerden açılır; yoksa düello odası (yeni oyun) açılır. (Eski sürümde birden çok düello kenara
   * alınmış olabilir: sırayla, biri bitince öteki açılır.)
   */
  const hasActiveDuel = () => (!!saved?.state.duel && saved.state.phase !== "gameOver") || loadParkedDuels().length > 0;
  const openDuel = () => {
    if (saved?.state.duel && saved.state.phase !== "gameOver") return setScreen("game");
    const parked = loadParkedDuels()[0];
    if (parked) return resumeDuel(parked.state.seed);
    setScreen("duel");
  };
  /** Yarım düelloyu kaldığı yerden açar (bildirime dokununca da). */
  const resumeDuel = (seed: number) => {
    if (saved?.state.duel && saved.state.seed === seed && saved.state.phase !== "gameOver") return setScreen("game");
    const p0 = unparkDuel(seed);
    if (!p0) return;
    if (saved?.state.duel && saved.state.phase !== "gameOver" && saved.state.seed !== seed) parkDuel(saved);
    const g = settle(p0);
    setGameLang(g.state.lang);
    setSaved(g);
    saveGame(g);
    setScreen("game");
  };

  const finishGame = () => {
    if (saved?.carry) return leaveCarry();
    // Düellodan teslim olunca yenilgi düello çetelesine işlenir
    if (saved?.state.duel && saved.state.phase !== "gameOver") recordDuel(saved.state, true, saved.settings.level);
    // Çipli masada oyun bitmeden çıkılırsa yenilgi sayılır
    if (saved?.tableId) recordQuit(saved.state);
    setSaved(null);
    saveGame(null);
    setScreen("hub");
  };

  const activeTable = tableOf(saved);
  const inProgress = !!saved && saved.state.phase !== "gameOver";

  // Müzik: menülerde çalar, oyunda susar
  const inGame = screen === "game" || screen === "online";
  // Android geri tuşu: oyunda Game, menüde Hub karşılar; diğer ekranlar menüye döner
  useEffect(() => {
    void setupBackButton();
  }, []);
  useEffect(() => {
    const onBack = () => {
      if (screen === "game" || screen === "online" || screen === "hub" || screen === "uzay" || screen === "cifte" || screen === "pisti" || screen === "tavla" || screen === "batak" || screen === "numokey" || screen === "okey101") return;
      if (screen === "licenses") setScreen("rules");
      else setScreen("hub");
    };
    window.addEventListener(BACK_EVENT, onBack);
    return () => window.removeEventListener(BACK_EVENT, onBack);
  }, [screen]);
  // Düello bildirimleri: bekleyen düellolar için telefon bildirimleri (rakibin hamlesi, süre hatırlatması)
  useEffect(() => {
    void syncDuelNotifications(loadParkedDuels(), settings.notify !== false);
  }, [screen, saved?.state.seed, saved?.state.current, settings.notify]);
  // Bildirime dokununca o düello açılır
  const resumeRef = useRef(resumeDuel);
  resumeRef.current = resumeDuel;
  useEffect(() => onDuelNotificationTap((seed) => resumeRef.current(seed)), []);
  // Telefon bildirimleri (uygulama kapalıyken de): Bildirimler açıksa cihaz sunucuya bildirilir
  useEffect(() => {
    if (started) void syncPush(settings.notify !== false);
  }, [started, settings.notify, settings.uiLang]);
  // "Sıra sende" bildirimine dokununca o bekleyen oyun açılır (ana menüdeyken)
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const [pushTable, setPushTable] = useState<string | null>(null);
  useEffect(() => onPushTap((tableId) => setPushTable(tableId)), []);
  useEffect(() => {
    if (!pushTable || !started) return;
    setPushTable(null);
    if (screenRef.current !== "hub") return;
    setOnline({ kind: "resume", tableId: pushTable });
    setScreen("online");
  }, [pushTable, started]);
  // Çevrimiçi durumu (arkadaş listesindeki yeşil nokta)
  useEffect(() => {
    if (started) startHeartbeat(settings.name, settings.invites !== false);
  }, [started, settings.name, settings.invites]);
  // Profil fotoğrafı akışta görünsün: değişince (ya da "göster" kapanınca) sunucuya bildirilir
  useEffect(() => {
    // Eski sürümde denetimsiz yüklenen fotoğraf önce denetlenir; uygunsuzsa silinir, gönderilmez
    if (started && CLOUD) void ensurePhotoChecked().then((ok) => syncPhoto(ok ? loadPhoto() : null));
  }, [started, settings]);

  // Yenilemeden sonra tam ekran ve müzik ilk dokunuşta geri gelir (tarayıcı dokunuş ister)
  useEffect(() => {
    if (!started) return;
    const once = () => {
      void enterFullscreenLandscape();
      window.removeEventListener("pointerdown", once);
    };
    if (!document.fullscreenElement) window.addEventListener("pointerdown", once);
    return () => window.removeEventListener("pointerdown", once);
  }, [started]);

  useEffect(() => {
    if (!started) return;
    if (settings.music && !inGame) startMusic();
    else stopMusic();
  }, [started, settings.music, inGame]);

  if (!started)
    return (
      <Splash
        onStart={() => {
          void enterFullscreenLandscape();
          if (settings.music) startMusic();
          try {
            sessionStorage.setItem(STARTED_KEY, "1");
          } catch {
            /* yok say */
          }
          setStarted(true);
        }}
      />
    );

  const page = renderScreen();
  return (
    <>
      {page}
      {rateBlock && (
        <div className="modal-bg" onClick={() => setRateBlock(null)}>
          <div className="modal rate-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h2>⛔ {rateBlock.title}</h2>
            <p>{rateBlock.text}</p>
            <button type="button" className="primary" onClick={() => setRateBlock(null)}>{t("close")}</button>
          </div>
        </div>
      )}
      <RotateHint />
      <PortraitHint />
    </>
  );

  function renderScreen() {
  switch (screen) {
    case "online":
      if (online)
        return (
          <OnlineTable
            key={online.kind === "public" ? `${online.table.id}-${online.again ?? 0}` : online.kind === "join" ? `join-${online.code}` : "x"}
            entry={online}
            settings={settings}
            onChat={(on, priv) => changeSettings(priv ? { ...settings, chatInvite: on } : { ...settings, chat: on })}
            onExit={() => setScreen("hub")}
            onDone={() => {
              setOnline(null);
              setScreen("hub");
            }}
            onJoinCode={(code) => setOnline({ kind: "join", code })}
            onAgain={(tb) => {
              // Aynı masa türünde yeni oyun: sunucu giriş ücretini yeniden alır
              if (blockedByRate(tb)) { setOnline(null); setScreen("hub"); return; }
              setOnline({ kind: "public", table: tb, again: Date.now() });
            }}
          />
        );
      break;
    case "rules":
      return <Rules onBack={() => setScreen("hub")} onLicenses={() => setScreen("licenses")} />;
    case "wordnum":
      return <WordNumber onBack={() => setScreen("hub")} />;
    case "admin":
      return <Admin onBack={() => setScreen("hub")} />;
    case "terms":
      return <Terms onBack={() => setScreen("hub")} />;
    case "licenses":
      return <Terms kind="licenses" onBack={() => setScreen("rules")} />;
    case "community":
      return <Terms kind="community" onBack={() => setScreen("hub")} />;
    case "privacy":
      return <Terms kind="privacy" onBack={() => setScreen("hub")} />;
    case "lobby":
      if (!lobbyTable) return null;
      return (
        <TableLobby table={lobbyTable} name={settings.name || t("defaultName")}
          onStart={startFromLobby} onLeave={() => { setLobbyTable(null); setScreen("hub"); }} />
      );
    case "shop":
      return <Shop notice={shopNotice} onBack={() => { setShopNotice(null); setScreen(shopBack); }} />;
    case "tables":
      return (
        <Tables
          onPick={sitAt}
          onTwo={playTwo}
          onCreatePrivate={(tb) => {
            setOnline({ kind: "create", table: tb });
            setScreen("online");
          }}
          onJoinCode={(code) => {
            setOnline({ kind: "join", code });
            setScreen("online");
          }}
          onShop={() => { setShopBack("hub"); setScreen("shop"); }}
          onBack={() => setScreen("hub")}
        />
      );
    case "cifte":
      return <Cifte settings={settings} onBack={() => setScreen("hub")} onShop={() => { setShopBack("hub"); setScreen("shop"); }}
        onOnline={CLOUD ? (kind, table) => { setOnline({ kind, table }); setScreen("online"); } : undefined} />;
    case "pisti":
      return <Pisti settings={settings} onBack={() => setScreen("hub")} onShop={() => { setShopBack("hub"); setScreen("shop"); }}
        onOnline={CLOUD ? (kind, table) => { setOnline({ kind, table }); setScreen("online"); } : undefined} />;
    case "numokey":
    case "okey101":
      return <NumOkey key={screen} friend={friendStart} mode={screen === "numokey" ? "okey" : "101"} settings={settings} onBack={() => { setFriendStart(false); setScreen("hub"); }} onShop={() => { setShopBack("hub"); setScreen("shop"); }} />;
    case "tavla":
      return <Tavla friend={friendStart} settings={settings} onBack={() => { setFriendStart(false); setScreen("hub"); }} onShop={() => { setShopBack("hub"); setScreen("shop"); }} />;
    case "batak":
      return <Batak settings={settings} onBack={() => setScreen("hub")} onShop={() => { setShopBack("hub"); setScreen("shop"); }}
        onOnline={CLOUD ? (kind, table) => { setOnline({ kind, table }); setScreen("online"); } : undefined} />;
    case "uzay":
      return <Uzay settings={settings} onBack={() => setScreen("hub")} onShop={() => { setShopBack("hub"); setScreen("shop"); }}
        onOnline={CLOUD ? (kind, table) => { setOnline({ kind, table }); setScreen("online"); } : undefined} />;
    case "duel":
      return (
        <DuelSetup
          settings={settings}
          onBack={() => setScreen("hub")}
          onStart={(s, entry) => startDuel(s, undefined, entry)}
          canSit={(entry) => canSitDuel(entry)}
          onOnline={CLOUD ? (kind, table) => { setOnline({ kind, table }); setScreen("online"); } : undefined}
        />
      );
    case "practice":
      return (
        <Practice
          settings={settings}
          onBack={() => setScreen("hub")}
          onStart={(s) => {
            changeSettings(s);
            startGame(s);
          }}
        />
      );
    case "duel2":
      return (
        <DuelSetup
          second
          settings={settings}
          canSit={(entry) => canSitDuel(entry, true)}
          onBack={() => setScreen("hub")}
          onStart={(s, entry) => {
            // Word 101 Masa 2: yalnızca başarı oranı %50 ve üzeri olanlar (sahip modunda şart yok)
            const me = myRate();
            if (!isOwner() && me.rate < DUEL2_MIN_RATE) {
              setRateBlock({ title: t("rateBlockTitleDuel2"), text: t("rateBlockTextDuel2", { need: DUEL2_MIN_RATE, rate: me.rate, played: me.played, won: me.won }) });
              return;
            }
            startDuel(s, undefined, entry, true);
          }}
          onOnline={CLOUD ? (kind, table) => {
            const me = myRate();
            if (!isOwner() && me.rate < DUEL2_MIN_RATE) {
              setRateBlock({ title: t("rateBlockTitleDuel2"), text: t("rateBlockTextDuel2", { need: DUEL2_MIN_RATE, rate: me.rate, played: me.played, won: me.won }) });
              return;
            }
            setOnline({ kind, table });
            setScreen("online");
          } : undefined}
        />
      );
    case "game":
      if (saved) {
        if (loadError) return <div className="page"><p>{t("dictError")}</p></div>;
        if (!dict || dict.lang !== saved.state.lang) return <div className="page"><p className="muted">{t("loadingDict")}</p></div>;
        return (
          <Game
            dict={dict}
            state={saved.state}
            level={saved.state.duel ? (duelTable(saved.entry ?? DUEL_STAKES[0].entry, isDuel2(saved))?.level ?? "orta") : saved.settings.level}
            speed={settings.speed}
            turnSeconds={saved.state.duel ? DUEL_TURN_SECONDS : activeTable ? turnSecondsFor(activeTable) : TABLE_TURN_SECONDS}
            sound={settings.sound}
            vibration={settings.vibration}
            chatEnabled={settings.chat}
            onChatEnabled={(on) => changeSettings({ ...settings, chat: on })}
            chatRoom={(!!activeTable?.chat || !!saved.state.duel) && isAdult()}
            onChange={update}
            onExit={() => setScreen("hub")}
            onNewGame={finishGame}
            onContinue={saved.carry ? undefined : continueGame}
            carry={saved.carry ? { entry: activeTable?.entry ?? 0, onReplay: replayCarry, onLeave: leaveCarry } : undefined}
            onLeave={finishGame}
            onShop={saved.state.duel ? undefined : () => { setShopBack("game"); setScreen("shop"); }}
            tableName={saved.state.duel ? t(isDuel2(saved) ? "duel2Title" : "duelTitle") : activeTable ? t(`table_${activeTable.id}` as "table_caylak") : undefined} tableId={activeTable?.id} duelArrange={!!saved.state.duel} prize={activeTable ? winnerPrize(activeTable) : 0}
            payout={saved.payout}
          />
        );
      }
  }
  return (
    <Hub
      onJoinInvite={CLOUD ? (code) => { setOnline({ kind: "join", code }); setScreen("online"); } : undefined}
      onAsyncGame={CLOUD ? (tableId) => { setOnline({ kind: "resume", tableId }); setScreen("online"); } : undefined}
      onFriendGame={CLOUD ? (f, game, async) => {
        // Tavla, Okey, 101 Okey: o oyunun "Arkadaşla oyna" bekleme masası açılır
        if (game === "tavla" || game === "numokey" || game === "okey101") { setFriendStart(true); setScreen(game); return; }
        // Arkadaşa oyun isteği: kendi seviyesinin iki kişilik özel odası açılır, arkadaşa davet gider.
        const table = game === "okey" ? friendTableForRate(myRate().rate) : game === "uzay" || game === "cifte" || game === "pisti" || game === "batak" ? matchTable(game, matchStakes(game)[0].entry, true) : duelTable(DUEL_STAKES[0].entry);
        if (!table) return;
        // async: bekleyen oyun (hamle 36 saat; masa sunucuda bekler)
        setOnline({ kind: "create", table, inviteUid: f.uid, async });
        setScreen("online");
      } : undefined}
      settings={settings}
      onSettings={changeSettings}
      canResume={!!saved || !!online}
      resumeLabel={
        online
          ? online.kind === "join" || online.kind === "resume"
            ? t("privateTable")
            : t("resumeTable", { name: tableLabel(online.table.id) })
          : inProgress
          ? activeTable
            ? t("resumeTable", { name: t(`table_${activeTable.id}` as "table_caylak") })
            : t("resumeGame")
          : t("seeResult")
      }
      onResume={() => setScreen(online ? "online" : "game")}
      onTables={() => setScreen("tables")}
      onSitTable={(tb) => sitAt(tb)}
      onTwo={playTwo}
      onDuel2={() => (hasActiveDuel() ? openDuel() : setScreen("duel2"))}
      onDuel={openDuel}
      onUzay={() => setScreen("uzay")}
      onCifte={() => setScreen("cifte")}
      duelWaiting={loadParkedDuels().length > 0 || (!!saved?.state.duel && saved.state.phase !== "gameOver")}
      activeDuels={[...(saved?.state.duel && saved.state.phase !== "gameOver" ? [saved] : []), ...loadParkedDuels()]}
      onShop={() => { setShopBack("hub"); setScreen("shop"); }}
      onRules={() => setScreen("rules")}
      onWordNum={() => setScreen("wordnum")}
      onPisti={() => setScreen("pisti")}
      onTavla={() => { setFriendStart(false); setScreen("tavla"); }}
      onBatak={() => setScreen("batak")}
      onNumOkey={(m) => { setFriendStart(false); setScreen(m === "okey" ? "numokey" : "okey101"); }}
      onTerms={() => setScreen("terms")}
      onPrivacy={() => setScreen("privacy")}
      onCommunity={() => setScreen("community")}
      onAdmin={() => setScreen("admin")}
    />
  );
  }
}
