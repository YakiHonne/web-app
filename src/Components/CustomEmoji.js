import React, { useState } from "react";

export default function CustomEmoji({ shortcode, url, onFail }) {
  const [failedUrl, setFailedUrl] = useState("");
  const label = `:${shortcode}:`;
  if (failedUrl === url) return <>{label}</>;
  return (
    <img
      src={url}
      alt={label}
      title={label}
      className="custom-emoji"
      loading="lazy"
      onError={() => (onFail ? onFail() : setFailedUrl(url))}
    />
  );
}
