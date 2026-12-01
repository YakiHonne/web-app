import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import EmojiPicker from "emoji-picker-react";
import Icon from "@/Components/Icon";
import EmojiPanel from "@/Components/EmojiPack/EmojiPanel";
import useCustomEmojis from "@/Hooks/useCustomEmojis";
import { openEmojiPacks } from "@/Helpers/EmojiPacksSheet";

/** Emoji picker with a tab for each emoji pack of the connected account. */
export default function EmojiPickerWithCustom({ onSelect, height, ...props }) {
  const { t } = useTranslation();
  const userKeys = useSelector((state) => state.userKeys);
  const { groups } = useCustomEmojis();
  // "" is the standard picker, otherwise the pack in view.
  const [active, setActive] = useState("");
  const [target, setTarget] = useState({ key: "", request: 0 });
  const isCustom = active && groups.some(({ key }) => key === active);

  const openGroup = (key) => {
    setActive(key);
    setTarget((prev) => ({ key, request: prev.request + 1 }));
  };

  return (
    <div className="emoji-picker">
      {userKeys && (
        <div className="emoji-strip" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!isCustom}
            className={`emoji-strip-btn ${isCustom ? "" : "emoji-strip-active"}`}
            aria-label={t("AEmZStE")}
            title={t("AEmZStE")}
            onClick={() => setActive("")}
          >
            😀
          </button>
          <div className="emoji-strip-packs no-scrollbar">
            {groups.map(({ key, title, image, emojis }) => {
              const label = title || t("AEmBSgL");
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active === key}
                  className={`emoji-strip-btn ${active === key ? "emoji-strip-active" : ""}`}
                  aria-label={label}
                  title={label}
                  onClick={() => openGroup(key)}
                >
                  <StripImage sources={[image, emojis[0].url]} label={label} />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="emoji-strip-btn"
            aria-label={t("AEmJBrP")}
            title={t("AEmJBrP")}
            onClick={() => openEmojiPacks(groups.length > 0 ? "mine" : "following")}
          >
            <Icon name="plus-sign" size={20} />
          </button>
        </div>
      )}
      {isCustom ? (
        <EmojiPanel
          groups={groups}
          target={target}
          height={height}
          onActive={setActive}
          onSelect={onSelect}
        />
      ) : (
        <EmojiPicker
          reactionsDefaultOpen={true}
          previewConfig={{ showPreview: false }}
          lazyLoadEmojis={true}
          height={height}
          {...props}
          onEmojiClick={(data) => onSelect(data.emoji, null)}
        />
      )}
    </div>
  );
}

const StripImage = ({ sources, label }) => {
  const urls = sources.filter(Boolean);
  const [index, setIndex] = useState(0);
  if (!urls[index]) return <span>{label.slice(0, 2)}</span>;
  return (
    <img
      src={urls[index]}
      alt=""
      loading="lazy"
      onError={() => setIndex(index + 1)}
    />
  );
};
