import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSelector } from "react-redux";
import { onOpenEmojiPacks } from "@/Helpers/EmojiPacksSheet";

const EmojiPacksOverlay = dynamic(() => import("./EmojiPacksOverlay"), {
  ssr: false,
});

export default function EmojiPacksHost() {
  const userKeys = useSelector((state) => state.userKeys);
  const [tab, setTab] = useState("");

  useEffect(() => onOpenEmojiPacks(setTab), []);
  useEffect(() => setTab(""), [userKeys?.pub]);

  if (!tab || !userKeys) return null;
  return <EmojiPacksOverlay initialTab={tab} exit={() => setTab("")} />;
}
