import { BACK_EVENT } from "../backButton";
import { DUEL_STAKES, DUEL2_STAKES } from "../economy/config";
import { OkeyRackIcon } from "./NumOkey";
import { SpaceRackIcon } from "./SpaceRackIcon";
import { UzayIcon } from "../uzay/art";
import { isAdult } from "../age";
import { canCloseGame, closeGame } from "../exit";
import { FEEDBACK_EMAIL, FEEDBACK_MAX, type FeedbackType, feedbackMailto, submitFeedback } from "../feedbackBox";
import { stopMusic } from "../music";
import { buzz, tileSound } from "../feedback";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useWallet } from "../economy/useWallet";
import { REFILL_CHIPS, WELCOME_CHIPS, WELCOME_GAMES, isOwner, setOwner, wallet } from "../economy/wallet";
import { LANGS, LangCode } from "../game/lang";
import { errorText, formatNumber, t, uiLocale } from "../i18n";
import { type SavedGame, Settings } from "../storage";
import { LETTERS, BrandLogo, WBadge, WCorner } from "./BrandLogo";
import { CartIcon } from "./CartIcon";
import { type TwoMode } from "./TwoPlayer";
import { SitFriendChoices, SosyeteLobby, TableLobby, TwoLobby } from "./Lobby";
import { LobbyRulesLink } from "./LobbyRules";
import { ChatTermsModal } from "./Terms";
import { LangPicker } from "./LangPicker";
import { OnlineCount } from "./OnlineCount";
import { chatTermsAccepted } from "../terms";
import { KumbaraIcon } from "./Kumbara";
import { DiceIcon } from "./Dice";
import { Chips } from "./Chips";
import { type TableConfig, duelTable, privateOf, rateTier, tableById, winnerPrize } from "../economy/tables";
import { RateRing, tierName } from "./RateRing";
import { TeapotIcon } from "./Teapot";
import { myRate } from "../stats";
import { duelRate, loadDuelStats } from "../stats";
import { CLOUD, call } from "../online/cloud";
import { duelsMyTurnCount } from "../duelNotify";
import { type FollowNotice, type TableInvite, blockPlayer, clearNotices, declineInvite, friendsStatus, thankFollow } from "../online/social";
import { notifyAsyncTurns, notifyFollows } from "../followNotify";
import { Avatar, MyStatsModal } from "./Profile";
import type { OnGame } from "./Friends";
import { tableLabel } from "./tableLabel";
import { TopHatIcon } from "./TopHat";
import { ChipRain } from "./ChipRain";
import { RAIN_MIN_GAMES } from "../economy/config";
import { MicIcon } from "./MicIcon";
import { TavlaHubIcon } from "./Tavla";
import { LeaderButtons, type LeaderKind, LeadersModal } from "./Leaders";
import { FeedModal } from "./Feed";
import { InviteModal, InviteBonusModal } from "./Invite";
import { dismissInviteBonus, inviteGiftReceived, pendingInviteBonus } from "../invite";
import { markRateAsked, shouldAskRate } from "../rate";
import { RateAskModal } from "./RateAsk";

interface HubProps {
  settings: Settings;
  onSettings: (s: Settings) => void;
  canResume: boolean;
  resumeLabel: string;
  onResume: () => void;
  onTables: () => void;
  /** Masaya doğrudan otur (Çaylak / Usta). */
  onSitTable: (tb: TableConfig) => void;
  /** İki kişilik oda: rastgele oyuncu, arkadaşla ya da bilgisayara karşı. */
  onTwo: (tb: TableConfig, mode: TwoMode) => void;
  onDuel: () => void;
  onDuel2: () => void;
  /** Yarım kalan düello var: düğmede "Devam et" etiketi. */
  duelWaiting?: boolean;
  onUzay: () => void;
  onCifte: () => void;
  /** Biten düellolar listesinden aynı rakibe yeni oyun. */
  /** Aktif oyunlarım: yarım düellolar ve birini açma. */
  activeDuels?: SavedGame[];
  onShop: () => void;
  onRules: () => void;
  onWordNum?: () => void;
  /** Pratik (çipsiz) eğitim masası */
  /** Pişti (Pratik düğmesinin yerinde) */
  onPisti?: () => void;
  onTavla?: () => void;
  /** Rakamlı Okey / 101 Okey masası */
  onNumOkey?: (mode: "okey" | "101") => void;
  onTerms: () => void;
  onPrivacy: () => void;
  onCommunity: () => void;
  onAdmin: () => void;
  /** Arkadaşın masasını izle. */
  /** Gelen masa davetine katıl (davet kodu). */
  onJoinInvite?: (code: string) => void;
  /** Profildeki arkadaş listesinden oyun isteği (aynı seviyedeki çevrimiçi arkadaşa). */
  onFriendGame?: OnGame;
  /** Profilim → Aktif oyunlarım: bekleyen oyuna dön. */
  onAsyncGame?: (tableId: string) => void;
}

