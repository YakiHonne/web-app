import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { openUpgradeSheet } from "@/Store/Slides/Upgrade";
import useAccess from "@/Hooks/useAccess";
import DatePicker from "@/Components/DatePicker";
import Icon from "@/Components/Icon";
import { checkForLUDS, convertDate } from "@/Helpers/Encryptions";
import {
  FREE_ZAP_GOAL_LIMIT,
  getLnurlInfo,
  isAboveFreeLimit,
  sanitizeGoalAmount,
} from "@/Helpers/ZapGoals";

export const EMPTY_GOAL = { amount: "", description: "", closedAt: null };

export const GOAL_ERRORS = {
  amount: "AvysizV",
  limit: "AnTKumO",
  description: "AkZQ0Op",
  closedAt: "AByyESy",
  noAddress: "Av5K561",
  noZaps: "AJbLvSR",
};

/** "" when the user can receive goal zaps, otherwise a GOAL_ERRORS key. */
export function useGoalWalletError() {
  const userMetadata = useSelector((state) => state.userMetadata);
  const lnurl = checkForLUDS(userMetadata?.lud06, userMetadata?.lud16);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!lnurl) {
      setError("noAddress");
      return;
    }
    setError("");
    getLnurlInfo(lnurl).then((info) => {
      if (!cancelled && info && !info.allowsNostr) setError("noZaps");
    });
    return () => {
      cancelled = true;
    };
  }, [lnurl]);

  return error;
}

export default function ZapGoalForm({ value, onChange, walletError, note }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { isPaid } = useAccess();
  const [showDatePicker, setShowDatePicker] = useState(false);
  const update = (patch) => onChange({ ...value, ...patch });
  const overLimit = isAboveFreeLimit(value.amount, isPaid);

  return (
    <div className="fit-container fx-centered fx-col" style={{ gap: "16px" }}>
      {showDatePicker && (
        <DatePicker
          close={() => setShowDatePicker(false)}
          selected={value.closedAt}
          remove={false}
          onSelect={(closedAt) => {
            update({ closedAt });
            setShowDatePicker(false);
          }}
        />
      )}
      {walletError && (
        <p className="fit-container red-c">{t(GOAL_ERRORS[walletError])}</p>
      )}
      <div className="fit-container" style={{ position: "relative" }}>
        <input
          type="text"
          inputMode="numeric"
          className="if ifs-full"
          aria-label={t("AFCN0xT")}
          placeholder={t("AFCN0xT")}
          value={value.amount ? Number(value.amount).toLocaleString("en") : ""}
          onChange={(e) => update({ amount: sanitizeGoalAmount(e.target.value) })}
          style={{ paddingInlineEnd: "4rem" }}
        />
        <span
          className="gray-c"
          style={{
            position: "absolute",
            insetInlineEnd: "1rem",
            top: "50%",
            transform: "translateY(-50%)",
          }}
        >
          {t("A8ck81V")}
        </span>
      </div>
      {overLimit && (
        <div
          className="fit-container fx-scattered fx-wrap sc-s-18 box-pad-h-m box-pad-v-m"
          style={{ gap: "12px" }}
        >
          <p style={{ flex: "1 1 240px" }}>
            {t("AnTKumO", { max: FREE_ZAP_GOAL_LIMIT.toLocaleString("en") })}
          </p>
          <button
            type="button"
            className="btn btn-normal"
            onClick={(e) => {
              e.stopPropagation();
              dispatch(openUpgradeSheet({ context: "zap_goal" }));
            }}
          >
            {t("AGo17y4")}
          </button>
        </div>
      )}
      <input
        type="text"
        className="if ifs-full"
        aria-label={t("AM6TPts")}
        placeholder={t("AAv0fZK")}
        value={value.description}
        maxLength={300}
        onChange={(e) => update({ description: e.target.value })}
      />
      <div className="fit-container fx-scattered">
        <div
          className="fx-centered pointer"
          onClick={() => setShowDatePicker(true)}
        >
          <Icon name="calendar" size={20} />
          <p>
            {value.closedAt
              ? t("AEbcFYx", {
                  date: convertDate(new Date(value.closedAt * 1000), true, t),
                })
              : t("A0OGy2d")}
          </p>
        </div>
        {value.closedAt && (
          <button
            type="button"
            className="btn btn-gst"
            onClick={() => update({ closedAt: null })}
          >
            {t("AzkTxuy")}
          </button>
        )}
      </div>
      {note && <p className="fit-container gray-c">{note}</p>}
    </div>
  );
}
