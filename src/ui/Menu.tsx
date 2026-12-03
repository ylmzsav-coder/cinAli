import { BACK_EVENT } from "../backButton";
import { DUEL_ENTRY, DUEL_PRIZE } from "../economy/config";
import { isAdult } from "../age";
import { canCloseGame, closeGame } from "../exit";
import { FEEDBACK_EMAIL, FEEDBACK_MAX, type FeedbackType, feedbackMailto, submitFeedback } from "../feedbackBox";
import { stopMusic } from "../music";
import { buzz, tileSound } from "../feedback";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "../economy/useWallet";
import { REFILL_CHIPS, WELCOME_CHIPS, WELCOME_GAMES, isOwner, setOwner, wallet } from "../economy/wallet";
import type { BotLevel } from "../game/bot";
import { ENGLISH_WORDS, KURMANJI_WORDS, LANGS, LANG_ORDER, LangCode, PLAYABLE_LANGS } from "../game/lang";
import { errorText, formatNumber, t } from "../i18n";
import { type Gender, Settings } from "../storage";
import { BrandLogo } from "./BrandLogo";
import { CartIcon } from "./CartIcon";
import { type TwoMode } from "./TwoPlayer";
import { SosyeteLobby, TwoLobby } from "./Lobby";
import { VipTermsModal } from "./Terms";
import { vipTermsAccepted } from "../terms";
import { KumbaraIcon } from "./Kumbara";
import { DiceIcon } from "./Dice";
import { Chips } from "./Chips";
import { type TableConfig, isVipType, rateTier, sosyetePrivateOf, tableById, winnerPrize } from "../economy/tables";
import { RateRing, tierName } from "./RateRing";
import { TeapotIcon } from "./Teapot";
import { myRate } from "../stats";
import { VipModal } from "./Vip";
import { vipRoomOpen } from "../vipRoom";
import { duelRate, loadDuelStats } from "../stats";
import { CLOUD } from "../online/cloud";
import { type TableInvite, blockPlayer, declineInvite, friendsStatus } from "../online/social";
import { Avatar, MyStatsModal } from "./Profile";
import { TopHatIcon } from "./TopHat";
import { MicIcon } from "./MicIcon";
import { DuelHistory } from "./DuelHistory";
import { LeaderButtons, type LeaderKind, LeadersModal } from "./Leaders";

interface HubProps {
  settings: Settings;
  onSettings: (s: Settings) => void;
  canResume: boolean;
  resumeLabel: string;
  onResume: () => void;
  onTables: () => void;
  /** Masaya doğrudan otur (Çaylak / Usta). */
  onSitTable: (tb: TableConfig, want?: Gender) => void;
  /** İki kişilik oda: rastgele oyuncu, arkadaşla ya da bilgisayara karşı. */
  onTwo: (tb: TableConfig, mode: TwoMode) => void;
  onPractice: () => void;
  onDuel: () => void;
  /** Yarım kalan düello var: düğmede "Devam et" etiketi. */
  duelWaiting?: boolean;
  /** Biten düellolar listesinden aynı rakibe yeni oyun. */
  onDuelRematch?: (opp: string, level?: string) => void;
  onShop: () => void;
  onRules: () => void;
  onWordNum?: () => void;
  onTerms: () => void;
  onPrivacy: () => void;
  onCommunity: () => void;
  onAdmin: () => void;
  /** Arkadaşın masasını izle. */
  /** Gelen masa davetine katıl (davet kodu). */
  onJoinInvite?: (code: string) => void;
}

/** Gülen oyuncu simgesi (koyu daire içinde gülen yüz ve omuzlar; özgün çizim). */
function PlayerIcon() {
  return (
    <svg viewBox="0 0 64 64" className="player-ico">
      <defs><clipPath id="piClip"><circle cx="32" cy="32" r="30" /></clipPath></defs>
      <circle cx="32" cy="32" r="30" fill="#3a3a3a" />
      <g clipPath="url(#piClip)">
        <ellipse cx="32" cy="64" rx="24" ry="20" fill="#ffffff" />
      </g>
      <circle cx="32" cy="25" r="12" fill="#ffffff" />
      <circle cx="32" cy="32" r="30" fill="none" stroke="#2a2a2a" strokeWidth="1.5" />
    </svg>
  );
}

