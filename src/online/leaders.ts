/** Liderlik tabloları (sunucudan). */
import { call } from "./cloud";

export interface Leader { uid: string; name: string; chipsWon: number; rate: number; played: number }
export const fetchLeaders = () => call<{ chips: Leader[]; rate: Leader[]; minGames: number }>("leaderboards", {});
