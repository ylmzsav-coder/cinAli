import { addDoc, collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, where } from "firebase/firestore";
import { EmptySeat, InviteSeat, TableLobby, WAIT_SECONDS, shareInvite } from "./Lobby";
import { cloudFeed as feedApi } from "../online/feed";
import { type FriendStatus, type TableInvite, acceptInvite, declineInvite, friendsStatus, inviteFriend, blockPlayer, blockedList, unblockPlayer } from "../online/social";
import { Avatar } from "./Profile";
import { sendGiftTo, tableGifts } from "../online/gifts";
import { useEffect, useMemo, useRef, useState } from "react";
import { gameOf, friendsAllowed, isChatType, isTextChatType, isVoiceType, tableById, turnSecondsFor, winnerPrize, type TableConfig } from "../economy/tables";
import { isAdult } from "../age";
import type { Dictionary } from "../game/dictionary";
import { setGameLang, type LangCode } from "../game/lang";
import { errorText, t, uiLang } from "../i18n";
import { call, currentUser, firestore } from "../online/cloud";
import { loadDictionary } from "../online/dicts";
import type { ChatEvent, SendTextResult } from "../online/chat";
import { rotatedState, type Action, type PublicView, type SeatInfo } from "../online/view";
import { type Settings } from "../storage";
import { Game, type ChatChannel, type PlayerMenu, type RemoteControl } from "./Game";
import { useVoice } from "../online/voice";
import { MatchGame } from "./MatchGame";
import { UZAY } from "./Uzay";
import { CIFTE } from "./Cifte";
import { Pisti } from "./Pisti";
import { Batak } from "./Batak";
import { rotatedBatak, type BatakView } from "../batak/view";
import { rotatedPisti, type PistiView } from "../pisti/view";
import { rotatedMatch, type MatchView } from "../match/rules";
import { tableLabel as labelOf } from "./tableLabel";
const tableLabel = (cfg: TableConfig) => labelOf(cfg.id);


