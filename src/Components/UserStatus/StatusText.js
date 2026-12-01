import React from "react";
import CustomEmoji from "@/Components/CustomEmoji";
import { splitByEmojis } from "@/Helpers/EmojiTags";
import { shortenStatus } from "@/Helpers/UserStatus";

/** The text of a status, with its custom emojis. */
export default function StatusText({ status }) {
  const parts = splitByEmojis(shortenStatus(status.content), status.emojis);
  return (
    <>
      {parts.map((part, index) =>
        typeof part === "string" ? (
          <React.Fragment key={index}>{part}</React.Fragment>
        ) : (
          <CustomEmoji key={index} shortcode={part.shortcode} url={part.url} />
        ),
      )}
    </>
  );
}