export function Hub({ settings, onSettings, canResume, resumeLabel, onResume, onTables, onSitTable, onTwo, onPractice, onDuel, duelWaiting, onDuelRematch, onShop, onRules, onWordNum, onTerms, onPrivacy, onCommunity, onAdmin, onJoinInvite }: HubProps) {
  const w = useWallet();
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(id);
  }, [toast]);
  const [statsOpen, setStatsOpen] = useState(false);
  const [vipOpen, setVipOpen] = useState(false);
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
      else if (vipLobby) setVipLobby(false);
      else setCloseAsk(true);
    };
    window.addEventListener(BACK_EVENT, onBack);
    return () => window.removeEventListener(BACK_EVENT, onBack);
  });
  const [vipLobby, setVipLobby] = useState(false);
  const [vipTerms, setVipTerms] = useState(false);
  /** VIP Oda: kurallar kabul edilmeden açılmaz. */
  // Sosyete sohbetli masa: yetişkin oyuncu ilk girişte sohbet kurallarını onaylar (VIP ile aynı kurallar)
  const [sosyeteTerms, setSosyeteTerms] = useState(false);
  const openSosyete = () => (isAdult() && !vipTermsAccepted() ? setSosyeteTerms(true) : setSosyeteOpen(true));
  const openVipLobby = () => (!isAdult() ? setToast(t("vipAdultOnly")) : vipTermsAccepted() ? setVipLobby(true) : setVipTerms(true));
  const ownerTaps = useRef(0);
  // Gelen masa davetleri (sunucu açıkken yarım dakikada bir bakılır)
  const [invite, setInvite] = useState<TableInvite | null>(null);
  // Daveti gönderen oyuncuyu engelleme onayı
  const [blockAsk, setBlockAsk] = useState(false);
  useEffect(() => {
    if (!CLOUD || !onJoinInvite || settings.invites === false) return;
    const check = () => friendsStatus().then((r) => setInvite(r.invites?.[0] ?? null), () => {});
    check();
    const id = setInterval(check, 10_000);
    return () => clearInterval(id);
  }, [onJoinInvite, settings.invites]);
  // Çipi biten oyuncunun hediye sayacı (dakikada bir güncellenir)
  const refillAt = w.ready ? wallet.refillAt() : null;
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
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [duelHistoryOpen, setDuelHistoryOpen] = useState(false);
  // Liderlik tabloları (Profilim ve Kumbara'nın altındaki iki düğme)
  const [leaders, setLeaders] = useState<LeaderKind | null>(null);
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
  const NEWS_KEY = "wordokey.news.words3";
  const [newsSeen, setNewsSeen] = useState(() => { try { return localStorage.getItem(NEWS_KEY) === "1"; } catch { return true; } });
  const newsOpen = !newsSeen && settings.gameLang === "tr" && !(w.welcome && !welcomeSeen);
  const closeNews = () => { setNewsSeen(true); try { localStorage.setItem(NEWS_KEY, "1"); } catch { /* yok say */ } };
  const [closed, setClosed] = useState(false);
  const doClose = async () => {
    setCloseAsk(false);
    stopMusic(0.3);
    if (!(await closeGame())) setClosed(true);
  };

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
      {duelHistoryOpen && (
        <DuelHistory onClose={() => setDuelHistoryOpen(false)} busy={!!duelWaiting}
          onRematch={(r) => { setDuelHistoryOpen(false); onDuelRematch?.(r.opp, r.level); }} />
      )}
      <div className="hub-main">
        <div className="hub-left">
          <div className="hub-top">
            <div className="lang-bar">
              <label>
                <span aria-hidden>🌐</span>
                <span className="sr-only">{t("language")}</span>
                <select value={settings.uiLang} onChange={(e) => changeUi(e.target.value as LangCode)} aria-label={t("language")}>
                  {LANG_ORDER.map((c) => <option key={c} value={c}>{LANGS[c].name}</option>)}
                </select>
              </label>
              <label>
                <span className="muted small">{t("wordLanguage")}</span>
                <select value={settings.gameLang} aria-label={t("wordLanguage")}
                  onChange={(e) => onSettings({ ...settings, gameLang: e.target.value as LangCode })}>
                  {PLAYABLE_LANGS.map((c) => <option key={c} value={c}>{LANGS[c].name}</option>)}
                </select>
              </label>
            </div>
          </div>
          <Logo />
          <p className="muted tagline">{t("tagline")}</p>
          <div className="hub-me">
            {(() => {
              // Profil düğmesi: başarı oranı halkası ve seviye adı (seviyenin renginde)
              const me = myRate();
              return (
                <button type="button" className="profile-chip hub-rate" onClick={() => setStatsOpen(true)} aria-label={t("myProfile")}>
                  <Avatar name={settings.name || t("defaultName")} seat={0} size="md" vip={wallet.isVip()} />
                  <span className="hub-rate-text">
                    <span>{t("myProfile")}</span>
                    <b style={{ color: rateTier(me.rate).tier.color }}>{tierName(me.rate)}</b>
                  </span>
                  <RateRing rate={me.rate} size={34} />
                </button>
              );
            })()}
            <button type="button" className="hub-duel-history" onClick={() => setDuelHistoryOpen(true)} aria-label={t("duelHistory")}>
              <span aria-hidden>📜</span>
              <span>{t("duelHistory")}</span>
            </button>
            <button type="button" className="balance kumbara-balance" onClick={onShop} aria-label={t("balanceAria")}>
              <KumbaraIcon size="2.4em" />
              <span className="kumbara-text">
                <span className="kumbara-label">{t("kumbara")}</span>
                <Chips amount={w.balance} big loading={!w.ready} icon={null} />
              </span>
              <span className="plus-chip">+</span>
            </button>
          </div>
          <LeaderButtons onOpen={setLeaders} />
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
          {leaders && <LeadersModal kind={leaders} name={settings.name || t("defaultName")} onClose={() => setLeaders(null)} />}
          {sosyeteOpen && (
            <SosyeteLobby name={settings.name || t("defaultName")} onClose={() => setSosyeteOpen(false)}
              onPick={(tb, mode) => { setSosyeteOpen(false); if (mode === "friend") onTwo(sosyetePrivateOf(tb), "friend"); else onSitTable(tb); }} />
          )}
          {cayhaneOpen && (
            <SosyeteLobby room="cayhane" name={settings.name || t("defaultName")} onClose={() => setCayhaneOpen(false)}
              onPick={(tb) => { setCayhaneOpen(false); onSitTable(tb); }} />
          )}
          {carliOpen && (
            <SosyeteLobby room="carli" name={settings.name || t("defaultName")} onClose={() => setCarliOpen(false)}
              onPick={(tb) => { setCarliOpen(false); onSitTable(tb); }} />
          )}
          {ozelOpen && (
            <TwoLobby name={settings.name || t("defaultName")} onClose={() => setOzelOpen(false)}
              onPick={(tb, mode) => { setOzelOpen(false); onTwo(tb, mode); }} />
          )}
          {vipLobby && (
            <TwoLobby vip name={settings.name || t("defaultName")} gender={settings.gender}
              onGender={(g) => onSettings({ ...settings, gender: g })} onClose={() => setVipLobby(false)}
              onPick={(tb, mode) => { setVipLobby(false); onTwo(tb, mode); }}
              onSeek={(tb, want) => { setVipLobby(false); onSitTable(tb, want); }} />
          )}
          {ozelTerms && <VipTermsModal room="fifty" onAccept={() => { setOzelTerms(false); setOzelOpen(true); }} onClose={() => setOzelTerms(false)} onRead={() => { setOzelTerms(false); onTerms(); }} onPrivacy={() => { setOzelTerms(false); onPrivacy(); }} onCommunity={() => { setOzelTerms(false); onCommunity(); }} />}
          {sosyeteTerms && <VipTermsModal room="sosyete" onAccept={() => { setSosyeteTerms(false); setSosyeteOpen(true); }} onClose={() => setSosyeteTerms(false)} onRead={() => { setSosyeteTerms(false); onTerms(); }} onPrivacy={() => { setSosyeteTerms(false); onPrivacy(); }} onCommunity={() => { setSosyeteTerms(false); onCommunity(); }} />}
          {vipTerms && <VipTermsModal onAccept={() => { setVipTerms(false); setVipLobby(true); }} onClose={() => setVipTerms(false)} onRead={() => { setVipTerms(false); onTerms(); }} onPrivacy={() => { setVipTerms(false); onPrivacy(); }} onCommunity={() => { setVipTerms(false); onCommunity(); }} />}
          {vipOpen && <VipModal onClose={() => setVipOpen(false)} onSubscribed={() => setTimeout(() => { setVipOpen(false); openVipLobby(); }, 1200)} />}
          {statsOpen && <MyStatsModal name={settings.name} onClose={() => setStatsOpen(false)} onJoin={onJoinInvite}
            gender={settings.gender} onGender={(g) => onSettings({ ...settings, gender: g })}
            settings={settings} onSettings={onSettings} />}
        </div>
        <div className="hub-right">
          {/* Ses / müzik / titreşim: sağ sütunun en üstünde, sağ köşede (menü düğmeleri bunun altında) */}
          <div className="toggles hub-toggles">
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
              <button type="button" className="close-game close-corner" onClick={() => setCloseAsk(true)} aria-label={t("closeGame")}><svg className="power-ico" viewBox="0 0 24 24" aria-hidden><path d="M12 3v8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" /><path d="M6.3 6.8a8 8 0 1 0 11.4 0" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" /></svg> {t("close")}</button>
            )}
          </div>
          {/* Özel Oda (2 kişilik): rastgele oyuncu, arkadaş ya da bilgisayar */}
          {/* İlk sıra: VIP Oda ve Kelimelerin Kök Değeri (diğer düğmelerle aynı ebatta) */}
          <div className="hub-row">
            {/* Kelime Düellosu (VIP Oda alt sıraya taşındı) */}
              <button type="button" className="big duel-hub caylak-hub" onClick={onDuel}>
                <span>⚔️ {t("duelTitle")}</span>
                <span className="caylak-sub">{t("entry")} <Chips amount={DUEL_ENTRY} /> → <Chips amount={DUEL_PRIZE} /></span>
                <span className="sosyete-tags"><small className="pro-tag duel-tag">{duelWaiting ? `▶ ${t("duelResumeTag")}` : t("duelHubSub")}</small></span>
              </button>
            {vipRoomOpen() ? (
              <button type="button" className="big vip-hub caylak-hub" onClick={() => (!isAdult() ? setToast(t("vipAdultOnly")) : wallet.isVip() ? openVipLobby() : setVipOpen(true))}>
                <span>👑 {t("vipShort")}</span>
                <span className="sosyete-tags vip-tags"><small className="pro-tag chat-tag"><span className="chat-ico" aria-hidden><MicIcon size="1.3em" color="#ffd54f" /></span><span className="chat-text">{t("vipVoiceTag")}</span></small></span>
              </button>
            ) : (
              <button type="button" className="big vip-hub caylak-hub vip-closed" aria-disabled="true" onClick={() => setToast(t("vipClosedToast"))}>
                <span>👑 {t("vipShort")}</span>
                <span className="sosyete-tags vip-tags"><small className="pro-tag vip-soon-tag">{t("vipClosedTag")}</small></span>
              </button>
            )}
          </div>
          {invite && onJoinInvite && (
            <div className="modal-bg">
              <div className="modal invite-modal" role="alertdialog" aria-label={t("inviteTitle")}>
                <div className="invite-icon" aria-hidden>{isVipType(invite.type) ? "👑" : "🎲"}</div>
                <h3>{t("inviteTitle")}</h3>
                {/* Hangi odaya davet edildiği: VIP Masa ya da Teke Tek Oda (giriş ve ödülüyle) */}
                <div className={`invite-room ${isVipType(invite.type) ? "vip" : "ozel"}`}>
                  {isVipType(invite.type) ? `👑 ${t("inviteToVip")}` : invite.type.startsWith("ozel") ? `🎲 ${t("inviteToOzel")}` : t("inviteToTable", { table: t(`table_${invite.type}` as "table_vip") })}
                  {tableById(invite.type) && !isVipType(invite.type) && (
                    <small>{t("entry")} <Chips amount={tableById(invite.type)!.entry} /> → {t("toWinner")} <Chips amount={winnerPrize(tableById(invite.type)!)} /></small>
                  )}
                </div>
                <p className="invite-text">{t("inviteWaiting", { name: invite.name, table: isVipType(invite.type) ? t("vipShort") : invite.type.startsWith("ozel") ? t("ozelShort") : t(`table_${invite.type}` as "table_vip") })}</p>
                {isVipType(invite.type) && <p className="muted small">{t("inviteVipFree")}</p>}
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
          {canResume && <button type="button" className="primary big" onClick={onResume}>{resumeLabel}</button>}
          {/* Masalar: [Çayhane, Çarli] [Fifty Cent, Sosyete]; ardından [Pratik, Mağaza, Kurallar] */}
          <div className="hub-row">
            <button type="button" className={`${canResume ? "big" : "primary big"} caylak-hub cayhane-hub`} onClick={() => setCayhaneOpen(true)}>
              <span className="cayhane-top"><TeapotIcon /> {t("playCaylak")}</span>
              <span className="tier-rate rookie-tag"><span aria-hidden>🪖</span> {t("cayhaneRookie")}</span>
              <span className="caylak-sub">{t("entry")} <Chips amount={tableById("caylak25")!.entry} /> – <Chips amount={tableById("caylak")!.entry} /></span>
            </button>
            <button type="button" className={`${canResume ? "big" : "primary big"} caylak-hub carli-hub`} onClick={() => setCarliOpen(true)}>
              <span className="carli-top"><DiceIcon /> {t("playCarli")}</span>
              <span className="tier-rate">{t("rateTag", { n: tableById("carli")!.minRate ?? 31 })}</span>
              <span className="caylak-sub">{t("entry")} <Chips amount={tableById("carli")!.entry} /> – <Chips amount={tableById("carli3")!.entry} /></span>
            </button>
          </div>
          <div className="hub-row">
            <button type="button" className="big ozel-hub caylak-hub" onClick={() => (isAdult() && !vipTermsAccepted() ? setOzelTerms(true) : setOzelOpen(true))}>
              <span className="sosyete-tags"><small className="pro-tag chat-tag"><span className="chat-ico" aria-hidden>💬</span><span className="chat-text">{t("sosyeteChatTag")}</span></small></span>
              <span className="ozel-top"><span className="duo-icons" aria-hidden><PlayerIcon /><PlayerIcon /></span> {t("ozelShort")}</span>
              <span className="ozel-rate">{t("rateTag", { n: tableById("ozel2")!.minRate ?? 50 })}</span>
              <span className="caylak-sub">{t("entry")} <Chips amount={tableById("ozel2")!.entry} /> – <Chips amount={tableById("ozel2b")!.entry} /></span>
            </button>
            <button type="button" className={`${canResume ? "big" : "primary big"} caylak-hub usta-hub`} onClick={() => openSosyete()}>
              {/* Sohbet etiketi: yazı tam ortada (simgenin karşısında görünmez bir eş boşluk) */}
              <span className="sosyete-tags"><small className="pro-tag chat-tag"><span className="chat-ico" aria-hidden><MicIcon size="1.3em" color="#ffd54f" /></span><span className="chat-text">{t("sosyeteVoiceTag")}</span><span className="chat-ico ghost" aria-hidden><MicIcon size="1.3em" color="#ffd54f" /></span></small></span>
              <span className="sosyete-top"><span className="top-hat" aria-hidden><TopHatIcon size="1.25em" /></span> <span className="sosyete-name">{t("playUsta")}</span></span>
              <span className="tier-rate">{t("rateTag", { n: tableById("usta")!.minRate ?? 76 })}</span>
              <span className="sosyete-tags"><small className="pro-tag">{t("proLabel")}</small></span>
              <span className="caylak-sub">{t("entry")} <Chips amount={tableById("usta")!.entry} /> – <Chips amount={tableById("usta5")!.entry} /></span>
            </button>
          </div>
          <div className="hub-row hub-row3">
            <button type="button" className="big practice-hub" onClick={onPractice}>{t("practice")}</button>
            <button type="button" className="big shop-hub" onClick={onShop}><CartIcon /> {t("shop")}</button>
            <button type="button" className="big rules-hub" onClick={onRules}>📖 {t("rules")}</button>
          </div>
          {/* Kelimelerin Kök Değeri (tam sıra, ince; VIP Oda üstte Kelime Düellosu'nun yanında; Kapat sağ üst köşede): Pratik, Mağaza, Kurallar sırasının altında. Şikayet / Öneri profil penceresinde; günlük ödül kaldırıldı. */}
            <div className="hub-row hub-row3 hub-util">
            {onWordNum && <button type="button" className="big wordnum-hub wordnum-util" onClick={onWordNum}>{t("wordNumTitle")}</button>}
            </div>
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
              <button type="button" className="primary" onClick={() => { closeWelcome(); onTables(); }}>{t("welcomePlay")}</button>
              <button type="button" onClick={closeWelcome}>{t("welcomeOk")}</button>
            </div>
          </div>
        </div>
      )}
      {/* Yenilik duyurusu (bir kez): Türkçe oyunda 3 harfli Kürtçe ve İngilizce kelimeler geçerli */}
      {newsOpen && (
        <div className="modal-bg" onClick={closeNews}>
          <div className="modal news-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("newsWordsTitle")}>
            <h3>📢 {t("newsWordsTitle")}</h3>
            <p>{t("newsWordsText")}</p>
            <p className="news-examples"><b>{t("newsWordsKu")}</b> {KURMANJI_WORDS.slice(0, 8).join(", ")}…<br /><b>{t("newsWordsEn")}</b> {ENGLISH_WORDS.slice(0, 8).join(", ")}…</p>
            <div className="modal-actions">
              <button type="button" className="primary news-rules" onClick={() => { closeNews(); onRules(); }}>📖 {t("newsWordsRules")}</button>
              <button type="button" onClick={closeNews}>{t("welcomeOk")}</button>
            </div>
          </div>
        </div>
      )}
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
      <div className="legal-links terms-link">
        <button type="button" className="link small" onClick={onTerms}>{t("termsOnly")}</button>
        <span aria-hidden>·</span>
        <button type="button" className="link small" onClick={onCommunity}>{t("communityLink")}</button>
        <span aria-hidden>·</span>
        <button type="button" className="link small" onClick={onPrivacy}>{t("privacyLink")}</button>
        {/* Yönetici paneli (yalnızca sahip modunda) */}
        {isOwner() && <><span aria-hidden>·</span><button type="button" className="link small admin-link" onClick={onAdmin}>🛡️ Yönetici paneli</button></>}
      </div>
      <p className="muted small legal" onClick={() => {
        // Sahip (kontrol) modu: sürüm yazısına 7 kez dokun
        const n = (ownerTaps.current = ownerTaps.current + 1);
        if (n < 7) return;
        ownerTaps.current = 0;
        const on = !isOwner();
        setOwner(on);
        setToast(on ? "🔓 Sahip modu açık: bütün masalar ve VIP açık, çip bitmez (yalnızca bu cihaz)" : "🔒 Sahip modu kapalı");
      }}>{t("legal")} {t("copyright", { year: COPYRIGHT_YEAR })}{typeof __APP_VERSION__ !== "undefined" && ` · v ${__APP_VERSION__}`}{isOwner() && " · 🔓 Sahip modu"}</p>
    </div>
  );
}

