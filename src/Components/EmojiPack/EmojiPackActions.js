import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import Button from "@/Components/UI/Button";
import LoginSignup from "@/Components/LoginSignup";
import useCustomEmojis from "@/Hooks/useCustomEmojis";
import { addEmojiPack, removeEmojiPack } from "@/Helpers/CustomEmojis";

export default function EmojiPackActions({ pack, hint = "" }) {
  const { t } = useTranslation();
  const userKeys = useSelector((state) => state.userKeys);
  const { packs, missing, isLoaded } = useCustomEmojis();
  const [isLoading, setIsLoading] = useState(false);
  const [isLogin, setIsLogin] = useState(false);
  const isAdded =
    packs.some(({ address }) => address === pack.address) ||
    missing.includes(pack.address);
  const canSign =
    !userKeys || Boolean(userKeys.sec || userKeys.ext || userKeys.bunker);

  const handleClick = async () => {
    if (!userKeys) {
      setIsLogin(true);
      return;
    }
    setIsLoading(true);
    if (isAdded) await removeEmojiPack(pack.address);
    else await addEmojiPack(pack, hint);
    setIsLoading(false);
  };

  if (!canSign) return null;
  return (
    <>
      {isLogin && <LoginSignup exit={() => setIsLogin(false)} />}
      <Button
        label={t(isAdded ? "AzkTxuy" : "ARWeWgJ")}
        type={isAdded ? "gray" : "primary"}
        onClick={handleClick}
        loading={isLoading}
        disabled={!!userKeys && !isLoaded && !isAdded}
      />
    </>
  );
}
