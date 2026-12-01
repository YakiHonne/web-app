import React, { useState } from "react";
import Icon from "./Icon";

export default function EmojiImg({ content }) {
  const [failedUrl, setFailedUrl] = useState("");
  if (!content)
    return (
      <Icon name={"heart-bold"} isColored size={24} isBoldThemeColor={true} />
    );
  if (content.startsWith("http") && failedUrl !== content)
    return (
      <img
        src={content}
        alt=""
        loading="lazy"
        style={{ width: "20px", height: "20px", objectFit: "contain" }}
        onError={() => setFailedUrl(content)}
      />
    );
  if (["+", "-"].includes(content) || content.startsWith("http"))
    return (
      <Icon name={"heart-bold"} isColored size={20} isBoldThemeColor={true} />
    );
  return <p className="p-medium">{content}</p>;
}
