import { useEffect, useState } from "react";
import { GIFTS, GIFT_CONVERT_RATE, type Gift, type GiftCategory, convertValue, giftById } from "../economy/gifts";
import { useWallet } from "../economy/useWallet";
import { errorText, formatNumber, t } from "../i18n";
import { CLOUD } from "../online/cloud";
import { type ReceivedGift, convertAllGifts, convertGift, myGifts, sendGiftTo } from "../online/gifts";
import { type FriendStatus, friendsStatus } from "../online/social";
import { Avatar } from "./Profile";
import { KumbaraIcon } from "./Kumbara";
import { Chips } from "./Chips";
import { GiftIcon } from "./GiftIcon";

const CATS: GiftCategory[] = ["erkek", "kadin", "herkes"];
const CAT_ICON: Record<GiftCategory, string> = { erkek: "🤵", kadin: "👩", herkes: "🎁" };

/** Hediye kataloğu: Erkeklere / Kadınlara / Herkese sekmeleri. */
export function GiftCatalog({ onPick, selected }: { onPick: (g: Gift) => void; selected?: string }) {
  const [cat, setCat] = useState<GiftCategory>("erkek");
  return (
    <div className="gift-catalog">
      <div className="gift-tabs" role="tablist">
        {CATS.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={cat === c} className={cat === c ? "on" : ""} onClick={() => setCat(c)}>
            {CAT_ICON[c]} {t(`giftCat_${c}` as "giftCat_erkek")}
          </button>
        ))}
      </div>
      <div className="gift-grid">
        {GIFTS.filter((g) => g.category === cat).map((g) => (
          <button key={g.id} type="button" className={`gift-item ${selected === g.id ? "on" : ""}`} onClick={() => onPick(g)}>
            <span className="gift-emoji" aria-hidden><GiftIcon id={g.id} size="1.15em" /></span>
            <span className="gift-name">{t(`gift_${g.id}` as "gift_gul")}</span>
            {g.joke && <span className="gift-joke">{t(`gift_note_${g.id}` as "gift_note_abakus")}</span>}
            <Chips amount={g.value} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Belirli bir oyuncuya hediye seç ve gönder (oyundan). */
export function GiftSendModal({ toName, onSend, onClose }: { toName: string; onSend: (g: Gift) => Promise<void>; onClose: () => void }) {
  const w = useWallet();
  const [pick, setPick] = useState<Gift | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const send = async () => {
    if (!pick) return;
    setBusy(true);
    setMsg(null);
    try {
      await onSend(pick);
      setMsg({ text: t("giftSent", { gift: t(`gift_${pick.id}` as "gift_gul"), name: toName }) });
      setTimeout(onClose, 1200);
    } catch (e) {
      setMsg({ text: errorText(e), error: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal gift-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("giftSendTitle", { name: toName })}>
        <button type="button" className="profile-close" onClick={onClose} aria-label={t("close")}>✕</button>
        <h3>🎁 {t("giftSendTitle", { name: toName })}</h3>
        <div className="muted small">{t("yourBalance")} <Chips amount={w.balance} icon={<KumbaraIcon size="1.3em" />} /></div>
        <GiftCatalog onPick={setPick} selected={pick?.id} />
        {msg && <p className={msg.error ? "error" : "toast"}>{msg.text}</p>}
        <button type="button" className="primary gift-send-btn" disabled={!pick || busy || (!!pick && w.balance < pick.value)} onClick={() => void send()}>
          {pick ? <><GiftIcon id={pick.id} size="1.3em" /> {t("giftSendBtn", { gift: t(`gift_${pick.id}` as "gift_gul"), n: formatNumber(pick.value) })}</> : t("giftChoose")}
        </button>
        <p className="muted small">{t("giftNote", { pct: Math.round(GIFT_CONVERT_RATE * 100) })}</p>
      </div>
    </div>
  );
}

/** Mağazadan hediye: önce hediye, sonra arkadaş seçilir. */
export function GiftShop() {
  const [pick, setPick] = useState<Gift | null>(null);
  const [friends, setFriends] = useState<FriendStatus[] | null>(null);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  useEffect(() => {
    if (CLOUD) friendsStatus().then((r) => setFriends(r.friends), () => setFriends([]));
  }, []);
  const send = async (f: FriendStatus) => {
    if (!pick) return;
    try {
      await sendGiftTo(f.uid, pick.id);
      setMsg({ text: t("giftSent", { gift: t(`gift_${pick.id}` as "gift_gul"), name: f.name }) });
      setPick(null);
    } catch (e) {
      setMsg({ text: errorText(e), error: true });
    }
  };
  return (
    <section className="gift-shop">
      <h2>🎁 {t("giftShop")}</h2>
      <p className="muted small">{t("giftShopDesc", { pct: Math.round(GIFT_CONVERT_RATE * 100) })}</p>
      <GiftCatalog onPick={(g) => { setPick(g); setMsg(null); }} selected={pick?.id} />
      {msg && <div className={msg.error ? "error" : "toast"}>{msg.text}</div>}
      {pick && (
        <div className="modal-bg" onClick={() => setPick(null)}>
          <div className="modal gift-modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="profile-close" onClick={() => setPick(null)} aria-label={t("close")}>✕</button>
            <div className="gift-big" aria-hidden><GiftIcon id={pick.id} size="1.1em" /></div>
            <h3>{t(`gift_${pick.id}` as "gift_gul")} · <Chips amount={pick.value} /></h3>
            {!CLOUD ? (
              <p className="muted">{t("giftShopOffline")}</p>
            ) : friends === null ? (
              <p className="muted">…</p>
            ) : friends.length === 0 ? (
              <p className="muted">{t("giftNoFriends")}</p>
            ) : (
              <div className="friend-list">
                <div className="stat-label">{t("giftToWhom")}</div>
                {friends.map((f) => (
                  <div key={f.uid} className="friend-row">
                    <Avatar name={f.name} seat={1} size="sm" />
                    <span className="friend-name">{f.name}</span>
                    <button type="button" className="primary small-btn" onClick={() => void send(f)}>🎁 {t("giftSendShort")}</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** Profilde gelen hediyeler: sakla ya da çipe dönüştür. */
export function MyGiftsPanel() {
  const [list, setList] = useState<ReceivedGift[] | null>(null);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const load = () => {
    if (CLOUD) myGifts().then(setList, (e) => setMsg({ text: errorText(e), error: true }));
  };
  useEffect(load, []);
  if (!CLOUD) return <div className="friends-panel"><p className="muted">{t("giftsSoon")}</p></div>;
  const conv = async (g: ReceivedGift) => {
    try {
      const r = await convertGift(g.id);
      setMsg({ text: t("giftConverted", { n: formatNumber(r.chips) }) });
      load();
    } catch (e) {
      setMsg({ text: errorText(e), error: true });
    }
  };
  return (
    <div className="friends-panel">
      {msg && <p className={msg.error ? "error" : "toast"}>{msg.text}</p>}
      {list === null ? (
        <p className="muted">…</p>
      ) : list.length === 0 ? (
        <p className="muted">{t("giftsEmpty")}</p>
      ) : (
        <div className="friend-list">
          {list.map((g) => {
            const def = giftById(g.giftId);
            return (
              <div key={g.id} className={`friend-row ${g.converted ? "dim" : ""}`}>
                <span className="gift-row-emoji" aria-hidden><GiftIcon id={g.giftId} size="1.1em" /></span>
                <span className="friend-name">
                  {def ? t(`gift_${def.id}` as "gift_gul") : g.giftId}
                  <small className="muted">{t("giftFrom", { name: g.fromName })} · {new Date(g.at).toLocaleDateString()}</small>
                </span>
                {g.converted ? (
                  <span className="muted small">{t("giftWasConverted")}</span>
                ) : (
                  <button type="button" className="primary small-btn" onClick={() => void conv(g)}>
                    {t("giftConvertBtn", { n: formatNumber(convertValue(g)) })}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Profil kartındaki hediye vitrini: çipe dönüştürülmemiş hediyeler (aynı hediyeden kaç tane
 * olduğu) ve "Hediyeleri çipe dönüştür" düğmesi (hepsi birden, her biri değerinin %80'i).
 */
export function ProfileGifts() {
  const [list, setList] = useState<ReceivedGift[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const load = () => {
    if (CLOUD) myGifts().then(setList, (e) => setMsg({ text: errorText(e), error: true }));
  };
  useEffect(load, []);
  if (!CLOUD) return null;
  const kept = (list ?? []).filter((g) => !g.converted);
  const groups = new Map<string, number>();
  for (const g of kept) groups.set(g.giftId, (groups.get(g.giftId) ?? 0) + 1);
  const total = kept.reduce((n, g) => n + convertValue(g), 0);
  const convertAll = async () => {
    setBusy(true);
    try {
      const r = await convertAllGifts();
      setMsg({ text: t("giftsAllConverted", { count: r.count, n: formatNumber(r.chips) }) });
      load();
    } catch (e) {
      setMsg({ text: errorText(e), error: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="profile-gifts" aria-label={t("myGifts")}>
      <div className="profile-gifts-head">🎁 {t("myGifts")} {kept.length > 0 && <span className="muted">({kept.length})</span>}</div>
      {list === null ? (
        <p className="muted small">…</p>
      ) : kept.length === 0 ? (
        <p className="muted small">{t("giftsEmpty")}</p>
      ) : (
        <>
          <div className="profile-gifts-row">
            {[...groups.entries()].map(([id, n]) => {
              const def = giftById(id);
              return (
                <span key={id} className="profile-gift" title={def ? t(`gift_${def.id}` as "gift_gul") : id}>
                  <GiftIcon id={id} size="1.6em" />
                  {n > 1 && <b>×{n}</b>}
                </span>
              );
            })}
          </div>
          <button type="button" className="primary profile-gifts-convert" disabled={busy} onClick={() => void convertAll()}>
            🪙 {t("giftsConvertAll", { n: formatNumber(total) })}
          </button>
        </>
      )}
      {msg && <p className={msg.error ? "error small" : "toast"}>{msg.text}</p>}
    </section>
  );
}

/** Rakibin profil kartında hediyeleri (yalnızca görüntü, adetleriyle). */
export function SeatGifts({ load }: { load: () => Promise<{ giftId: string; count: number }[]> }) {
  const [list, setList] = useState<{ giftId: string; count: number }[] | null>(null);
  useEffect(() => {
    let live = true;
    load().then((g) => live && setList(g), () => live && setList([]));
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const total = (list ?? []).reduce((n, g) => n + g.count, 0);
  return (
    <section className="profile-gifts seat-gifts" aria-label={t("giftsOfPlayer")}>
      <div className="profile-gifts-head">🎁 {t("giftsOfPlayer")} {total > 0 && <span className="muted">({total})</span>}</div>
      {list === null ? (
        <p className="muted small">…</p>
      ) : list.length === 0 ? (
        <p className="muted small">{t("giftsNoneOther")}</p>
      ) : (
        <div className="profile-gifts-row">
          {list.map(({ giftId, count }) => {
            const def = giftById(giftId);
            return (
              <span key={giftId} className="profile-gift" title={def ? t(`gift_${def.id}` as "gift_gul") : giftId}>
                <GiftIcon id={giftId} size="1.6em" />
                {count > 1 && <b>×{count}</b>}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}
