import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { setToast, setToPublish } from "@/Store/Slides/Publishers";
import Overlay from "@/Components/Overlay";
import Button from "@/Components/UI/Button";
import { InitEvent } from "@/Helpers/Controlers";
import { ZAP_GOAL_KIND } from "@/Helpers/ZapGoals";

export default function RemoveZapGoal({ goal, exit, onRemoved }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const userRelays = useSelector((state) => state.userRelays);
  const [isLoading, setIsLoading] = useState(false);

  const remove = async () => {
    setIsLoading(true);
    const deletion = await InitEvent(5, "", [
      ["e", goal.id],
      ["k", String(ZAP_GOAL_KIND)],
    ]);
    if (!deletion) {
      setIsLoading(false);
      dispatch(setToast({ type: 2, desc: t("AT94ell") }));
      return;
    }
    dispatch(setToPublish({ eventInitEx: deletion, allRelays: userRelays }));
    onRemoved();
  };

  return (
    <Overlay exit={exit} width={450}>
      <div
        className="fx-centered fx-col fx-start-v box-pad-h box-pad-v"
        style={{ gap: "20px" }}
      >
        <h3>{t("A2gPSEx")}</h3>
        <p dir="auto" className="zap-goal-quote">
          {goal.description && <span>{goal.description}</span>}
          <span className="gray-c">
            {goal.target.toLocaleString("en")} {t("A8ck81V")}
          </span>
        </p>
        <p className="gray-c">{t("AXcUuz2")}</p>
        <div className="fit-container fx-centered fx-wrap" style={{ gap: "12px" }}>
          <Button
            label={t("AKp7gTe")}
            type="gray"
            style={{ flex: "1 1 160px" }}
            onClick={exit}
            disabled={isLoading}
          />
          <Button
            label={t("ARv3gLm")}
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
