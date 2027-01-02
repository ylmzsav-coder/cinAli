import { roomHasChat } from "../chatDemo";
import { t } from "../i18n";
import { BotTag } from "./BotTag";
import { MicIcon } from "./MicIcon";

/** Oda etiketi: çevrimiçi masada "sohbetli oda", bilgisayara karşı oyunda bunu açıkça söyler. */
export function RoomTag({ voice = false }: { voice?: boolean }) {
  return roomHasChat()
    ? <div className="room-tag">💬 {voice && <MicIcon size="1em" />} {t("sosyeteChat")}</div>
    : <div className="room-tag room-bots"><BotTag /> {t("roomBots")}</div>;
}
