/**
 * Liderlik tabloları (ana menü): en çok çip kazanan 19 oyuncu ve başarı oranı en yüksek
 * 19 oyuncu (LEADER_SIZE). Oran listesine yalnızca en az LEADER_MIN_GAMES oyun tamamlamış oyuncular girer;
 * en çok oynadığı oyun Pişti olan oyuncu oran listesine giremez.
 * Engellenmiş (banlı) ve askıdaki hesaplar listelenmez. Sonuç kısa süre önbellekte tutulur.
 *
 * Firestore: meta/leaders { at, chips: Leader[], rate: Leader[] }
 */
import { onCall } from "firebase-functions/v2/https";
import { LEADER_MIN_GAMES, LEADER_SIZE } from "../../src/economy/config";
import { ratePercent } from "../../src/economy/tables";
import { IS_EMULATOR, db, uidOf } from "./common";
import { accountOff } from "./admin";
import { chipsListAllowed, rateListAllowed, type PlayCounts } from "../../src/favorite";

/** Sunucudaki oyun sayıları (users.gamesPlayed ve byGame; Word 101 de masa sayısına girdiği için ayrıca düşülür). */
export function playCountsOf(u: FirebaseFirestore.DocumentData): PlayCounts {
  const g = (u.byGame ?? {}) as Record<string, unknown>;
  const n = (k: string) => Number(g[k] ?? 0);
  return { tables: Math.max(0, Number(u.gamesPlayed ?? 0) - n("w101")), w101: n("w101"), uzay: n("uzay"), cifte: n("cifte"), pisti: n("pisti"), tavla: n("tavla"), numokey: n("okeyn") + n("okey101") };
}

export interface Leader { uid: string; name: string; chipsWon: number; rate: number; played: number }

const CACHE_MS = 5 * 60_000;
const cacheRef = () => db.collection("meta").doc("leaders");

function leaderOf(id: string, u: FirebaseFirestore.DocumentData): Leader {
  const played = Number(u.gamesPlayed ?? 0), won = Number(u.gamesWon ?? 0);
  return { uid: id, name: String(u.name || "?").slice(0, 40), chipsWon: Number(u.chipsWon ?? 0), rate: ratePercent(won, played), played };
}

/** İki listeyi hesaplar (önbelleği atlayarak). */
export async function computeLeaders(): Promise<{ chips: Leader[]; rate: Leader[] }> {
  const [chipsSnap, rateSnap] = await Promise.all([
    db.collection("users").orderBy("chipsWon", "desc").limit(LEADER_SIZE * 4).get(),
    db.collection("users").where("gamesPlayed", ">=", LEADER_MIN_GAMES).orderBy("gamesPlayed", "desc").limit(2000).get(),
  ]);
  const chips = chipsSnap.docs
    // En çok oynadığı oyun Tavla olan oyuncu en çok çip listesine giremez (kullanıcının kararı, Aralık 2026)
    .filter((d) => !accountOff(d.data()) && Number(d.data().chipsWon ?? 0) > 0 && chipsListAllowed(playCountsOf(d.data())))
    .slice(0, LEADER_SIZE)
    .map((d) => leaderOf(d.id, d.data()));
  const rate = rateSnap.docs
    // En çok oynadığı oyun Pişti olan oyuncu başarı oranı listesine giremez (kullanıcının kararı, Aralık 2026)
    .filter((d) => !accountOff(d.data()) && rateListAllowed(playCountsOf(d.data())))
    .map((d) => ({ d, exact: Number(d.data().gamesWon ?? 0) / Number(d.data().gamesPlayed) }))
    // Oran eşitse daha çok oyun oynayan önde
    .sort((a, b) => b.exact - a.exact || Number(b.d.data().gamesPlayed) - Number(a.d.data().gamesPlayed))
    .slice(0, LEADER_SIZE)
    .map(({ d }) => leaderOf(d.id, d.data()));
  return { chips, rate };
}

/** Ana menüdeki iki liste. */
export const leaderboards = onCall(async (req) => {
  uidOf(req);
  const now = Date.now();
  if (!IS_EMULATOR) {
    const c = (await cacheRef().get()).data();
    if (c && now - Number(c.at ?? 0) < CACHE_MS) return { chips: c.chips ?? [], rate: c.rate ?? [], minGames: LEADER_MIN_GAMES };
  }
  const fresh = await computeLeaders();
  if (!IS_EMULATOR) await cacheRef().set({ at: now, ...fresh });
  return { ...fresh, minGames: LEADER_MIN_GAMES };
});