/** Susturulan oyuncular cihazda hatırlanır (tüm masalarda geçerli). */
const MUTED_KEY = "cinali.muted";
function loadMuted(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(MUTED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function saveMuted(s: Set<string>) {
  try {
    localStorage.setItem(MUTED_KEY, JSON.stringify([...s].slice(-500)));
  } catch {
    /* depolama yok */
  }
}

type RawChat = { uid: string; kind: "msg" | "emoji" | "text" | "gift"; id: string; text?: string; at: number };

interface TableDoc {
  type: string;
  private?: boolean;
  /** Arkadaşla oyna: davet edilenler ve reddedenler (uid → ad). */
  invited?: Record<string, string>;
  declined?: Record<string, string>;
  /** Oyundaki arkadaş "oyunum bitince gelirim" dedi. */
  accepted?: Record<string, string>;
  code?: string | null;
  lang: LangCode;
  status: "waiting" | "playing" | "finished" | "abandoned";
  seats: SeatInfo[];
  uids: string[];
  startAt: number;
  deadline: number | null;
  view: string | null;
  payouts?: Record<string, number>;
  /** Bekleyen oyun: hamle 36 saat, oyuncu masadan çıkıp sonra döner. */
  async?: boolean;
}

/** Masaya nasıl girildiği. */
export type OnlineEntry =
  | { kind: "public"; table: TableConfig; bot?: boolean; again?: number }
  /** inviteUid: profildeki arkadaş listesinden oyun isteği; masa açılınca o arkadaşa davet gider. */
  | { kind: "create"; table: TableConfig; inviteUid?: string; async?: boolean }
  | { kind: "join"; code: string }
  /** Profilim → Aktif oyunlarım: oturulan bekleyen oyuna dönüş. */
  | { kind: "resume"; tableId: string };

interface Props {
  entry: OnlineEntry;
  settings: Settings;
  /** Sohbet balonlarını aç/kapat. */
  onChat?: (on: boolean, privateTable: boolean) => void;
  /** Menüye dön (masa sürmeye devam eder; tekrar girince kaldığı yerden). */
  onExit: () => void;
  /** Oyun bitti ya da masadan kalkıldı. */
  onDone: () => void;
  /** Oyun bitince aynı masa türünde yeni oyun (yalnızca herkese açık masalarda). */
  onAgain?: (table: TableConfig) => void;
  /** Oyun bitince kabul edilen arkadaş davetinin özel odasına geç. */
  onJoinCode?: (code: string) => void;
}

export function OnlineTable({ entry, settings, onChat, onExit, onDone, onAgain, onJoinCode }: Props) {
  const [uid, setUid] = useState<string | null>(null);
  const [tableId, setTableId] = useState<string | null>(null);
  const [doc_, setDoc] = useState<TableDoc | null>(null);
  const [rack, setRack] = useState<{ seat: number; rack: unknown[] } | null>(null);
  const [dict, setDict] = useState<Dictionary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [chatRaw, setChatRaw] = useState<RawChat[]>([]);
  const [dmRaw, setDmRaw] = useState<(RawChat & { to: string })[]>([]);
  const [muted, setMuted] = useState<Set<string>>(loadMuted);
  // Engellenen oyuncular (sunucuda): mesajları susturulanlar gibi gizlenir
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  useEffect(() => {
    void blockedList().then((r) => setBlocked(new Set(r.blocked.map((b) => b.uid))), () => {});
  }, []);

  // Oyun sırasında gelen arkadaş davetleri (10 sn'de bir). Kabul edilen davet oyun bitince açılır.
  const [invites, setInvites] = useState<TableInvite[]>([]);
  // Takip ettiklerim (arkadaş listesi): oyuncu kartındaki "Takip et" düğmesi için
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const status = doc_?.status;
  const inGame = status === "playing" || status === "finished";
  useEffect(() => {
    if (!inGame) return;
    let alive = true;
    const load = () => void friendsStatus().then((r) => { if (alive) { setInvites(r.invites ?? []); setFollowing(new Set((r.friends ?? []).map((f) => f.uid))); } }, () => {});
    load();
    const iv = setInterval(load, 10_000);
    return () => { alive = false; clearInterval(iv); };
  }, [inGame]);
  const acceptOne = (inv: TableInvite) => {
    setInvites((l) => l.map((x) => (x.tableId === inv.tableId ? { ...x, accepted: true } : x)));
    void acceptInvite(inv.tableId).catch(() => setInvites((l) => l.filter((x) => x.tableId !== inv.tableId)));
  };
  const declineOne = (inv: TableInvite) => {
    setInvites((l) => l.filter((x) => x.tableId !== inv.tableId));
    void declineInvite(inv.tableId).catch(() => {});
  };
  const goInvite = invites.find((x) => x.accepted && x.tableId !== tableId);

  // Masaya otur (oturduğu masa varsa ona döner)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const user = await currentUser();
        if (!alive) return;
        setUid(user.uid);
        // Çevrimiçi masada "Sen" yerine ayırt edilebilir bir ad
        const name = settings.name || t("guestName", { n: String(parseInt(user.uid.slice(0, 6), 36) % 10000).padStart(4, "0") });
        // Davet linkiyle ilk kez gelen oyuncunun kumbarası henüz oluşmamış olabilir:
        // masaya katılmadan önce hesabın hazır olduğundan emin ol (tekrar çağrılabilir).
        await call("bootstrap", { name: settings.name });
        const res =
          entry.kind === "resume"
            ? { tableId: entry.tableId }
            : entry.kind === "join"
            ? await call<{ tableId: string }>("joinPrivateTable", { code: entry.code, name })
            : await call<{ tableId: string }>(entry.kind === "create" ? "createPrivateTable" : "joinTable", {
                type: entry.table.id,
                lang: settings.gameLang,
                name,
                ...(entry.kind === "create" && entry.async ? { async: true } : {}),
              });
        if (alive) setTableId(res.tableId);
        // "Bilgisayara karşı oyna": masa açılır açılmaz bilgisayarla başlar
        if (alive && entry.kind === "public" && entry.bot) await call("startTable", { tableId: res.tableId }).catch(() => {});
      } catch (e) {
        if (alive) setError(errorText(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [entry, settings.gameLang, settings.name]);

  // Masayı ve kendi ıstakanı canlı dinle
  useEffect(() => {
    if (!tableId || !uid) return;
    const db = firestore();
    const off1 = onSnapshot(doc(db, "tables", tableId), (s) => setDoc((s.data() as TableDoc) ?? null), (e) => setError(errorText(e)));
    const off2 = onSnapshot(doc(db, "tables", tableId, "hands", uid), (s) => setRack((s.data() as { seat: number; rack: unknown[] }) ?? null));
    const off3 = onSnapshot(
      query(collection(db, "tables", tableId, "chat"), orderBy("at", "desc"), limit(30)),
      (s) =>
        setChatRaw(
          s.docs.map((d) => {
            const x = d.data({ serverTimestamps: "estimate" });
            return { uid: x.uid, kind: x.kind, id: x.id ?? "", text: x.text, at: x.at?.toMillis?.() ?? Date.now() };
          }),
        ),
      (e) => console.warn("chat listener", e.code, e.message),
    );
    // Kişiye özel mesajlar: yalnızca bizim gönderdiğimiz ya da bize gelenler (kural: pair içinde olmak)
    const off4 = onSnapshot(
      query(collection(db, "tables", tableId, "dm"), where("pair", "array-contains", uid), orderBy("at", "desc"), limit(30)),
      (s) =>
        setDmRaw(
          s.docs.map((d) => {
            const x = d.data({ serverTimestamps: "estimate" });
            return { uid: x.uid, to: x.to, kind: "text" as const, id: "", text: x.text, at: x.at?.toMillis?.() ?? Date.now() };
          }),
        ),
      (e) => console.warn("dm listener", e.code, e.message),
    );
    return () => {
      off1();
      off2();
      off3();
      off4();
    };
  }, [tableId, uid]);

  // Masanın dilinin sözlüğü (istemci tarafı ön kontrol için)
  useEffect(() => {
    if (!doc_) return;
    // Sözlük Word Okey ve Word 101 için gerekir (Uzay ve Çiftetelli'de kelime yok)
    const g = gameOf(tableById(doc_.type));
    if (g === "uzay" || g === "cifte" || g === "pisti" || g === "batak") return;
    setGameLang(doc_.lang);
    loadDictionary(doc_.lang).then(setDict, () => setError(t("dictError")));
  }, [doc_?.lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bekleme odası: süre dolunca masayı botlarla başlat
  const startedRef = useRef(false);
  useEffect(() => {
    if (doc_?.status !== "waiting") return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [doc_?.status]);
  useEffect(() => {
    if (!tableId || doc_?.status !== "waiting" || doc_.private || now < doc_.startAt || startedRef.current) return;
    startedRef.current = true;
    call("startTable", { tableId }).catch(() => {
      startedRef.current = false;
    });
  }, [now, doc_, tableId]);

  // Süre bekçisi: sırası gelen oyuncu bağlantısını kaybetse ya da uygulamayı kapatsa da oyun durmasın;
  // süre dolunca masadaki her oyuncu sunucuya haber verir (süreyi sunucu denetler, işlem bir kez yapılır)
  const liveDeadline = doc_?.status === "playing" ? doc_.deadline : null;
  useEffect(() => {
    if (!tableId || !liveDeadline) return;
    let id = 0;
    const arm = (ms: number) => {
      id = window.setTimeout(() => {
        void call("claimTimeout", { tableId }).catch(() => {});
        arm(4000);
      }, Math.min(ms, 2_000_000_000));
    };
    arm(Math.max(0, liveDeadline - Date.now()) + 2500);
    return () => window.clearTimeout(id);
  }, [tableId, liveDeadline]);

  const remote: RemoteControl | null = useMemo(
    () =>
      tableId
        ? {
            send: (action: Action) => call("act", { tableId, action }),
            timeout: () => call("claimTimeout", { tableId }),
            nextHand: () => call("nextHand", { tableId }),
            deadline: doc_?.deadline ?? null,
          }
        : null,
    [tableId, doc_?.deadline],
  );

  // Sohbet: gönderenin koltuğunu bizim görünümümüze çevir (0 = biz)
  const chat: ChatChannel | undefined = useMemo(() => {
    if (!tableId || !uid || !doc_ || !rack) return undefined;
    const events: ChatEvent[] = [];
    for (const m of chatRaw) {
      if (muted.has(m.uid) || blocked.has(m.uid)) continue; // susturulan oyuncunun mesajları görünmez
      const abs = doc_.seats.findIndex((s) => s.uid === m.uid);
      const n = doc_.seats.length;
      if (abs < 0) continue;
      if (m.kind === "gift") {
        // id: "hediye:alıcıUid" → balonda alıcının adı
        const [gid, to] = m.id.split(":");
        events.push({ seat: (abs - rack.seat + n) % n, kind: "gift", id: gid, text: doc_.seats.find((s) => s.uid === to)?.name ?? "", at: m.at });
        continue;
      }
      events.push({ seat: (abs - rack.seat + n) % n, kind: m.kind, id: m.id, text: m.text, at: m.at });
    }
    for (const m of dmRaw) {
      if (muted.has(m.uid) || blocked.has(m.uid)) continue;
      const n = doc_.seats.length;
      const abs = doc_.seats.findIndex((s) => s.uid === m.uid);
      const absTo = doc_.seats.findIndex((s) => s.uid === m.to);
      if (abs < 0 || absTo < 0) continue;
      events.push({ seat: (abs - rack.seat + n) % n, kind: "text", id: "", text: m.text, to: (absTo - rack.seat + n) % n, at: m.at });
    }
    const uidAtSeat = (seat: number) => doc_.seats[(seat + rack.seat) % doc_.seats.length]?.uid ?? null;
    return {
      events,
      send: (kind, id) => addDoc(collection(firestore(), "tables", tableId, "chat"), { uid, kind, id, at: serverTimestamp() }),
      // Oyuncular arası serbest yazışma: Sosyete ve Fifty Cent (küfür filtresi sunucuda); 18 yaş altına kapalı
      sendText: isTextChatType(doc_.type) && isAdult()
        ? (text: string, to?: number) => call<SendTextResult>("sendText", { tableId, text, uiLang: uiLang(), ...(to ? { to: uidAtSeat(to) } : {}) })
        : undefined,
      canWhisper: (seat: number) => seat !== 0 && !!uidAtSeat(seat) && !blocked.has(uidAtSeat(seat) ?? ""),
    };
  }, [chatRaw, dmRaw, tableId, uid, doc_, rack, muted, blocked]);

  // Oyuncu menüsü: görünümdeki koltuğu gerçek koltuğa çevirip uid bul
  const playerMenu: PlayerMenu | undefined = useMemo(() => {
    if (!doc_ || !rack || !tableId) return undefined;
    const uidAt = (seat: number) => doc_.seats[(seat + rack.seat) % doc_.seats.length]?.uid ?? null;
    return {
      available: (seat) => seat !== 0 && !!uidAt(seat),
      isMuted: (seat) => muted.has(uidAt(seat) ?? ""),
      toggleMute: (seat) => {
        const u = uidAt(seat);
        if (!u) return;
        const next = new Set(muted);
        if (next.has(u)) next.delete(u);
        else next.add(u);
        saveMuted(next);
        setMuted(next);
      },
      report: (seat) => call("reportPlayer", { tableId, targetUid: uidAt(seat), reason: "chat" }),
      sendGift: async (seat, giftId) => {
        const u = uidAt(seat);
        if (!u) throw new Error("userNotFound");
        await sendGiftTo(u, giftId, tableId);
      },
      loadGifts: async (seat) => {
        const u = uidAt(seat);
        if (!u) return [];
        return (await tableGifts(tableId, u)).gifts;
      },
      isFollowing: (seat) => following.has(uidAt(seat) ?? ""),
      toggleFollow: async (seat) => {
        const u = uidAt(seat);
        if (!u) throw new Error("userNotFound");
        const on = !following.has(u);
        await feedApi.follow(u, on);
        setFollowing((cur) => { const next = new Set(cur); if (on) next.add(u); else next.delete(u); return next; });
        return on;
      },
      feedAuthor: (seat) => {
        const s = doc_.seats[(seat + rack.seat) % doc_.seats.length];
        if (!s?.uid || s.bot) return null;
        // Fotoğraf, oyun sayısı ve en çok oynadığı oyun Akış'taki paylaşımlarından tamamlanır
        return { uid: s.uid, name: s.name, photo: null, rate: s.rate ?? 0, played: 0, won: 0, favorite: null };
      },
      isBlocked: (seat) => blocked.has(uidAt(seat) ?? ""),
      toggleBlock: async (seat) => {
        const u = uidAt(seat);
        if (!u) return;
        const s = doc_.seats.find((x) => x.uid === u);
        const next = new Set(blocked);
        if (next.has(u)) {
          await unblockPlayer(u);
          next.delete(u);
        } else {
          await blockPlayer(u, s?.name ?? "?");
          next.add(u);
        }
        setBlocked(next);
      },
    };
  }, [doc_, rack, tableId, muted, blocked, following]);

  // Sesli sohbet (Sosyete, 18+): masadaki diğer gerçek oyuncularla; mikrofonunu açan herkes
  // mikrofonunu açan herkesle konuşur. Susturulan ya da engellenen oyuncunun sesi çalınmaz
  const voicePeers = useMemo(() => (doc_ && uid && isVoiceType(doc_.type) && isAdult() && (doc_.status === "playing" || doc_.status === "finished")
    ? doc_.seats.filter((s) => s.uid && s.uid !== uid && !s.bot).map((s) => s.uid as string) : []), [doc_, uid]);
  const voiceSilenced = useMemo(() => new Set([...muted, ...blocked]), [muted, blocked]);
  const voice = useVoice(voicePeers.length ? tableId : null, uid, voicePeers, voiceSilenced);

  const leave = async () => {
    // Onay, oyun ekranındaki "Oyundan çık" penceresinde alınır
    try {
      if (tableId) await call("leaveTable", { tableId });
    } catch {
      /* yine de çık */
    }
    onDone();
  };

  if (error)
    return (
      <div className="page">
        <button type="button" className="link" onClick={onDone}>{t("back")}</button>
        <p className="toast error-toast">{error}</p>
      </div>
    );

  if (!doc_ || !uid) return <div className="page"><p className="muted">{t("connecting")}</p></div>;
  const cfg = tableById(doc_.type) ?? (entry.kind !== "join" && entry.kind !== "resume" ? entry.table : undefined);
  if (!cfg) return <div className="page"><p className="muted">{t("connecting")}</p></div>;

  if (doc_.status === "waiting" && !doc_.private) {
    // Rastgele eşleşme (bütün masalar aynı bekleme düzeninde): çevrimiçi oyuncu aranır,
    // süre (38 sn) dolunca ya da "Şimdi başlat" ile boş koltuklara bilgisayar oturur
    const left = Math.min(WAIT_SECONDS, Math.max(0, Math.ceil((doc_.startAt - now) / 1000)));
    const size = cfg.players ?? 4;
    const me = Math.max(0, doc_.seats.findIndex((x) => x?.uid === uid));
    // Koltuklar: 2 kişilikte rakip üstte; 4 kişilikte karşıdaki üstte, sonraki sağda, önceki solda
    const order = size === 2 ? [1] : [2, 3, 1];
    const others = order.map((k) => doc_.seats[(me + k) % size]?.name ?? null);
    return (
      <TableLobby name={doc_.seats[me]?.name ?? settings.name} entry={cfg.entry} prize={winnerPrize(cfg)} players={size} friends={false}
        className={`online-lobby ${size === 2 ? "opp-searching" : "online-waiting"}`} remaining={left} others={others}
        onStart={() => void call("startTable", { tableId }).catch(() => {})} onLeave={() => void leave()} />
    );
  }

  if (doc_.status === "waiting") {
    const left = Math.max(0, Math.ceil((doc_.startAt - now) / 1000));
    const size = cfg.players ?? 4;
    const seats = [...doc_.seats, ...Array(Math.max(0, size - doc_.seats.length)).fill(null)] as (SeatInfo | null)[];
    return (
      <div className="page menu">
        <h1>{t("waitingTitle")}</h1>
        <p className="muted">{t("tableTitle", { name: tableLabel(cfg) })}</p>
        <div className="waiting-seats">
          {seats.map((s, i) => (
            s ? <div key={i} className="waiting-seat taken">{s.name}</div>
              : doc_.private && friendsAllowed(cfg)
                ? <InviteSeat key={i} className="waiting-seat" onInvite={() => void shareInvite(doc_.code ?? undefined)} />
                : <EmptySeat key={i} className="waiting-seat" />
          ))}
        </div>
        {doc_.private ? (
          <PrivateLobby code={doc_.code ?? ""} isHost={doc_.seats[0]?.uid === uid} onStart={() => call("startTable", { tableId })}
            tableId={tableId!} seatedUids={doc_.uids} invitedMap={doc_.invited ?? {}} declinedMap={doc_.declined ?? {}} acceptedMap={doc_.accepted ?? {}}
            autoInvite={entry.kind === "create" ? entry.inviteUid : undefined} async={doc_.async} />
        ) : (
          <>
            <p className="muted">{t("waitingDesc", { n: left })}</p>
            <button type="button" className="primary big" onClick={() => void call("startTable", { tableId }).catch(() => {})}>{t("startNow")}</button>
          </>
        )}
        {doc_.async && (
          <>
            <p className="async-note">{t("asyncBadge")}</p>
            <p className="muted small">{t("asyncWaitingNote")}</p>
            <button type="button" className="primary big async-to-menu" onClick={onExit}>{t("asyncToMenu")}</button>
          </>
        )}
        <button type="button" className="big" onClick={leave}>{t("leaveTable")}</button>
      </div>
    );
  }

  if (doc_.status === "abandoned") {
    onDone();
    return null;
  }

  // Oyun sırasında gelen arkadaş daveti ("oyunun bitince benimle oynar mısın?")
  const finished = doc_.status === "finished";
  const strip = doc_.status === "playing" || finished
    ? <InviteStrip invites={invites} finished={finished} onAccept={acceptOne} onDecline={declineOne}
        onGo={(code) => (onJoinCode ? onJoinCode(code) : onDone())} />
    : null;

  const game = gameOf(cfg);
  // Pişti: kâğıt masası
  if (game === "pisti") {
    if (!doc_.view || !rack || !tableId) return <div className="page"><p className="muted">{t("connecting")}</p></div>;
    const pv = rotatedPisti(JSON.parse(doc_.view) as PistiView, rack.seat);
    return (
      <>
      <Pisti settings={settings} onBack={onExit} onShop={onExit}
        online={{
          view: pv,
          hand: rack.rack as never,
          deadline: doc_.deadline,
          entry: cfg.entry,
          prize: winnerPrize(cfg),
          payout: doc_.payouts?.[uid],
          send: (cardId) => call("act", { tableId, action: { type: "play", cardId } }),
          chat, voice,
          timeout: () => call("claimTimeout", { tableId }),
          leave: () => void leave(),
          done: onDone,
          again: onAgain && !goInvite && entry.kind === "public" && doc_.status === "finished" ? () => onAgain(entry.table) : undefined,
        }} />
      {strip}
      </>
    );
  }
  // Batak: 4 kişilik kâğıt masası
  if (game === "batak") {
    if (!doc_.view || !rack || !tableId) return <div className="page"><p className="muted">{t("connecting")}</p></div>;
    return (
      <>
      <Batak settings={settings} onBack={onExit} onShop={onExit}
        online={{
          id: tableId,
          view: rotatedBatak(JSON.parse(doc_.view) as BatakView, rack.seat),
          hand: rack.rack as never,
          deadline: doc_.deadline,
          entry: cfg.entry,
          prize: winnerPrize(cfg),
          payout: doc_.payouts?.[uid],
          send: (action) => call("act", { tableId, action }),
          // Masada tek gerçek oyuncu varsa el sonunda beklemeden sonraki ele geçebilir
          nextHand: doc_.uids.length === 1 ? () => call("nextHand", { tableId }) : undefined,
          chat,
          leave: () => void leave(),
          done: onDone,
          again: onAgain && !goInvite && entry.kind === "public" && doc_.status === "finished" ? () => onAgain(entry.table) : undefined,
        }} />
      {strip}
      </>
    );
  }
  // Uzay ve Çiftetelli: çek-at masası
  if (game === "uzay" || game === "cifte") {
    if (!doc_.view || !rack || !tableId) return <div className="page"><p className="muted">{t("connecting")}</p></div>;
    const mv = JSON.parse(doc_.view) as MatchView;
    const seed = [...tableId].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1_000_000, 7);
    return (
      <>
      <MatchGame variant={game === "uzay" ? UZAY : CIFTE} settings={settings} onBack={onExit} onShop={onExit}
        online={{
          state: rotatedMatch(mv, rack.seat, rack.rack as never, seed),
          deadline: doc_.deadline,
          entry: cfg.entry,
          prize: winnerPrize(cfg),
          payout: doc_.payouts?.[uid],
          send: (action) => call("act", { tableId, action }),
          chat, voice,
          timeout: () => call("claimTimeout", { tableId }),
          leave: () => void leave(),
          done: onDone,
          again: onAgain && !goInvite && entry.kind === "public" && doc_.status === "finished" ? () => onAgain(entry.table) : undefined,
        }} />
      {strip}
      </>
    );
  }

  if (!doc_.view || !rack || !dict || !remote) return <div className="page"><p className="muted">{t("loadingDict")}</p></div>;
  setGameLang(doc_.lang);
  const view = JSON.parse(doc_.view) as PublicView;
  const state = rotatedState(view, rack.seat, rack.rack as never);

  return (
    <>
    <Game
      remote={remote}
      chat={chat}
      chatEnabled={doc_.private ? settings.chatInvite !== false : settings.chat}
      onChatEnabled={onChat && ((on) => onChat(on, !!doc_.private))}
      chatRoom={isTextChatType(doc_.type) && isAdult()}
      voice={voice}
      playerMenu={playerMenu}
      seatChips={doc_.seats.map((_, i) => {
        const s = doc_.seats[(i + rack.seat) % doc_.seats.length];
        return s && !s.bot && typeof s.chipsWon === "number" ? s.chipsWon : null;
      })}
      seatRates={doc_.seats.map((_, i) => {
        const s = doc_.seats[(i + rack.seat) % doc_.seats.length];
        return s && !s.bot && typeof s.rate === "number" ? s.rate : null;
      })}
      dict={dict}
      state={state}
      level={cfg.level}
      speed={settings.speed}
      turnSeconds={turnSecondsFor(cfg)}
      sound={settings.sound}
      vibration={settings.vibration}
      onChange={() => {}}
      onExit={onExit}
      onNewGame={onDone}
      onContinue={onAgain && !goInvite && entry.kind === "public" && doc_.status === "finished" ? () => onAgain(entry.table) : undefined}
      onLeave={doc_.status === "playing" ? leave : undefined}
      tableName={tableLabel(cfg)} tableId={cfg.id} duelArrange={cfg.game === "w101"} prize={winnerPrize(cfg)}
      payout={doc_.payouts?.[uid]}
      idleStreak={isChatType(doc_.type) ? doc_.seats.find((x) => x.uid === uid)?.autoStreak ?? 0 : 0}
    />
    {strip}
    </>
  );
}

/** Özel masa bekleme alanı: davet kodu, paylaş, (kurucu için) başlat. */
function PrivateLobby({ code, isHost, onStart, tableId, seatedUids, invitedMap, declinedMap, acceptedMap, autoInvite, async: asyncTable }: { async?: boolean; code: string; isHost: boolean; onStart: () => Promise<unknown>; tableId: string; seatedUids: string[]; invitedMap: Record<string, string>; declinedMap: Record<string, string>; acceptedMap: Record<string, string>; autoInvite?: string }) {
  // Arkadaş listesinden doğrudan davet.
  // Liste 10 sn'de bir yenilenir: çevrimiçi / oyunda / çevrimdışı durumu canlı görünür.
  const [friends, setFriends] = useState<FriendStatus[] | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const invited = new Set([...sent, ...Object.keys(invitedMap)]);
  useEffect(() => {
    if (!isHost) return;
    const load = () => friendsStatus().then((r) => setFriends(r.friends), () => setFriends((f) => f ?? []));
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, [isHost]);
  const inviteOne = async (f: FriendStatus) => {
    try {
      await inviteFriend(tableId, f.uid);
      setSent((s) => new Set(s).add(f.uid));
      setMsg(t(f.tableStatus === "playing" ? "inviteQueuedTo" : "inviteSentTo", { name: f.name }));
    } catch (e) {
      setMsg(errorText(e));
    }
  };
  const [msg, setMsg] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  // Profildeki arkadaş listesinden gelen oyun isteği: masa açılınca arkadaşa bir kez davet gider
  const autoSent = useRef(false);
  useEffect(() => {
    if (!isHost || !autoInvite || autoSent.current || invitedMap[autoInvite]) return;
    autoSent.current = true;
    inviteFriend(tableId, autoInvite).then(
      () => { setSent((s) => new Set(s).add(autoInvite)); setMsg(t("gameRequestSent")); },
      (e) => setMsg(errorText(e)),
    );
  }, [isHost, autoInvite, tableId]);
  const link = `${location.origin}${location.pathname}#join=${code}`;
  const share = async () => {
    const text = t("inviteText", { code });
    try {
      if (navigator.share) {
        await navigator.share({ title: "Word Uzay Okey", text, url: link });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${link}`);
      setMsg(t("copied"));
    } catch {
      /* paylaşım iptal edildi */
    }
  };
  return (
    <div className="private-lobby">
      {isHost && (
        <div className="friend-list lobby-friends">
          <div className="stat-label">👥 {t("inviteFromFriends")}</div>
          {friends === null ? <p className="muted small">…</p> : friends.filter((f) => !seatedUids.includes(f.uid)).length === 0 ? (
            <p className="muted small">{t("noFriendsYet")}</p>
          ) : (
            friends.filter((f) => !seatedUids.includes(f.uid)).slice(0, 12).map((f) => {
              const declined = !!declinedMap[f.uid];
              const done = invited.has(f.uid) && !declined;
              const status = !f.online ? t("offline") : f.tableStatus === "playing" ? t("friendInGame") : f.tableStatus === "waiting" ? t("friendAtTable") : t("friendFree");
              return (
                <div key={f.uid} className={`friend-row ${f.online ? "" : "is-offline"}`}>
                  <span className="friend-ava"><Avatar name={f.name} seat={1} size="sm" /><i className={`presence ${f.online ? "on" : ""}`} aria-hidden /></span>
                  <span className="friend-name">{f.name}<small className="muted">{declined ? `✖ ${t("inviteDeclined")}` : acceptedMap[f.uid] ? `✓ ${t("inviteAcceptedBy")}` : done ? `✓ ${f.tableStatus === "playing" ? t("inviteWaitsGame") : t("inviteSent")}` : status}</small></span>
                  <button type="button" className="primary small-btn" disabled={(!f.online && !asyncTable) || done} title={!f.online && !asyncTable ? t("offline") : undefined} onClick={() => void inviteOne(f)}>
                    {done ? "✓" : declined ? t("inviteAgain") : t("inviteSeat")}
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
      <div className="muted small">{t("tableCode")}</div>
      <div className="invite-code" aria-label={t("tableCode")}>{code}</div>
      <button type="button" className="primary big" onClick={share}>📨 {t("invite")}</button>
      {msg && <div className="toast">{msg}</div>}
      {isHost ? (
        <button type="button" className="big" disabled={starting} onClick={() => {
          setStarting(true);
          onStart().catch((e) => {
            setStarting(false);
            setMsg(errorText(e));
          });
        }}>{t("startNow")}</button>
      ) : (
        <p className="muted">{t("hostWillStart")}</p>
      )}
    </div>
  );
}

/**
 * Oyun sırasında gelen davet şeridi: oyunu durdurmaz.
 * "Ali: Oyunun bitince benimle Uzay oynar mısın?" → Kabul et / Reddet.
 * Kabul edilince oyun bitince "Ali'nin masasına geç" penceresi çıkar; 9 sn sonra kendiliğinden geçer.
 */
function InviteStrip({ invites, finished, onAccept, onDecline, onGo }: {
  invites: TableInvite[]; finished: boolean;
  onAccept: (inv: TableInvite) => void; onDecline: (inv: TableInvite) => void; onGo: (code: string) => void;
}) {
  const accepted = invites.find((x) => x.accepted);
  const pending = accepted ? undefined : invites.find((x) => !x.accepted);
  const [left, setLeft] = useState(9);
  const [stay, setStay] = useState(false);
  const go = finished && accepted && !stay ? accepted : undefined;
  useEffect(() => {
    if (!go) return;
    setLeft(9);
    const iv = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(iv);
  }, [go?.tableId]);
  useEffect(() => {
    if (go && left <= 0) onGo(go.code);
  }, [left, go]);

  if (go) {
    return (
      <div className="modal-bg invite-go-bg">
        <div className="modal invite-go" role="dialog" aria-label={t("goToInvite", { name: go.name })}>
          <h3>🎮 {t("inviteWaitingYou", { name: go.name })}</h3>
          <p>{labelOf(go.type)}</p>
          <button type="button" className="primary big invite-go-btn" onClick={() => onGo(go.code)}>
            {t("goToInvite", { name: go.name })} ({Math.max(0, left)})
          </button>
          <button type="button" className="link small-btn invite-go-stay" onClick={() => { setStay(true); onDecline(go); }}>{t("inviteNotNow")}</button>
        </div>
      </div>
    );
  }
  if (accepted && !finished) {
    return <div className="invite-strip accepted" role="status">✓ {t("inviteStripWaiting", { name: accepted.name })}</div>;
  }
  if (!pending) return null;
  return (
    <div className="invite-strip" role="alert">
      <span>🎮 {t("inviteStripText", { name: pending.name, game: labelOf(pending.type) })}</span>
      <button type="button" className="primary small-btn invite-strip-yes" onClick={() => onAccept(pending)}>{t("accept")}</button>
      <button type="button" className="small-btn invite-strip-no" onClick={() => onDecline(pending)}>{t("decline")}</button>
    </div>
  );
}
