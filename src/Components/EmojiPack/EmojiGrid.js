import React, { useEffect, useState } from "react";
import CustomEmoji from "@/Components/CustomEmoji";

export default function EmojiGrid({ emojis, max, onBroken }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [failed, setFailed] = useState(new Set());
  const shown = isExpanded ? emojis : emojis.slice(0, max);
  const rest = emojis.length - shown.length;

  const isBroken = shown.every(({ url }) => failed.has(url));

  useEffect(() => {
    if (isBroken) onBroken?.();
  }, [isBroken]);

  const handleFail = (url) => setFailed((prev) => new Set(prev).add(url));

  return (
    <div className="emoji-grid">
      {shown
        .filter(({ url }) => !failed.has(url))
        .map(({ shortcode, url }, index) => (
          <CustomEmoji
            key={`${shortcode}-${index}`}
            shortcode={shortcode}
            url={url}
            onFail={() => handleFail(url)}
          />
        ))}
      {rest > 0 && (
        <button
          type="button"
          className="emoji-strip-btn"
          onClick={() => setIsExpanded(true)}
        >
          +{rest.toLocaleString("en")}
        </button>
      )}
    </div>
  );
}
