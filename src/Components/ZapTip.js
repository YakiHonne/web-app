import React, { useMemo, useState } from "react";
import LoginSignup from "@/Components/LoginSignup";
import dynamic from "next/dynamic";
import { nip19 } from "nostr-tools";

const PaymentGateway = dynamic(() => import("@/Components/PaymentGateway"), {
  ssr: false,
});
import Icon from "@/Components/Icon";
import { useTranslation } from "react-i18next";
import useGoalZapProps from "@/Hooks/useGoalZapProps";

const getNostrEventIDEncode = (aTag, eTag) => {
  try {
    if (eTag) return nip19.noteEncode(eTag);
    if (aTag) {
      return nip19.naddrEncode({
        identifier: aTag
          .split(":")
          .splice(2, aTag.split(":").length - 1)
          .join(""),
        kind: aTag.split(":")[0],
        pubkey: aTag.split(":")[1],
      });
    }
    return "";
  } catch (err) {
    return "";
  }
};

export default function ZapTip({
  recipientLNURL,
  recipientPubkey,
  senderPubkey,
  aTag = "",
  eTag = "",
  onlyIcon = false,
  smallIcon = false,
  custom = false,
  zapLabel = false,
  stackedLabel = false,
  setReceivedEvent = () => null,
  isZapped = false,
  goalEvent = null,
}) {
  const { t } = useTranslation();
  const [showCashier, setCashier] = useState(false);
  const [isLogin, setIsLogin] = useState(false);
  const { goalZapProps, prepare } = useGoalZapProps(goalEvent);
  const nostrEventIDEncode = useMemo(
    () => getNostrEventIDEncode(aTag, eTag),
    [aTag, eTag],
  );

  if (custom) {
    if (
      !recipientLNURL ||
      // (!recipientPubkey && !recipientLNURL.startsWith("lnbc")) ||
      senderPubkey === recipientPubkey
    )
      return (
        <button
          className="btn btn-normal btn-full if-disabled"
          style={{
            color: custom.textColor,
            backgroundColor: custom.backgroundColor,
          }}
        >
          {custom.content}
        </button>
      );
    return (
      <>
        {showCashier && (
          <PaymentGateway
            recipientAddr={recipientLNURL}
            recipientPubkey={recipientPubkey}
            paymentAmount={0}
            nostrEventIDEncode={nostrEventIDEncode}
            setReceivedEvent={setReceivedEvent}
            exit={() => setCashier(false)}
          />
        )}
        <button
          className="btn btn-normal btn-full"
          style={{
            color: custom.textColor,
            backgroundColor: custom.backgroundColor,
          }}
          onClick={() => setCashier(true)}
        >
          {custom.content}
        </button>
      </>
    );
  }

  if (
    !recipientLNURL ||
    !recipientPubkey ||
    // !callback ||
    senderPubkey === recipientPubkey
  )
    return (
      <>
        {onlyIcon && !zapLabel && (
          <Icon name="bolt" size={smallIcon ? 18 : 24} opacity={0.4} />
        )}
        {zapLabel && (
          <div>
            <Icon name="bolt" size={smallIcon ? 18 : 24} opacity={0.4} />
            <p className="p-medium">{t("AxTxcFH")}</p>
          </div>
        )}
        {!onlyIcon && !zapLabel && (
          <div
            className={`${
              smallIcon ? "round-icon-small" : "round-icon"
            }  round-icon-tooltip if-disabled`}
            data-tooltip={t("AxTxcFH")}
          >
            <Icon
              name="lightning"
              size={smallIcon ? 18 : 24}
              style={{ cursor: "not-allowed" }}
            />
          </div>
        )}
      </>
    );
  if (!senderPubkey)
    return (
      <>
        {isLogin && <LoginSignup exit={() => setIsLogin(false)} />}
        {onlyIcon && !zapLabel && (
          <Icon
            name="bolt"
            size={smallIcon ? 18 : 24}
            opacity={0.4}
            onClick={() => setIsLogin(true)}
          />
        )}
        {zapLabel && (
          <div onClick={() => setIsLogin(true)}>
            <Icon
              name={
                smallIcon
                  ? isZapped
                    ? "bolt-bold"
                    : "bolt"
                  : isZapped
                    ? "bolt-bold"
                    : "bolt"
              }
              isColored={isZapped}
              isBoldThemeColor={isZapped}
              size={smallIcon ? 18 : 24}
            />
            <p className="p-medium">{t("AxTxcFH")}</p>
          </div>
        )}
        {!onlyIcon && !zapLabel && (
          <div
            className={`${
              smallIcon ? "round-icon-small" : "round-icon"
            }  round-icon-tooltip`}
            onClick={() => setIsLogin(true)}
            data-tooltip={t("AxTxcFH")}
          >
            <Icon name="lightning" size={smallIcon ? 18 : 24} />
          </div>
        )}
      </>
    );

  return (
    <>
      {showCashier && (
        <PaymentGateway
          recipientAddr={recipientLNURL}
          recipientPubkey={recipientPubkey}
          paymentAmount={0}
          nostrEventIDEncode={nostrEventIDEncode}
          {...goalZapProps}
          setReceivedEvent={setReceivedEvent}
          exit={() => setCashier(false)}
        />
      )}
      {onlyIcon && !zapLabel && (
        <Icon
          name={isZapped ? "bolt-bold" : "bolt"}
          isColored={isZapped}
          isBoldThemeColor={isZapped}
          size={smallIcon ? 18 : 24}
          opacity={!isZapped ? 0.4 : "initial"}
          onClick={() => setCashier(true)}
        />
      )}
      {!onlyIcon && !zapLabel && (
        <div
          className={`${
            smallIcon ? "round-icon-small" : "round-icon"
          }  round-icon-tooltip`}
          data-tooltip={t("AxTxcFH")}
          onClick={async (e) => {
            e.stopPropagation();
            e.preventDefault();
            await prepare();
            setCashier(true);
          }}
        >
          <Icon name="lightning" size={smallIcon ? 18 : 24} />
        </div>
      )}
      {zapLabel && (
        <div
          className={stackedLabel ? "fx-centered fx-col" : ""}
          onClick={() => setCashier(true)}
        >
          <Icon
            name={isZapped ? "bolt-bold" : "bolt"}
            size={smallIcon ? 18 : 24}
            isColored={isZapped}
            isBoldThemeColor={isZapped}
          />
          <p className="p-medium">{t("AxTxcFH")}</p>
        </div>
      )}
    </>
  );
}
