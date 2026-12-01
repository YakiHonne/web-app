import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { nip19 } from "nostr-tools";
import Icon from "@/Components/Icon";
import LoginSignup from "@/Components/LoginSignup";
import ShowUsersList from "@/Components/ShowUsersList";
import Spinner from "@/Components/Spinner";
import UserProfilePic from "@/Components/UserProfilePic";
import useUserProfile from "@/Hooks/useUsersProfile";
import useZapGoalProgress from "@/Hooks/useZapGoal";
import { checkForLUDS, convertDate } from "@/Helpers/Encryptions";
import { getGoalZapProps } from "@/Helpers/ZapGoals";
import { saveUsers } from "@/Helpers/DB";
import { getUser } from "@/Helpers/Controlers";

const PaymentGateway = dynamic(() => import("@/Components/PaymentGateway"), {
  ssr: false,
});

const SHOWN_ZAPPERS = 5;

const encodeTarget = (goal) => {
  try {
    const [kind, pubkey, ...identifier] = goal.aTag.split(":");
    if (pubkey !== goal.pubkey) return "";
    return nip19.naddrEncode({
      kind: Number(kind),
      pubkey,
      identifier: identifier.join(":"),
    });
  } catch {
    return "";
  }
};

export default function ZapGoalCard({ goal, onRemove }) {
  const { t } = useTranslation();
  const userKeys = useSelector((state) => state.userKeys);
  const { raised, zappers, status, recipients, isEnded } = useZapGoalProgress(goal);
  // A goal split between several people cannot be paid with a single zap.
  const recipient =
    goal.beneficiaries.length === 1 ? goal.beneficiaries[0] : "";
  const { userProfile } = useUserProfile(recipient, false);
  const [showCashier, setShowCashier] = useState(false);
  const [isLogin, setIsLogin] = useState(false);
  const [showZappers, setShowZappers] = useState(false);

  const lnurl =
    recipients.get(recipient)?.lnurl ||
    checkForLUDS(userProfile?.lud06, userProfile?.lud16);
  const isOwn = userKeys?.pub === recipient;
  const canZap = recipient && lnurl && !isOwn && !isEnded;
  const isReady = status === "ready";
  const percent = goal.target > 0 ? Math.floor((raised * 100) / goal.target) : 0;
  const isReached = isReady && raised >= goal.target;
  const target = useMemo(() => encodeTarget(goal), [goal]);
  const amount = isReady
    ? t("AfWnfmr", {
        raised: raised.toLocaleString("en"),
        target: goal.target.toLocaleString("en"),
      })
    : `${goal.target.toLocaleString("en")} ${t("A8ck81V")}`;

  return (
    <div
      className="fit-container fx-centered fx-col fx-start-v sc-s-18 zap-goal-card"
      onClick={(e) => e.stopPropagation()}
    >
      {isLogin && <LoginSignup exit={() => setIsLogin(false)} />}
      {showCashier && (
        <PaymentGateway
          recipientAddr={lnurl}
          recipientPubkey={recipient}
          paymentAmount={0}
          nostrEventIDEncode={target}
          {...getGoalZapProps(goal)}
          exit={() => setShowCashier(false)}
        />
      )}
      {showZappers && (
        <ShowUsersList
          exit={() => setShowZappers(false)}
          title={t("AVDZ5cJ")}
          list={zappers.map((zapper) => zapper.pubkey)}
          extras={zappers}
        />
      )}
      <div className="zap-goal-head">
        {goal.description && (
          <p className="zap-goal-title" dir="auto">
            {goal.description}
          </p>
        )}
        <div className="zap-goal-side">
          <Zappers zappers={zappers} onClick={() => setShowZappers(true)} />
          <div className={`zap-goal-pill ${isReached ? "green-c" : "orange-c"}`}>
            <Icon name="bolt-bold" size={16} isColored={!isReached} />
            {t(isReached ? "A2lzx2a" : "AmajdJ1")}
          </div>
        </div>
      </div>
      <div className="fit-container fx-scattered fx-wrap" style={{ gap: "10px" }}>
        {status === "unverified" ? (
          <p className="gray-c">{t("AZexZ9Y")}</p>
        ) : (
          <p
            className="zap-goal-percent"
            style={isReady ? undefined : { gap: "12px" }}
            dir="ltr"
          >
            {isReady ? (
              raised > 0 && percent === 0 ? "<1" : percent
            ) : (
              <Spinner size={36} />
            )}
            <span>%</span>
          </p>
        )}
        {goal.closedAt && (
          <p className="gray-c">
            {t(isEnded ? "AjZuhXL" : "AEbcFYx", {
              date: convertDate(new Date(goal.closedAt * 1000), false, t),
            })}
          </p>
        )}
      </div>
      <ZapGoalBar
        percent={goal.target > 0 ? (raised * 100) / goal.target : 0}
        label={amount}
        isReached={isReached}
      />
      {(canZap || onRemove) && (
        <div className="fit-container fx-centered fx-end-h">
          {onRemove && (
            <button type="button" className="btn btn-gray" onClick={onRemove}>
              {t("ARv3gLm")}
            </button>
          )}
          {canZap && (
            <button
              type="button"
              className="btn btn-normal"
              onClick={() =>
                userKeys ? setShowCashier(true) : setIsLogin(true)
              }
            >
              {t("A5YZVmm")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const ZapGoalBar = ({ percent, label, isReached }) => {
  const width = `${Math.min(Math.max(percent, 0), 100)}%`;
  return (
    <div className={`zap-goal-bar ${isReached ? "zap-goal-bar-reached" : ""}`}>
      <div className="zap-goal-bar-glow" style={{ width }}></div>
      <div className="zap-goal-bar-track">
        <p className="zap-goal-bar-label">{label}</p>
        {/* Same label in white, cut where the fill ends. */}
        <div className="zap-goal-bar-fill" style={{ width }} aria-hidden="true">
          <p className="zap-goal-bar-label">{label}</p>
        </div>
      </div>
    </div>
  );
};

const Zappers = ({ zappers, onClick }) => {
  const { t } = useTranslation();
  const nostrAuthors = useSelector((state) => state.nostrAuthors);
  const shown = zappers.slice(0, SHOWN_ZAPPERS).map((zapper) => zapper.pubkey);
  const key = shown.join();
  const pictures = useMemo(
    () => shown.map((pubkey) => getUser(pubkey)?.picture || ""),
    [key, nostrAuthors],
  );

  useEffect(() => {
    if (shown.length > 0) saveUsers(shown);
  }, [key]);

  if (shown.length === 0) return null;
  const rest = zappers.length - shown.length;
  return (
    <div
      className="zap-goal-zappers pointer"
      role="button"
      tabIndex={0}
      aria-label={`${t("AVDZ5cJ")} ${zappers.length}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onClick();
      }}
    >
      {shown.map((pubkey, index) => (
        <div className="zap-goal-zapper" key={pubkey}>
          <UserProfilePic
            user_id={pubkey}
            img={pictures[index]}
            size={32}
            allowClick={false}
            allowPropagation={true}
          />
        </div>
      ))}
      {rest > 0 && (
        <div className="zap-goal-zapper zap-goal-zappers-rest">
          <span dir="ltr">+{rest.toLocaleString("en")}</span>
        </div>
      )}
    </div>
  );
};
