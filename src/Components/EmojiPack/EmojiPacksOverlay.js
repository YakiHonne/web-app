import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import Overlay from "@/Components/Overlay";
import Button from "@/Components/UI/Button";
import { SelectTabs } from "@/Components/SelectTabs";
import BrowseEmojiPacks from "./BrowseEmojiPacks";
import EditEmojiPack from "./EditEmojiPack";
import MyEmojiPacks from "./MyEmojiPacks";
import { hasFollowings } from "@/Helpers/EmojiPacksBrowser";

const TABS = ["mine", "following", "new"];

export default function EmojiPacksOverlay({ initialTab = "mine", exit }) {
  const { t } = useTranslation();
  const userKeys = useSelector((state) => state.userKeys);
  const [tab, setTab] = useState(Math.max(TABS.indexOf(initialTab), 0));
  // null: closed, { base } of a pack to edit, { base: null } for a new one.
  const [editing, setEditing] = useState(null);
  const [version, setVersion] = useState(0);
  const canSign = Boolean(userKeys?.sec || userKeys?.ext || userKeys?.bunker);

  if (editing)
    return (
      <EditEmojiPack
        base={editing.base}
        exit={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          setTab(0);
          setVersion((prev) => prev + 1);
        }}
      />
    );

  return (
    <Overlay exit={exit} width={640}>
      <div className="article-publish emoji-packs">
        <div className="article-publish-section">
          <div className="fit-container fx-scattered fx-wrap" style={{ gap: "12px" }}>
            <div className="emoji-pack-text">
              <h3>{t("AEm8TtL")}</h3>
              <p className="gray-c">{t("AEm9DsC")}</p>
            </div>
            {canSign && (
              <Button
                label={t("AEmDCrP")}
                leftIcon="plus-sign-w"
                onClick={() => setEditing({ base: null })}
              />
            )}
          </div>
          <SelectTabs
            tabs={[t("AEmEMyP"), t("A9TqNxQ"), t("ADOU7Ed")]}
            selectedTab={tab}
            setSelectedTab={setTab}
            fit={true}
          />
        </div>
        {tab === 0 && (
          <MyEmojiPacks
            key={version}
            onBrowse={() => setTab(hasFollowings() ? 1 : 2)}
            onEdit={(base) => setEditing({ base })}
          />
        )}
        {tab > 0 && (
          <BrowseEmojiPacks
            key={TABS[tab]}
            source={TABS[tab]}
            onShowNew={() => setTab(2)}
          />
        )}
      </div>
    </Overlay>
  );
}
