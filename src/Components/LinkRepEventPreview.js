import React, { useState } from "react";
import { getLinkFromAddr } from "@/Helpers/Helpers";
import { customHistory } from "@/Helpers/History";
import { useTranslation } from "react-i18next";
import DynamicIndicator from "@/Components/DynamicIndicator";
import UserProfilePic from "@/Components/UserProfilePic";
import MinimalPreviewWidget from "@/Components/SmartWidget/MinimalPreviewWidget";
import useUserProfile from "@/Hooks/useUsersProfile";
import Date_ from "./Date_";
import MediaEventPreview from "./MediaEventPreview";
import Icon from "@/Components/Icon";
import Badge from "@/Helpers/Badge";
import PaidNoteInfoOverlay from "@/Components/PaidNoteInfoOverlay";

const NIP05_PATHS = {
  30023: "article/s",
  30004: "curation/a",
  30005: "curation/v",
  34235: "video/s",
  34236: "video/s",
};

export default function LinkRepEventPreview({ event, allowClick = true }) {
  const { isNip05Verified, userProfile, proUser } = useUserProfile(event.pubkey);
  let url = getLinkFromAddr(event.naddr || event.nEvent, event.kind);
  const { t } = useTranslation();
  const [showPaidNoteInfo, setShowPaidNoteInfo] = useState(false);
  const onClick = (e) => {
    e.stopPropagation();
    if (!allowClick) return;
    let nip05Path = NIP05_PATHS[event.kind];
    if (isNip05Verified && nip05Path && event.d) {
      customHistory(`/${nip05Path}/${userProfile.nip05}/${encodeURIComponent(event.d)}`);
      return;
    }
    if (url) customHistory(url);
  };

  if (event.kind === 1 || event.kind === 1111 || event.kind === 9802)
    return (
      <div
        className="sc-s-18 bg-sp fit-container pointer box-pad-h-m box-pad-v-m"
        style={{
          transition: ".2s ease-in-out",
          overflow: "visible",
          maxHeight: "120px",
        }}
        onClick={onClick}
      >
        <div className="fit-container fx-centered fx-start-h fx-start-v">
          <div>
            <UserProfilePic
              size={40}
              mainAccountUser={false}
              user_id={userProfile.pubkey}
              img={userProfile.picture}
            />
          </div>
          <div
            className={"fit-container fx-centered fx-start-h fx-start-v fx-col"}
            style={{ gap: "6px" }}
            onClick={onClick}
          >
            <div className="fx-scattered fit-container">
              <div className="fx-centered" style={{ gap: "3px" }}>
                <div className="fx-centered" style={{ gap: "3px" }}>
                  <p className="p-bold p-one-line">
                    {userProfile.display_name || userProfile.name}
                  </p>
                  {isNip05Verified && <Icon name="checkmark-c1" isColored />}
                  {proUser.isProUser && <Badge data={proUser} size={16} />}
                </div>
                <p className="gray-c p-medium">&#8226;</p>
                <p className="gray-c p-medium">
                  <Date_
                    toConvert={new Date(event.created_at * 1000)}
                    time={true}
                  />
                </p>
              </div>
              <div className="fx-centered">
                {event.isPaidNote && (
                  <div
                    className="sticker sticker-paid sticker-click pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowPaidNoteInfo(true);
                    }}
                  >
                    {t("AAg9D6c")}
                  </div>
                )}
                {showPaidNoteInfo && (
                  <PaidNoteInfoOverlay onClose={() => setShowPaidNoteInfo(false)} />
                )}
              </div>
            </div>

            <div className="fx-centered fx-col fit-container">
              <div className="fit-container" onClick={onClick} dir="auto">
                <div
                  className="p-two-lines"
                  style={
                    event.kind === 9802
                      ? {
                        wordBreak: "break-word",
                        borderLeft: "3px solid var(--c1)",
                        paddingLeft: "10px",
                      }
                      : { wordBreak: "break-word" }
                  }
                >
                  {event.content}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  if (event.kind === 30031) return <MinimalPreviewWidget widget={event} />;
  if ([20, 21, 22].includes(event.kind)) return <MediaEventPreview event={event} />;

  return (
    <div
      className={`fit-container sc-s-18 bg-sp fx-centered fx-start-h fx-stretch ${
        allowClick ? "pointer" : ""
      }`}
      onClick={onClick}
    >
      <div
        className="bg-img cover-bg fx-centered"
        style={{
          backgroundImage: `url(${
            event.image || userProfile.picture || event.imagePP
          })`,
          minWidth: "150px",
          aspectRatio: "16/9",
        }}
      >
        {(event.kind === 34235 || event.kind === 21 || event.kind === 22) && (
          <Icon name="play-vid" size={58} />
        )}
      </div>
      <div
        className="fx-centered fx-col fx-start-h fx-start-v box-pad-h-m box-pad-v-m"
        style={{ gap: "0" }}
      >
        <DynamicIndicator item={event} />
        <p className="p-two-lines">{event.title || "Untitled"}</p>
        {/* <p className="gray-c p-one-line">
          {event.description || (
            <span className="p-italic">{t("AtZrjns")}</span>
          )}
        </p> */}
        <div className="box-pad-v-s"></div>
        <div className="fx-centered">
          <UserProfilePic
            size={20}
            user_id={event.pubkey}
            img={userProfile.picture}
          />
          <div className="fx-centered" style={{ gap: "3px" }}>
            <p className="p-one-line">
              {userProfile.display_name || userProfile.name}
            </p>
            {isNip05Verified && <Icon name="checkmark-c1" isColored />}
            {proUser.isProUser && <Badge data={proUser} size={16} />}
          </div>
        </div>
      </div>
    </div>
  );
}
