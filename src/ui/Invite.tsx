import { useState } from "react";
import { useFitToScreen } from "./fit";
import { INVITE_FRIEND_BONUS, INVITE_SHARE_REWARD } from "../economy/config";
import { formatNumber, t } from "../i18n";
import { canClaimShareReward, claimShareReward, inviteLink, inviteRewardsOn, shareInvite } from "../invite";

/** Arkadaşını davet et penceresi: davet linki, Paylaş ve Kopyala; paylaşınca günlük ödül. */
export function InviteModal({ onClose, onToast }: { onClose: () => void; onToast: (s: string) => void }) {
  const link = inviteLink();
  const [canReward, setCanReward] = useState(canClaimShareReward);
  const fitRef = useFitToScreen<HTMLDivElement>();
  const text = t("refShareText", { chips: formatNumber(INVITE_FRIEND_BONUS), link });
  const done = (how: "shared" | "copied" | "cancel") => {
    if (how === "cancel") return;
    const n = claimShareReward();
    setCanReward(false);
    onToast(n > 0 ? t("refRewardToast", { n: formatNumber(n) }) : t(how === "copied" ? "refCopied" : "refThanks"));
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div ref={fitRef} className="modal ref-invite-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("refTitle")}>
        <p className="welcome-gift" aria-hidden>🎁</p>
        <h3>{t("refTitle")}</h3>
        {inviteRewardsOn() ? (
          <ul className="invite-rewards">
            <li>{t("refFriendGets", { n: formatNumber(INVITE_FRIEND_BONUS) })}</li>
            <li>{canReward ? t("refYouGet", { n: formatNumber(INVITE_SHARE_REWARD) }) : t("refYouGot")}</li>
          </ul>
        ) : (
          <p>{t("refNoReward")}</p>
        )}
        <input className="invite-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label={t("refTitle")} />
        <div className="modal-actions">
          <button type="button" className="primary" onClick={async () => done(await shareInvite(text, t("refTitle")))}>{t("refShare")}</button>
          <button type="button" onClick={async () => {
            try { await navigator.clipboard.writeText(text); done("copied"); } catch { /* panoya yazılamadı: link kutusundan seçilebilir */ }
          }}>{t("refCopy")}</button>
          <button type="button" onClick={onClose}>{t("close")}</button>
        </div>
      </div>
    </div>
  );
}

/** Davet linkiyle gelen oyuncuya hediye bildirimi. */
export function InviteBonusModal({ chips, onClose }: { chips: number; onClose: () => void }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal welcome-modal invite-bonus" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("refBonusTitle")}>
        <p className="welcome-gift" aria-hidden>🎁</p>
        <h3>{t("refBonusTitle")}</h3>
        <p>{t("refBonusText", { n: formatNumber(chips) })}</p>
        <div className="modal-actions">
          <button type="button" className="primary" onClick={onClose}>{t("welcomePlay")}</button>
        </div>
      </div>
    </div>
  );
}