/** Telif yılı (sayı biçimlendirmesi uygulanmasın diye metin). */
export const COPYRIGHT_YEAR = "2026";

export function Logo() {
  return <BrandLogo size="lg" />;
}

interface PracticeProps {
  settings: Settings;
  onStart: (s: Settings) => void;
  onBack: () => void;
}

export function Practice({ settings, onStart, onBack }: PracticeProps) {
  const [s, setS] = useState(settings);
  return (
    <div className="page menu practice-page">
      <button type="button" className="link back" onClick={onBack}>{t("back")}</button>
      <h1>{t("practiceTitle")}</h1>
      <p className="muted">{t("practiceDesc")}</p>
      <div className="form">
        <label>
          {t("yourName")}
          <input value={s.name} placeholder={t("defaultName")} maxLength={12} onChange={(e) => setS({ ...s, name: e.target.value })} />
        </label>
        <label>
          {t("opponentLevel")}
          <select value={s.level} onChange={(e) => setS({ ...s, level: e.target.value as BotLevel })}>
            <option value="kolay">{t("level_kolay")}</option>
            <option value="orta">{t("level_orta")}</option>
            <option value="zor">{t("level_zor")}</option>
          </select>
        </label>
        <label>
          {t("gameSpeed")}
          <select value={s.speed} onChange={(e) => setS({ ...s, speed: e.target.value as Settings["speed"] })}>
            <option value="yavas">{t("speed_yavas")}</option>
            <option value="normal">{t("speed_normal")}</option>
            <option value="hizli">{t("speed_hizli")}</option>
          </select>
        </label>
      </div>
      <button type="button" className="primary big" onClick={() => onStart({ ...s, name: s.name.trim() })}>
        {t("start")}
      </button>
    </div>
  );
}