export function Hub({ settings, onSettings, canResume, resumeLabel, onResume, onSitTable, onTwo, onDuel, onDuel2, onUzay, onCifte, activeDuels, onShop, onRules, onWordNum, onPisti, onTavla, onNumOkey, onTerms, onPrivacy, onCommunity, onAdmin, onJoinInvite, onFriendGame, onAsyncGame }: HubProps) {
  const w = useWallet();
  const [toast, setToast] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  /** Davet linkiyle gelen oyuncunun hediyesi (bir kez, açılışta). */
  const [inviteBonus, setInviteBonus] = useState(0);
  // Kumbara dinlenmeye başladıktan sonra (useWallet'ın etkisinden sonra) eklenir ki bakiye hemen görünsün
  /** "Bizi değerlendir": davet hediyesi alan, henüz değerlendirmeyen oyuncuya günde bir kez (kullanıcının isteği). */
  const [rateAsk, setRateAsk] = useState(false);
  useEffect(() => { const n = pendingInviteBonus(); if (n > 0) setInviteBonus(n); setRateAsk(shouldAskRate(inviteGiftReceived())); }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(id);
  }, [toast]);
  const [statsOpen, setStatsOpen] = useState(false);
  // Bildirimler: sırası gelen düello sayısı profil düğmesinin üstünde (rakip düşününce yarım dakikada bir güncellenir)
  const [turnTick, setTurnTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTurnTick((x) => x + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  void turnTick;
  // Bekleyen çevrimiçi oyunlarda sıra sende olanlar (sunucudan, arkadaş durumu sorgusuyla)
  const [asyncTurns, setAsyncTurns] = useState(0);
  const myTurns = settings.notify === false ? 0 : duelsMyTurnCount(activeDuels ?? []) + asyncTurns;
  const [ozelOpen, setOzelOpen] = useState(false);
  const [sosyeteOpen, setSosyeteOpen] = useState(false);
  const [carliOpen, setCarliOpen] = useState(false);
  const [cayhaneOpen, setCayhaneOpen] = useState(false);
  // Android geri tuşu menüde: açık oda ekranı varsa kapat, yoksa "Oyunu kapat" onayı
  useEffect(() => {
    const onBack = () => {
      if (sosyeteOpen) setSosyeteOpen(false);
      else if (carliOpen) setCarliOpen(false);
      else if (cayhaneOpen) setCayhaneOpen(false);
      else if (ozelOpen) setOzelOpen(false);
      else setCloseAsk(true);
    };
    window.addEventListener(BACK_EVENT, onBack);
    return () => window.removeEventListener(BACK_EVENT, onBack);
  });
  // Sosyete sohbetli masa: yetişkin oyuncu ilk girişte sohbet kurallarını onaylar (Fifty Cent ile aynı kurallar)
  const [sosyeteTerms, setSosyeteTerms] = useState(false);
  const openSosyete = () => (isAdult() && !chatTermsAccepted("sosyete") ? setSosyeteTerms(true) : setSosyeteOpen(true));
  const ownerTaps = useRef(0);
  // Sunucuda yönetici olarak tanımlı hesap: Yönetici paneli düğmesi sahip modu olmadan da görünür
  // (son yanıt cihazda saklanır, düğme açılışta hemen görünsün; asıl yetki kontrolü sunucuda)
  const [serverAdmin, setServerAdmin] = useState(() => { try { return localStorage.getItem(ADMIN_KEY) === "1"; } catch { return false; } });
  useEffect(() => {
    if (!CLOUD) return;
    let live = true;
    call<{ admin: boolean }>("adminWhoAmI").then((r) => {
      if (!live) return;
      setServerAdmin(!!r.admin);
      try { if (r.admin) localStorage.setItem(ADMIN_KEY, "1"); else localStorage.removeItem(ADMIN_KEY); } catch { /* yok say */ }
    }, () => { /* bağlantı yoksa son bilinen durum kalır */ });
    return () => { live = false; };
  }, []);
  // Gelen masa davetleri (sunucu açıkken yarım dakikada bir bakılır)
  const [invite, setInvite] = useState<TableInvite | null>(null);
  // Daveti gönderen oyuncuyu engelleme onayı
  const [blockAsk, setBlockAsk] = useState(false);
  // "… seni takip etmeye başladı" bildirimi (aynı sorguyla gelir; görülünce sunucudan silinir)
  const [notice, setNotice] = useState<FollowNotice | null>(null);
  const noticeDone = useRef(new Set<string>());
  const [feedPlayer, setFeedPlayer] = useState<FollowNotice | null>(null);
  useEffect(() => {
    if (!CLOUD) return;
    const wantInvites = !!onJoinInvite && settings.invites !== false;
    const check = () => friendsStatus().then((r) => {
      if (wantInvites) setInvite(r.invites?.[0] ?? null);
      const list = (r.notices ?? []).filter((n) => !noticeDone.current.has(`${n.id}@${n.at}`));
      void notifyFollows(list, settings.notify !== false);
      setNotice((cur) => cur ?? list[0] ?? null);
      setAsyncTurns(r.asyncTurns ?? 0);
      void notifyAsyncTurns(r.asyncTurns ?? 0, settings.notify !== false);
    }, () => {});
    check();
    const id = setInterval(check, wantInvites ? 10_000 : 30_000);
    return () => clearInterval(id);
  }, [onJoinInvite, settings.invites, settings.notify]);
  const closeNotice = (open: boolean) => {
    if (!notice) return;
    noticeDone.current.add(`${notice.id}@${notice.at}`);
    void clearNotices([notice.id]).catch(() => {});
    if (open) setFeedPlayer(notice);
    setNotice(null);
  };
  // Günlük çip yağmuru: bakiyesi 100'ün altına düşen, en az 10 oyun tamamlamış oyuncuya günde bir kez,
  // seviyesine göre (Sosyete 400, Fifty Cent 300, Çarli 200, Çayhane 100); ana menüde kendiliğinden yağar
  const [rain, setRain] = useState<string | null>(null);
  const rainBusy = useRef(false);
  const { rate: myR, played: myPlayed } = myRate();
  const rainReady = w.ready && wallet.canClaimRain(myPlayed);
  useEffect(() => {
    if (!rainReady || rainBusy.current) return;
    rainBusy.current = true;
    wallet.claimRain(myR, myPlayed)
      .then((n) => setRain(t("rainToast", { n, tier: tierName(myR) })))
      .catch(() => { /* bugün alınmış ya da şartlar sağlanmıyor */ })
      .finally(() => { rainBusy.current = false; });
  }, [rainReady, myR, myPlayed]);
  // Çipi biten oyuncunun hediye sayacı (dakikada bir güncellenir); 10 oyundan sonra yerini çip yağmuru alır
  const refillAt = w.ready && myPlayed < RAIN_MIN_GAMES ? wallet.refillAt() : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (refillAt === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, [refillAt]);
  // 12 saat dolunca 100 çip kumbaraya kendiliğinden yüklenir (düğmeye basmak gerekmez)
  const [refillFailed, setRefillFailed] = useState(false);
  const refillBusy = useRef(false);
  useEffect(() => {
    if (refillAt === null || refillAt > now || refillBusy.current || refillFailed) return;
    refillBusy.current = true;
    wallet.claimRefill()
      .then(() => setToast(t("refillToast", { n: REFILL_CHIPS, games: Math.floor(REFILL_CHIPS / (tableById("caylak25")?.entry ?? 25)) })))
      .catch(() => setRefillFailed(true))
      .finally(() => { refillBusy.current = false; });
  }, [refillAt, now, refillFailed]);
  const [closeAsk, setCloseAsk] = useState(false);
  // Fifty Cent sohbet kuralları (ilk girişte, Sosyete gibi)
  const [ozelTerms, setOzelTerms] = useState(false);
  const [duel2Terms, setDuel2Terms] = useState(false);
  const [duel1Terms, setDuel1Terms] = useState(false);
  // Diğer sohbetli masalar (Okey, 101, Uzay, Çiftetelli, Pişti, Tavla): ilk girişte sohbet kuralları kartı
  type ChatRoom = "uzay" | "cifte" | "pisti" | "tavla" | "okey";
  const [roomTerms, setRoomTerms] = useState<{ room: ChatRoom; go: () => void } | null>(null);
  const withTerms = (room: ChatRoom, go: () => void) => (isAdult() && !chatTermsAccepted(room) ? setRoomTerms({ room, go }) : go());
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // Liderlik tabloları (Profilim ve Kumbara'nın altındaki iki düğme)
  const [leaders, setLeaders] = useState<LeaderKind | null>(null);
  const [feedOpen, setFeedOpen] = useState<"all" | "mine" | null>(null);
  // Yeni oyuncuya hoş geldin hediyesi (bir kez gösterilir)
  const [welcomeSeen, setWelcomeSeen] = useState(() => {
    try {
      return localStorage.getItem("wordokey.welcomeSeen") === "1";
    } catch {
      return false;
    }
  });
  const closeWelcome = () => {
    setWelcomeSeen(true);
    try {
      localStorage.setItem("wordokey.welcomeSeen", "1");
    } catch {
      /* yok say */
    }
  };
  // Yenilik duyurusu: yalnızca kelime dili Türkçe olana, hoş geldin penceresinden sonra, bir kez
  const [closed, setClosed] = useState(false);
  const doClose = async () => {
    setCloseAsk(false);
    stopMusic(0.3);
    if (!(await closeGame())) setClosed(true);
  };

  // Profilim / Ana akış satırı sağdaki Kelimelerin Kök Değeri şeridiyle aynı hizada: üstü, altı ve boyu aynı
  // (kullanıcının isteği, 24.12.2026). Yazı boyu cihaza göre değiştiği için ölçerek ayarlanır.
  useEffect(() => {
    let raf = 0;
    const align = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const l = document.querySelector<HTMLElement>(".hub .hub-left"), f = document.querySelector<HTMLElement>(".hub .hub-left .hub-feed-row"), k = document.querySelector<HTMLElement>(".hub .hub-kok-btn");
        if (!l || !f || !k) return;
        f.style.height = ""; f.style.minHeight = ""; l.style.paddingBottom = "";
        const kr = k.getBoundingClientRect();
        if (kr.left < l.getBoundingClientRect().right || kr.height < 10) return; // tek sütun düzeni
        f.style.height = f.style.minHeight = `${kr.height}px`;
        const pb = parseFloat(getComputedStyle(l).paddingBottom) || 0;
        const d = f.getBoundingClientRect().bottom - kr.bottom;
        l.style.paddingBottom = `${Math.max(0, pb + d)}px`;
      });
    };
    align();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(align) : null;
    const main = document.querySelector(".hub .hub-main"); if (ro && main) ro.observe(main);
    window.addEventListener("resize", align);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); window.removeEventListener("resize", align); };
  }, [closed, settings.uiLang]);

  // Tarayıcı sekmeyi kapatmaya izin vermediyse: kapandı ekranı
  if (closed)
    return (
      <div className="page closed-screen">
        <p className="closed-title">👋 {t("closedTitle")}</p>
        <p className="muted">{t("closedHint")}</p>
        <button type="button" className="primary big" onClick={() => setClosed(false)}>{t("reopen")}</button>
      </div>
    );

  const changeUi = (code: LangCode) =>
    onSettings({ ...settings, uiLang: code, gameLang: LANGS[code].playable ? code : settings.gameLang });

  return (
    <div className="page hub">
      <div className="hub-main">
        <div className="hub-left">
          <div className="hub-top">
            {/* Kelime dili seçicisi kaldırıldı: kelime dili, oynanabilir bir dilse arayüz diliyle birlikte değişir (changeUi) */}
            <div className="lang-bar">
              <LangPicker value={settings.uiLang} onChange={changeUi} />
              {/* Yönetici paneli profil penceresinde (yasal bağlantıların yanında); İzle kazan da profilde, adın sağında.
                  Boşalan yere Mağaza ve Kurallar geldi: simge + yazı (kullanıcının isteği) */}
              <button type="button" className="top-pill shop-top" onClick={onShop} aria-label={t("shop")}><CartIcon /><span className="top-pill-label">{t("shop")}</span></button>
              <button type="button" className="top-pill rules-top" onClick={onRules} aria-label={t("rules")}><span className="rules-ico">📖</span><span className="top-pill-label">{t("rules")}</span></button>
            </div>
          </div>
          <Logo />
          <div className="hub-me">
            {(() => {
              // Profil düğmesi: başarı oranı halkası ve seviye adı (seviyenin renginde)
              const me = myRate();
              return (
                <button type="button" className="profile-chip hub-rate" onClick={() => setStatsOpen(true)} aria-label={t("profileChip")}>
                  <Avatar name={settings.name || t("defaultName")} seat={0} size="md" />
                  <span className="hub-rate-text">
                    <span>{t("profileChip")}</span>
                    <b style={{ color: rateTier(me.rate).tier.color }}>{tierName(me.rate)}</b>
                  </span>
                  <RateRing rate={me.rate} size={34} />
                  {myTurns > 0 && <span className="turn-badge" role="status" aria-label={t("notifyBadge", { n: myTurns })}>{myTurns}</span>}
                </button>
              );
            })()}
            <button type="button" className="balance kumbara-balance" onClick={onShop} aria-label={t("balanceAria")}>
              <KumbaraIcon size="2.4em" />
              <span className="kumbara-text">
                <span className="kumbara-label">{t("kumbara")}</span>
                <Chips amount={w.balance} big loading={!w.ready} icon={null} />
              </span>
              <span className="plus-chip">+</span>
            </button>
          </div>
          <LeaderButtons onOpen={setLeaders} onFeed={setFeedOpen} />
          {/* Çip bitince: yükleme süresi "Başarı oranı en yüksekler" düğmesinin altında */}
          <div className="refill-slot">
              {refillAt !== null && (refillAt <= now ? (refillFailed && (
                // Otomatik yükleme bağlantı yüzünden olmadıysa elle denenebilir
                <button type="button" className="gift big refill-btn" onClick={async () => {
                  try {
                    await wallet.claimRefill();
                    setRefillFailed(false);
                    setToast(t("refillToast", { n: REFILL_CHIPS, games: Math.floor(REFILL_CHIPS / (tableById("caylak25")?.entry ?? 25)) }));
                  } catch (e) {
                    setToast(errorText(e));
                  }
                }}>
                  {t("refillClaim", { n: REFILL_CHIPS })}
                </button>
              )) : (
                <p className="muted refill-wait refill-left">{t("refillWait", { n: REFILL_CHIPS, t: refillLeft(refillAt - now) })}</p>
              ))}
          </div>
          {inviteOpen && <InviteModal onClose={() => setInviteOpen(false)} onToast={setToast} />}
          {feedOpen && <FeedModal start={feedOpen} onClose={() => setFeedOpen(null)} onGame={onFriendGame} onAsyncGame={onAsyncGame} onJoin={onJoinInvite} />}
          {feedPlayer && (
            <FeedModal onClose={() => setFeedPlayer(null)} onGame={onFriendGame}
              player={{ uid: feedPlayer.uid, name: feedPlayer.name, photo: feedPlayer.photo, rate: feedPlayer.rate, played: feedPlayer.played, won: feedPlayer.won, favorite: null }} />
          )}
          {notice && !invite && !feedOpen && !feedPlayer && (
            <div className="modal-bg" onClick={() => closeNotice(false)}>
              <div className="modal follow-notice" role="alertdialog" aria-label={t("noticeFollowTitle")} onClick={(e) => e.stopPropagation()}>
                <h3>{t(notice.kind === "thanks" ? "noticeThanksTitle" : "noticeFollowTitle")}</h3>
                <div className="follow-notice-who">
                  <Avatar name={notice.name} seat={1} size="sm" photo={notice.photo} />
                  <p>{t(notice.kind === "thanks" ? "noticeThanks" : "noticeFollow", { name: notice.name })}</p>
                </div>
                <div className="follow-notice-btns">
                  {/* Yeni takipçiye "takip için teşekkürler" bildirimi (kullanıcının isteği) */}
                  {notice.kind !== "thanks" && (
                    <button type="button" className="follow-thanks-btn" onClick={() => {
                      const name = notice.name;
                      void thankFollow(notice.uid).then((r) => { if (r.ok) setToast(t("noticeThanked", { name })); }, (e) => setToast(errorText(e)));
                      closeNotice(false);
                    }}>🙏 {t("noticeThankBtn")}</button>
                  )}
                  <button type="button" className="primary" onClick={() => closeNotice(true)}>👀 {t("noticeOpenFeed")}</button>
                  <button type="button" onClick={() => closeNotice(false)}>{t("close")}</button>
                </div>
              </div>
            </div>
          )}
          {leaders && <LeadersModal kind={leaders} name={settings.name || t("defaultName")} onClose={() => setLeaders(null)} />}
          {sosyeteOpen && (
            <SosyeteLobby name={settings.name || t("defaultName")} onClose={() => setSosyeteOpen(false)}
              onPick={(tb, mode) => { setSosyeteOpen(false); if (mode === "friend") onTwo(privateOf(tb), "friend"); else onSitTable(tb); }} />
          )}
          {cayhaneOpen && (
            <SosyeteLobby room="cayhane" name={settings.name || t("defaultName")} onClose={() => setCayhaneOpen(false)}
              onPick={(tb, mode) => { setCayhaneOpen(false); if (mode === "friend") onTwo(privateOf(tb), "friend"); else onSitTable(tb); }} />
          )}
          {carliOpen && (
            <SosyeteLobby room="carli" name={settings.name || t("defaultName")} onClose={() => setCarliOpen(false)}
              onPick={(tb, mode) => { setCarliOpen(false); if (mode === "friend") onTwo(privateOf(tb), "friend"); else onSitTable(tb); }} />
          )}
          {ozelOpen && (
            <TwoLobby name={settings.name || t("defaultName")} onClose={() => setOzelOpen(false)}
              onPick={(tb, mode) => { setOzelOpen(false); if (mode === "friend") onTwo(privateOf(tb), "friend"); else onSitTable(tb); }} />
          )}
          {ozelTerms && <ChatTermsModal room="fifty" onAccept={() => { setOzelTerms(false); setOzelOpen(true); }} onClose={() => setOzelTerms(false)} onRead={() => { setOzelTerms(false); onTerms(); }} onPrivacy={() => { setOzelTerms(false); onPrivacy(); }} onCommunity={() => { setOzelTerms(false); onCommunity(); }} />}
          {duel1Terms && <ChatTermsModal room="duel1" onAccept={() => { setDuel1Terms(false); onDuel(); }} onClose={() => setDuel1Terms(false)} onRead={() => { setDuel1Terms(false); onTerms(); }} onPrivacy={() => { setDuel1Terms(false); onPrivacy(); }} onCommunity={() => { setDuel1Terms(false); onCommunity(); }} />}
          {duel2Terms && <ChatTermsModal room="duel2" onAccept={() => { setDuel2Terms(false); onDuel2(); }} onClose={() => setDuel2Terms(false)} onRead={() => { setDuel2Terms(false); onTerms(); }} onPrivacy={() => { setDuel2Terms(false); onPrivacy(); }} onCommunity={() => { setDuel2Terms(false); onCommunity(); }} />}
          {roomTerms && <ChatTermsModal room={roomTerms.room} onAccept={() => { const go = roomTerms.go; setRoomTerms(null); go(); }} onClose={() => setRoomTerms(null)} onRead={() => { setRoomTerms(null); onTerms(); }} onPrivacy={() => { setRoomTerms(null); onPrivacy(); }} onCommunity={() => { setRoomTerms(null); onCommunity(); }} />}
          {sosyeteTerms && <ChatTermsModal room="sosyete" onAccept={() => { setSosyeteTerms(false); setSosyeteOpen(true); }} onClose={() => setSosyeteTerms(false)} onRead={() => { setSosyeteTerms(false); onTerms(); }} onPrivacy={() => { setSosyeteTerms(false); onPrivacy(); }} onCommunity={() => { setSosyeteTerms(false); onCommunity(); }} />}
          {statsOpen && <MyStatsModal name={settings.name} onClose={() => setStatsOpen(false)} onTerms={onTerms} onPrivacy={onPrivacy} onCommunity={onCommunity} onAdmin={isOwner() || (CLOUD && serverAdmin) ? onAdmin : undefined} onInvite={() => setInviteOpen(true)} onJoin={onJoinInvite} onFriendGame={onFriendGame}
            onAsyncGame={onAsyncGame} settings={settings} onSettings={onSettings} onShop={onShop} />}
        </div>
        <div className="hub-right">
          {/* Ses / müzik / titreşim: sağ sütunun en üstünde, sağ köşede (menü düğmeleri bunun altında) */}
          <div className="toggles hub-toggles">
            {/* Çevrimiçi oyuncu: İzle kazan'ın sağında, ses düğmelerinin solunda */}
            <OnlineCount />
            {([
              ["music", "🎵", "🎵"],
              ["sound", "🔊", "🔇"],
              ["vibration", "📳", "📴"],
            ] as const).map(([key, onIco, offIco]) => {
              const on = !!settings[key];
              return (
                <button key={key} type="button" className={`toggle ${on ? "on" : "off"}`} aria-pressed={on} title={t(key)}
                  onClick={() => {
                    const next = !on;
                    onSettings({ ...settings, [key]: next });
                    // Menüde etkisi görünmeyen ayarlar için anında geri bildirim
                    if (next && key === "sound") tileSound("drop");
                    if (next && key === "vibration") buzz(true);
                    setToast(t(next ? "toggleOn" : "toggleOff", { name: t(`${key}Setting` as "soundSetting") }));
                  }}>
                  {on ? onIco : offIco}<span className="toggle-label"> {t(key)}</span>
                </button>
              );
            })}
            {canCloseGame() && (
              <button type="button" className="close-game close-corner" onClick={() => setCloseAsk(true)} aria-label={t("closeGame")}><svg className="power-ico" viewBox="0 0 24 24" aria-hidden><path d="M12 3v8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" /><path d="M6.3 6.8a8 8 0 1 0 11.4 0" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" /></svg> <span className="close-label">{t("close")}</span></button>
            )}
          </div>
          {invite && onJoinInvite && (
            <div className="modal-bg">
              <div className="modal invite-modal" role="alertdialog" aria-label={t("inviteTitle")}>
                <div className="invite-icon" aria-hidden>{invite.type.startsWith("ozel") ? "🚘" : "🎲"}</div>
                <h3>{t("inviteTitle")}</h3>
                {/* Hangi odaya davet edildiği: Teke Tek Oda (giriş ve ödülüyle) */}
                <div className="invite-room ozel">
                  {invite.type.startsWith("ozel") ? `🚘 ${t("inviteToOzel")}` : t("inviteToTable", { table: tableLabel(invite.type) })}
                  {tableById(invite.type) && (
                    <small>{t("entry")} <Chips amount={tableById(invite.type)!.entry} /> → {t("toWinner")} <Chips amount={winnerPrize(tableById(invite.type)!)} /></small>
                  )}
                </div>
                {invite.async && <p className="async-note invite-async">{t("asyncBadge")}</p>}
                <p className="invite-text">{t("inviteWaiting", { name: invite.name, table: invite.type.startsWith("ozel") ? t("ozelShort") : tableLabel(invite.type) })}</p>
                <div className="modal-actions">
                  <button type="button" className="primary" onClick={() => { const c = invite.code; setInvite(null); onJoinInvite(c); }}>✅ {t("inviteAccept")}</button>
                  <button type="button" className="danger" onClick={() => { void declineInvite(invite.tableId); setInvite(null); }}>✖ {t("decline")}</button>
                  {invite.fromUid && <button type="button" className="invite-block" onClick={() => setBlockAsk(true)}>🚫 {t("block")}</button>}
                </div>
                {blockAsk && invite.fromUid && (
                  <div className="invite-block-ask" role="alertdialog" aria-label={t("blockAsk", { name: invite.name })}>
                    <p>{t("blockAsk", { name: invite.name })}</p>
                    <p className="muted small">{t("blockInviteHint")}</p>
                    <div className="modal-actions">
                      <button type="button" className="danger" onClick={async () => {
                        const inv = invite;
                        setBlockAsk(false);
                        setInvite(null);
                        try {
                          await blockPlayer(inv.fromUid!, inv.name);
                          void declineInvite(inv.tableId).catch(() => {});
                          setToast(t("blockedDone", { name: inv.name }));
                        } catch (e) {
                          setToast(errorText(e));
                        }
                      }}>🚫 {t("block")}</button>
                      <button type="button" onClick={() => setBlockAsk(false)}>{t("cancel")}</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          {toast && <div className="toast">{toast}</div>}
          {rain && <ChipRain text={rain} onDone={() => setRain(null)} />}
          {canResume && <button type="button" className="primary big" onClick={onResume}>{resumeLabel}</button>}
          {/* Masalar: [Çayhane, Çarli] [Fifty Cent, Sosyete]; ardından [Mağaza, Kurallar] */}
          <div className="hub-row">
            <button type="button" className={`${canResume ? "big" : "primary big"} caylak-hub cayhane-hub`} onClick={() => setCayhaneOpen(true)}>
              <WCorner /><WBadge n={1} />
              <span className="cayhane-top"><TeapotIcon /> {t("playCaylak")}</span>
              <span className="tier-rate rookie-tag"><span aria-hidden>🪖</span> {t("cayhaneRookie")}</span>
              <span className="caylak-sub">{t("entry")} <Chips amount={tableById("caylak25")!.entry} /> – <Chips amount={tableById("caylak50")!.entry} /></span>
            </button>
            <button type="button" className={`${canResume ? "big" : "primary big"} caylak-hub carli-hub`} onClick={() => setCarliOpen(true)}>
              <WCorner /><WBadge n={2} />
              <span className="carli-top"><DiceIcon /> {t("playCarli")}</span>
              <span className="tier-rate">{t("rateTag", { n: tableById("carli")!.minRate ?? 31 })}</span>
              <span className="caylak-sub">{t("entry")} <Chips amount={tableById("carli")!.entry} /> – <Chips amount={tableById("carli2")!.entry} /></span>
            </button>
          </div>
          <div className="hub-row">
            <button type="button" className="big ozel-hub caylak-hub" onClick={() => (isAdult() && !chatTermsAccepted("fifty") ? setOzelTerms(true) : setOzelOpen(true))}>
              <WCorner /><WBadge n={3} />
              {/* Sesli sohbet: 💬 yerine solda yalnızca 🎤 (Sosyete gibi; kullanıcının isteği) */}
              <span className="ozel-top"><span className="ozel-car" aria-hidden>🚘</span> {t("ozelShort")}</span>
              <span className="ozel-rate">{t("rateTag", { n: tableById("ozel2")!.minRate ?? 50 })}</span>
              <span className="caylak-sub">{t("entry")} <Chips amount={tableById("ozel2")!.entry} /> – <Chips amount={tableById("ozel2b")!.entry} /></span>
            </button>
            <button type="button" className={`${canResume ? "big" : "primary big"} caylak-hub usta-hub`} onClick={() => openSosyete()}>
              <WCorner /><WBadge n={4} />
              {/* Sesli sohbet: sol üst köşede beyaz mikrofon (Çarli'deki sohbet simgesi boyunda) */}
              <span className="sosyete-top"><span className="top-hat" aria-hidden><TopHatIcon size="1.25em" /></span> <span className="sosyete-name">{t("playUsta")}</span></span>
              <span className="tier-rate">{t("rateTag", { n: tableById("usta")!.minRate ?? 76 })}</span>
              <span className="caylak-sub">{t("entry")} <Chips amount={tableById("usta")!.entry} /> – <Chips amount={tableById("usta5")!.entry} /></span>
            </button>
          </div>
          {/* Okey ve 101 Okey: 🎤 sol altta, 💬 ıstakanın sağ altında (kullanıcının isteği) */}
          {/* Rakamlı Okey ve 101 Okey (Word 101 Masa 1 ve Masa 2'nin yerine; masalar 100 / 1.000 / 10.000) */}
          <div className="hub-row duel-row">
              <button type="button" className="big duel-hub caylak-hub numokey-hub" onClick={() => withTerms("okey", () => onNumOkey?.("okey"))}>
                <span className="carli-chat nok-mic" role="img" aria-label={t("sosyeteVoiceTag")}><MicIcon size="1em" /></span>
                <span className="w101-table">{t("okTitle")}</span>
                <span className="w101-name"><OkeyRackIcon /><span className="hub-chat-emoji nok-chat" role="img" aria-label={t("chat")}>💬</span></span>
              </button>
              <button type="button" className="big duel-hub caylak-hub okey101-hub" onClick={() => withTerms("okey", () => onNumOkey?.("101"))}>
                <span className="carli-chat nok-mic" role="img" aria-label={t("sosyeteVoiceTag")}><MicIcon size="1em" /></span>
                <span className="w101-table">101</span>
                <span className="w101-name"><OkeyRackIcon mode="101" /><span className="hub-chat-emoji nok-chat" role="img" aria-label={t("chat")}>💬</span></span>
              </button>
          </div>
          {/* Uzay ve Çiftetelli: 💬 yok, 🎤 sol altta (Okey ve Fifty Cent gibi; kullanıcının isteği) */}
          {/* Uzay ve Çiftetelli (aynı renk ve desen); Mağaza ve Kurallar üst çubukta. Şikayet / Öneri profil penceresinde. */}
          <div className="hub-row hub-row3">
            <button type="button" className="big space-hub uzay-duel-row" onClick={() => withTerms("uzay", onUzay)}><span className="cift-side cift-mic" role="img" aria-label={t("sosyeteVoiceTag")}><MicIcon size="1em" /></span><span className="sr-corner" aria-hidden><UzayIcon size="1em" /></span><span className="sr-title">{t("spaceHubTitle")}</span><span className="sr-rack"><SpaceRackIcon mode="uzay" /><span className="hub-chat-emoji nok-chat" role="img" aria-label={t("chat")}>💬</span></span></button>
            {/* Çiftetelli: Uzay düğmesiyle aynı renk ve desen; oyun Uzay taşlarıyla gelecek (şimdilik "yakında") */}
            <button type="button" className="big space-hub ciftetelli-hub" onClick={() => withTerms("cifte", onCifte)}><span className="cift-side cift-mic" role="img" aria-label={t("sosyeteVoiceTag")}><MicIcon size="1em" /></span><span className="sr-corner" aria-hidden>🌙</span><span className="sr-title">{t("ciftetelliButton")}</span><span className="sr-rack"><SpaceRackIcon mode="cifte" /><span className="hub-chat-emoji nok-chat" role="img" aria-label={t("chat")}>💬</span></span></button>
          </div>
          {/* En alt sıra: solda Pişti, sağda Tavla (Kelimelerin Kök Değeri sol sütuna taşındı) */}
          {onPisti && (
            <div className="hub-row hub-wordnum-row hub-wordnum-split">
              {/* Pişti düğmesindeki kâğıtlar: kupa 1 (As) ve sinek 9 — toplam 19 (kullanıcının isteği) */}
              <button type="button" className="big wordnum-hub pisti-hub" onClick={() => withTerms("pisti", onPisti)}><span className="pisti-hub-cards" aria-hidden><span className="red">A♥</span><span>9♣</span></span> {t("pistiTitle")} <span className="hub-chat-emoji" role="img" aria-label={t("chat")}>💬</span></button>
              {onTavla ? <button type="button" className="big wordnum-hub tavla-hub" onClick={() => withTerms("tavla", onTavla)}><TavlaHubIcon /> {t("tavlaTitle")} <span className="hub-chat-emoji" role="img" aria-label={t("chat")}>💬</span></button> : <span className="hub-slot-empty" aria-hidden />}
            </div>
          )}
          {/* Kelimelerin Kök Değeri: Pişti ve Tavla'nın altında uzun şerit (kullanıcının isteği) */}
          {onWordNum && (
            <div className="hub-row hub-kok-row">
              <button type="button" className="leader-btn leader-wordnum hub-kok-btn" onClick={onWordNum} aria-label={t("wordNumMenu")}>
                {/* "KELİMELERİN KÖK DEĞERİ" okey taşı harfleriyle, rengârenk (kullanıcının isteği, 24.12.2026) */}
                {(() => {
                  const words = t("wordNumMenu").toLocaleUpperCase(uiLocale()).split(/\s+/);
                  const n = words.reduce((a, w) => a + [...w].length, 0) + (words.length - 1) * 0.6;
                  let k = 0;
                  return (
                    <span className="kok-tiles" aria-hidden="true" style={{ "--n": n } as CSSProperties}>
                      {words.map((w, wi) => (
                        <span key={wi} className="kok-word">{[...w].map((ch, ci) => { const c = LETTERS[k++ % 4][1]; return <span key={ci} className="brand-tile kok-tile" style={{ color: c }}>{ch}</span>; })}</span>
                      ))}
                    </span>
                  );
                })()}
              </button>
            </div>
          )}
        </div>
      </div>
      {!LANGS[settings.uiLang].playable && (
        <p className="muted small">{t("wordLangSoon", { lang: LANGS[settings.uiLang].name })}</p>
      )}
      {w.welcome && !welcomeSeen && (
        <div className="modal-bg" onClick={closeWelcome}>
          <div className="modal welcome-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("welcomeTitle")}>
            <p className="welcome-gift" aria-hidden>🎁</p>
            <h3>{t("welcomeTitle")}</h3>
            <p>{t("welcomeText", { games: WELCOME_GAMES, chips: formatNumber(WELCOME_CHIPS) })}</p>
            <div className="modal-actions">
              {/* Hemen oyna: pencere kapanır, oyuncu ana menüde oyununu seçer */}
              <button type="button" className="primary" onClick={closeWelcome}>{t("welcomePlay")}</button>
            </div>
          </div>
        </div>
      )}
      {rateAsk && inviteBonus === 0 && !inviteOpen && (welcomeSeen || !w.welcome) && <RateAskModal onClose={() => { markRateAsked(); setRateAsk(false); }} />}
      {inviteBonus > 0 && (welcomeSeen || !w.welcome) && <InviteBonusModal chips={inviteBonus} onClose={() => { dismissInviteBonus(); setInviteBonus(0); }} />}
      {feedbackOpen && <FeedbackDialog lang={settings.uiLang} onClose={() => setFeedbackOpen(false)} />}
      {closeAsk && (
        <div className="modal-bg" onClick={() => setCloseAsk(false)}>
          <div className="modal quit-modal" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label={t("closeAsk")}>
            <h3><svg className="power-ico" viewBox="0 0 24 24" aria-hidden><path d="M12 3v8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" /><path d="M6.3 6.8a8 8 0 1 0 11.4 0" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" /></svg> {t("closeAsk")}</h3>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => void doClose()}>{t("closeYes")}</button>
              <button type="button" onClick={() => setCloseAsk(false)}>{t("cancel")}</button>
            </div>
          </div>
        </div>
      )}
      {/* Kullanım Koşulları, Topluluk Kuralları, Gizlilik: profil penceresinde (Mağaza / Ayarlar satırının üstünde) */}
      <p className="muted small legal" onClick={() => {
        // Sahip (kontrol) modu: sürüm yazısına 7 kez dokun
        const n = (ownerTaps.current = ownerTaps.current + 1);
        if (n < 7) return;
        ownerTaps.current = 0;
        // 7 dokunuş yalnızca açar; açıkken kapatmak için ayrıca onay istenir (yanlışlıkla kapanmasın)
        if (!isOwner()) {
          setOwner(true);
          setToast("🔓 Sahip modu açık: bütün masalar açık, çip bitmez (yalnızca bu cihaz)");
        } else if (window.confirm("Sahip modu kapatılsın mı? Yönetici paneli düğmesi de gizlenir.")) {
          setOwner(false);
          setToast("🔒 Sahip modu kapalı");
        }
      }}>{t("legal")} {t("copyright", { year: COPYRIGHT_YEAR })}{typeof __APP_VERSION__ !== "undefined" && ` · v ${__APP_VERSION__}`}{isOwner() && " · 🔓 Sahip modu"}</p>
    </div>
  );
}

/** Sunucunun son "yönetici misin" yanıtı (cihazda). */
const ADMIN_KEY = "wordokey.serverAdmin";

/** Telif yılı (sayı biçimlendirmesi uygulanmasın diye metin). */
export const COPYRIGHT_YEAR = "2026";

export function Logo() {
  return <BrandLogo size="lg" noSub />;
}

/**
 * Pratik odası: düello odası gibi masa görünümü (yeşil çuha, Masadan ayrıl, oyuncu).
 * Çipsiz, iki kişilik, yalnızca bilgisayara karşı; rakip seviyesi "Orta". Başarı oranına işlenmez.
 */
export function Practice({ settings, onStart, onBack }: { settings: Settings; onStart: (s: Settings) => void; onBack: () => void }) {
  const name = settings.name || t("defaultName");
  return (
    <div className="lobby ozel-lobby duel-lobby practice-lobby">
      <div className="lobby-felt">
        <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
        <div className="seat-top room-seat"><span className="room-radar small" aria-hidden><span>🎓</span></span> {t("practiceTitle")} · {t("duelTwoPlayers")}</div>
        <div className="lobby-me">
          <Avatar name={name} seat={0} size="md" rate={myRate().rate} />
          <span>{name}</span>
        </div>
        <div className="lobby-panel">
          <div className="lobby-info">
            <div className="room-single duel-single">{t("practiceFree")} · {t("opponentLevel")}: {t("level_orta")}</div>
            <div className="two-choices">
              <button type="button" className="duel-bot practice-start" onClick={() => onStart({ ...settings, level: "orta", speed: "normal" })}>🤖 {t("tpBot")}</button>
            </div>
            <p className="practice-note">{t("practiceDesc")}</p>
            <LobbyRulesLink />
          </div>
        </div>
      </div>
    </div>
  );
}

const DUEL_INTRO_KEY = "wordokey.duelIntroHide";

/** Düello odasında son seçilen masa (giriş ücreti). */
const DUEL_STAKE_KEY = "wordokey.duelStake";
export function DuelSetup({ settings, onStart, onBack, second, onOnline, canSit }: { settings: Settings; onStart: (s: Settings, entry: number) => void; onBack: () => void;
  /** Otur (cihazda): bekleme masasından önce şart denetimi (başarı oranı, çip); false ise masa açılmaz */
  canSit?: (entry: number) => boolean; /** Word 101 Masa 2 (yüksek girişli, %50 şartlı) */ second?: boolean;
  /** Çevrimiçi: Otur rakip arar (bulunamazsa bilgisayar), Arkadaşla oyna davet kodlu masa açar. */
  onOnline?: (kind: "public" | "create", table: TableConfig) => void }) {
  const STAKES = second ? DUEL2_STAKES : DUEL_STAKES;
  const stakeKey = second ? `${DUEL_STAKE_KEY}2` : DUEL_STAKE_KEY;
  const [entry, setEntry] = useState(() => { try { const v = Number(localStorage.getItem(stakeKey)); return STAKES.some((x) => x.entry === v) ? v : STAKES[0].entry; } catch { return STAKES[0].entry; } });
  const pickStake = (e: number) => { setEntry(e); try { localStorage.setItem(stakeKey, String(e)); } catch { /* yok */ } };
  const st = loadDuelStats();
  // Arkadaşla oyna: davet koltuklu bekleme masası; süre dolunca bilgisayar oturur
  const [friendWait, setFriendWait] = useState(false);
  // Otur (cihazda): önce bekleme masası; süre dolunca bilgisayar oturur
  const [sitWait, setSitWait] = useState(false);
  const [intro, setIntro] = useState(() => { try { return localStorage.getItem(DUEL_INTRO_KEY) !== "1"; } catch { return true; } });
  const [introHide, setIntroHide] = useState(false);
  const closeIntro = () => { if (introHide) { try { localStorage.setItem(DUEL_INTRO_KEY, "1"); } catch { /* yok */ } } setIntro(false); };
  const name = settings.name || t("defaultName");
  if (friendWait || sitWait) return <TableLobby name={name} entry={entry} prize={STAKES.find((x) => x.entry === entry)?.prize ?? entry * 2} players={2} friends={friendWait} onStart={() => { setFriendWait(false); setSitWait(false); onStart(settings, entry); }} onLeave={() => { setFriendWait(false); setSitWait(false); }} />;
  return (
    <div className="lobby ozel-lobby duel-lobby">
      <div className="lobby-felt">
        <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
        <div className="seat-top room-seat"><span className="room-radar small" aria-hidden><span><span className="brand-tile room-w" style={{ color: "#1e8e3e" }}>W</span></span></span> {t(second ? "duel2Title" : "duelTitle")} · {t("duelTwoPlayers")}</div>
        <div className="lobby-me">
          <Avatar name={name} seat={0} size="md" rate={myRate().rate} />
          <span>{name}</span>
        </div>
        <div className="lobby-panel">
          <div className="lobby-info">
            {/* Word 101 Masa 2 sohbetli (Sosyete gibi) */}
            <div className="room-tag">💬 {second && <MicIcon size="1em" />} {t("sosyeteChat")}</div>
            <div className="room-stake ozel-stake" role="radiogroup" aria-label={t("entry")}>
              {STAKES.map((x) => (
                <button key={x.entry} type="button" role="radio" aria-checked={entry === x.entry} className={entry === x.entry ? "on" : ""} onClick={() => pickStake(x.entry)}>
                  <span><Chips amount={x.entry} /></span>
                  <span className="room-stake-arrow">→ <Chips amount={x.prize} /></span>
                </button>
              ))}
            </div>
            {/* Otur: sunucu açıkken çevrimiçi rakip aranır (bulunamazsa bilgisayar), değilse cihazda bilgisayara karşı */}
            <SitFriendChoices
              onSit={() => { const tb = onOnline && duelTable(entry, second); if (onOnline && tb) onOnline("public", tb); else if (!canSit || canSit(entry)) setSitWait(true); }}
              onFriend={() => { const tb = onOnline && duelTable(entry, second); if (onOnline && tb) onOnline("create", tb); else setFriendWait(true); }} note={t(second ? "sosyeteFriendNote" : "friendRoomNote")} />
            <LobbyRulesLink onOpen={() => setIntro(true)} />
            {st.played > 0 && <p className="duel-record">📊 {t("duelStatLine", { played: st.played, won: st.won, lost: st.lost, drawn: st.drawn, rate: duelRate(st) })}</p>}
          </div>
        </div>
      </div>
      {intro && (
        <div className="modal-bg duel-intro-bg" onClick={closeIntro}>
          <div className="modal duel-intro" role="dialog" aria-label={t("duelIntroTitle")} onClick={(e) => e.stopPropagation()}>
            <h3>{t("duelIntroTitle")}</h3>
            {t("duelIntroText").split("\n").map((line, i) => <p key={i}>{line}</p>)}
            <label className="duel-intro-hide"><input type="checkbox" checked={introHide} onChange={(e) => setIntroHide(e.target.checked)} /> {t("duelIntroHide")}</label>
            <div className="modal-actions"><button type="button" className="primary duel-intro-ok" onClick={closeIntro}>{t("duelIntroOk")}</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

const FEEDBACK_TYPES: FeedbackType[] = ["oneri", "sikayet", "hata", "kelime"];

/** Şikâyet / öneri formu. */
export function FeedbackDialog({ lang, onClose }: { lang: string; onClose: () => void }) {
  const [type, setType] = useState<FeedbackType>("oneri");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"mail" | null>(null);
  const [lastItem, setLastItem] = useState<Parameters<typeof feedbackMailto>[0] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    const body = text.trim();
    if (!body) {
      setErr(t("feedbackEmpty"));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const version = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "";
      const item = { type, text: body, lang, version, sentAt: Date.now() };
      setLastItem(item);
      setResult(await submitFeedback(item));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="modal-bg feedback-bg" onClick={onClose}>
      <div className="modal feedback-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("feedback")}>
        {result ? (
          <>
            <h3>✉️ {t("feedbackTitle")}</h3>
            <p>{t("feedbackMailOpened")}</p>
            <p className="muted small">{t("feedbackMailHint", { email: FEEDBACK_EMAIL })}</p>
            <div className="modal-actions">
              {lastItem && <a className="button-like" href={feedbackMailto(lastItem)}>{t("feedbackMailAgain")}</a>}
              <button type="button" className="primary" onClick={onClose}>{t("close")}</button>
            </div>
          </>
        ) : (
          <>
            {/* Düğmeler konu satırında: telefonda klavye açılınca da görünür kalır */}
            <h3 className="fb-title">✉️ {t("feedbackTitle")}</h3>
            <div className="fb-types" role="radiogroup">
              {FEEDBACK_TYPES.map((k) => (
                <button type="button" key={k} role="radio" aria-checked={type === k} className={type === k ? "on" : ""} onClick={() => setType(k)}>
                  {t(`fb_${k}`)}
                </button>
              ))}
              <span className="fb-count muted small">{[...text].length}/{FEEDBACK_MAX}</span>
              <div className="fb-actions">
                <button type="button" className="primary" disabled={busy} onClick={() => void send()}>{busy ? "…" : t("feedbackSend")}</button>
                <button type="button" onClick={onClose}>{t("cancel")}</button>
              </div>
            </div>
            {err && <p className="error fb-err">{err}</p>}
            <textarea value={text} maxLength={FEEDBACK_MAX} rows={2} placeholder={t("feedbackPlaceholder")}
              onChange={(e) => { setText(e.target.value); setErr(null); }} aria-label={t("feedbackPlaceholder")} />
          </>
        )}
      </div>
    </div>
  );
}

/** Kalan süre: "11 sa 42 dk". */
function refillLeft(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60_000));
  return t("refillTime", { h: Math.floor(min / 60), m: min % 60 });
}
