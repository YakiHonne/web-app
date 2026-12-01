import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import Overlay from "@/Components/Overlay";
import Button from "@/Components/UI/Button";
import { deleteEmojiPack } from "@/Helpers/CustomEmojis";

export default function DeleteEmojiPack({ pack, exit, onDeleted }) {
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);

  const remove = async () => {
    setIsLoading(true);
    if (await deleteEmojiPack(pack.address)) onDeleted();
    else setIsLoading(false);
  };

  return (
    <Overlay exit={exit} width={450}>
      <div
        className="fx-centered fx-col fx-start-v box-pad-h box-pad-v"
        style={{ gap: "20px" }}
      >
        <h3>{t("AEmKDeP")}</h3>
        <p dir="auto" className="zap-goal-quote">
          <span>{pack.title}</span>
        </p>
        <p className="gray-c">{t("AEmLDeD")}</p>
        <div className="fit-container fx-centered fx-wrap" style={{ gap: "12px" }}>
          <Button
            label={t("AB4BSCe")}
            type="gray"
            style={{ flex: "1 1 160px" }}
            onClick={exit}
            disabled={isLoading}
          />
          <Button
            label={t("Almq94P")}
            type="red"
            style={{ flex: "1 1 160px" }}
            onClick={remove}
            loading={isLoading}
          />
        </div>
      </div>
    </Overlay>
  );
}