/** Kelime Düellosu kurulumu: bilgisayara karşı (rastgele oyuncu çevrimiçi oyun açılınca). */
/**
 * Kelime Düellosu odası: Fifty Cent gibi masa görünümü (yeşil çuha, Masadan ayrıl, oyuncu).
 * Ad, rakip seviyesi ve oyun hızı sorulmaz: profildeki ad ve ayarlar kullanılır.
 */
/** "Bir daha gösterme" işaretlenince düello karşılama yazısı açılmaz. */
const DUEL_INTRO_KEY = "wordokey.duelIntroHide";

export function DuelSetup({ settings, onStart, onBack }: PracticeProps) {
  const st = loadDuelStats();
  const [soon, setSoon] = useState<"random" | "friend" | null>(null);
  const [intro, setIntro] = useState(() => { try { return localStorage.getItem(DUEL_INTRO_KEY) !== "1"; } catch { return true; } });
  const [introHide, setIntroHide] = useState(false);
  const closeIntro = () => { if (introHide) { try { localStorage.setItem(DUEL_INTRO_KEY, "1"); } catch { /* yok */ } } setIntro(false); };
  const name = settings.name || t("defaultName");
  return (
    <div className="lobby ozel-lobby duel-lobby">
      <div className="lobby-felt">
        <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
        <div className="seat-top vip-search-seat"><span className="vip-radar small" aria-hidden><span>⚔️</span></span> {t("duelTitle")} · {t("duelTwoPlayers")}</div>
        <div className="lobby-me">
          <Avatar name={name} seat={0} size="md" vip={wallet.isVip()} rate={myRate().rate} />
          <span>{name}</span>
        </div>
        <div className="lobby-panel">
          <div className="lobby-info">
            <div className="vip-single duel-single">{t("entry")} <Chips amount={DUEL_ENTRY} /> → {t("toWinner")} <Chips amount={DUEL_PRIZE} /></div>
            <div className="two-choices">
              <button type="button" className="primary duel-random" aria-disabled="true" onClick={() => setSoon("random")}>🎲 {t("tpRandom")}</button>
              <button type="button" className="duel-friend" aria-disabled="true" onClick={() => setSoon("friend")}>👥 {t("tpFriend")}</button>
              <button type="button" className="duel-bot" onClick={() => onStart(settings)}>🤖 {t("tpBot")}</button>
            </div>
            {soon && <p className="duel-soon">{t(soon === "friend" ? "duelFriendSoon" : "duelOnlineSoon")}</p>}
            {st.played > 0 && <p className="duel-record">📊 {t("duelStatLine", { played: st.played, won: st.won, lost: st.lost, drawn: st.drawn, rate: duelRate(st) })}</p>}
          </div>
        </div>
      </div>
      {intro && (
        <div className="modal-bg duel-intro-bg" onClick={closeIntro}>
          <div className="modal duel-intro" role="dialog" aria-label={t("duelIntroTitle")} onClick={(e) => e.stopPropagation()}>
            <h3>⚔️ {t("duelIntroTitle")}</h3>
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
