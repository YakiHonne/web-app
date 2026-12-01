import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { saveUsers } from "@/Helpers/DB";
import useUserProfile from "@/Hooks/useUsersProfile";
import EmojiGrid from "./EmojiGrid";
import EmojiPackActions from "./EmojiPackActions";

const SHOWN_EMOJIS = 24;

/** Preview of a kind 30030 emoji pack. */
export default function EmojiPackCard({
  pack,
  hint,
  actions,
  showKind = false,
  hideBroken = false,
}) {
  const { t } = useTranslation();
  const { userProfile } = useUserProfile(pack.pubkey, false);
  const [isBroken, setIsBroken] = useState(false);

  useEffect(() => {
    saveUsers([pack.pubkey]);
  }, [pack.pubkey]);

  if (hideBroken && isBroken) return null;
  const details = [
    showKind && t("AEm3PcK"),
    t("AEm4CnT", { count: pack.emojis.length }),
    pack.users > 0 && t("AEm5FoU", { count: pack.users }),
    userProfile &&
      !userProfile.empty &&
      (userProfile.display_name || userProfile.name),
  ].filter(Boolean);

  return (
    <div
      className="fit-container fx-centered fx-col fx-start-v sc-s-18 emoji-pack"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="fit-container fx-scattered fx-wrap" style={{ gap: "12px" }}>
        <div className="emoji-pack-text">
          <p dir="auto">{pack.title}</p>
          <p className="gray-c">{details.join(" - ")}</p>
        </div>
        <div className="fx-centered fx-wrap">
          {actions}
          <EmojiPackActions pack={pack} hint={hint} />
        </div>
      </div>
      <EmojiGrid
        emojis={pack.emojis}
        max={SHOWN_EMOJIS}
        onBroken={() => setIsBroken(true)}
      />
    </div>
  );
}
