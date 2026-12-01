import React, { useEffect, useMemo, useState } from "react";
import UserProfilePic from "@/Components/UserProfilePic";
import NumberShrink from "@/Components/NumberShrink";
import { useSelector } from "react-redux";
import { checkForLUDS, getEmptyuserMetadata } from "@/Helpers/Encryptions";
import { getUser } from "@/Helpers/Controlers";
import { saveUsers } from "@/Helpers/DB";
import OptionsDropdown from "@/Components/OptionsDropdown";
import ZapTip from "@/Components/ZapTip";
import InitiConvo from "@/Components/InitConvo";
import { useTranslation } from "react-i18next";
import { customHistory } from "@/Helpers/History";
import { nip19 } from "nostr-tools";
import Icon from "@/Components/Icon";
import useIsMobile from "@/Hooks/useIsMobile";

const getZaps = (zappers, pubkey) => {
  let sats = zappers.reduce(
    (total, item) =>
      item.pubkey === pubkey ? (total += item.amount) : (total = total),
    0,
  );
  let content = zappers
    .filter((_) => _.pubkey === pubkey)
    .find((_) => _.content);
  return { amount: Math.floor(sats), content: content?.content || "" };
};

const sortZappers = (zappers) => {
  let pubkeys = [...new Set(zappers.map((_) => _.pubkey))];

  let stats = pubkeys.map((_) => {
    let stats = getZaps(zappers, _);
    return { pubkey: _, ...stats };
  });

  return stats.sort((a, b) => b.amount - a.amount);
};

export default function ZapAd({
  zappers = [],
  onClick = () => null,
  margin = true,
}) {
  const sortedZappers = useMemo(() => {
    return sortZappers(zappers);
  }, [zappers]);
  let highest = sortedZappers[0];

  let rankedZappers = useMemo(() => {
    let tempArray = structuredClone(sortedZappers);
    return tempArray.splice(1, 4) || [];
  }, [sortedZappers]);

  useEffect(() => {
    let tempArray = structuredClone(sortedZappers);
    let sorted = tempArray.splice(0, 4) || [];
    if (sorted.length > 0) {
      let pubkeys = [...new Set(sorted.map((_) => _.pubkey))];
      saveUsers(pubkeys);
    }
  }, [sortedZappers]);

  return (
    <div
      className="fit-container fx-scattered"
      style={{
        marginTop: margin ? "1rem" : 0,
        position: "relative",
        zIndex: 1,
      }}
    >
      <HighestZapper data={highest} onClick={onClick} />
      {rankedZappers.length > 0 && (
        <RankedZappers users={rankedZappers} onClick={onClick} />
      )}
    </div>
  );
}

const HighestZapper = ({ data, onClick }) => {
  const userKeys = useSelector((state) => state.userKeys);
  const nostrAuthors = useSelector((state) => state.nostrAuthors);
  const [author, setAuthor] = useState(getEmptyuserMetadata(data.pubkey));
  const [initConv, setInitConv] = useState(false);
  const { t } = useTranslation();
  const isMobile = useIsMobile();

  useEffect(() => {
    let auth = getUser(data.pubkey);
    setAuthor(auth || getEmptyuserMetadata(data.pubkey));
  }, [nostrAuthors, data.pubkey]);

  return (
    <>
      {initConv && (
        <InitiConvo exit={() => setInitConv(false)} receiver={author.pubkey} />
      )}

      <div className="fx-centered pointer">
        <div
          className="fx-centered"
          style={{ position: "relative", zIndex: 1, gap: 0 }}
        >
          <UserProfilePic
            img={author.picture}
            user_id={data.pubkey}
            allowPropagation={true}
            size={30}
            allowClick={true}
          />
          <div className="fx-centered" style={{ width: "8px" }}>
            <hr style={{ borderBottom: " 3px solid var(--pale-gray)" }} />
            <hr />
          </div>
          <div
            style={{
              height: "30px",
              borderRadius: "20px",
              cursor: "inherit",
              border: "none",
              // backgroundColor: "var(--dim-gray)",
              overflow: "visible",
              gap: 0,
            }}
            className="bg-dropdown  box-pad-v-s sc-s fx-centered"
          >
            <div
              className="fx-centered"
              style={{
                position: "relative",
                zIndex: 3,
                minHeight: "30px",
                borderRadius: "32px",
              }}
              onClick={onClick}
            >
              <div className="fx-centered box-pad-h-s">
                <Icon name="bolt-bold" isColored />
                <div style={{ border: "none" }}>
                  <p className="c1-c p-medium" style={{ minWidth: "max-content" }}>
                    <NumberShrink value={data.amount} />
                  </p>
                </div>
              </div>
              {data.content && <p className="p-one-line">{data.content}</p>}
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              <OptionsDropdown
                vertical={false}
                options={
                  isMobile
                    ? [
                      <div
                        key="zap-options-mobile"
                        className="fx-centered fit-container option-no-scale"
                        style={{ gap: 0 }}
                      >
                        <div
                          className="pointer fx-centered fx-col fit-container box-pad-h-s box-pad-v-m"
                          style={{ flex: 1 }}
                          onClick={() =>
                            customHistory(
                              "/profile/" +
                              nip19.nprofileEncode({ pubkey: author.pubkey }),
                            )
                          }
                        >
                          <Icon name="user" size={24} />
                          <p className="p-medium">{t("AyBBPWE")}</p>
                        </div>
                        <div
                          className="pointer fx-centered fx-col fit-container box-pad-h-s box-pad-v-m"
                          style={{ flex: 1 }}
                          onClick={() => setInitConv(true)}
                        >
                          <Icon name="env" size={24} />
                          <p className="p-medium">{t("AN0NVU3")}</p>
                        </div>
                        <div
                          className="fx-centered fx-col fit-container box-pad-h-s box-pad-v-m"
                          style={{ flex: 1 }}
                        >
                          <ZapTip
                            recipientLNURL={checkForLUDS(
                              author.lud16,
                              author.lud06,
                            )}
                            recipientPubkey={author.pubkey}
                            senderPubkey={userKeys.pub}
                            recipientInfo={author}
                            zapLabel={true}
                            stackedLabel={true}
                          />
                        </div>
                      </div>,
                    ]
                    : [
                      <div
                        key="zap-options"
                        style={{ position: "relative" }}
                        className="fx-centered"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div
                          style={{
                            borderRight: "1px solid var(--gray)",
                            paddingRight: ".75rem",
                          }}
                          onClick={() =>
                            customHistory(
                              "/profile/" +
                              nip19.nprofileEncode({ pubkey: author.pubkey }),
                            )
                          }
                        >
                          <Icon name="user" size={24} />
                          <p className="p-medium">{t("AyBBPWE")}</p>
                        </div>
                        <div
                          style={{
                            borderRight: "1px solid var(--gray)",
                            paddingRight: ".75rem",
                          }}
                          onClick={() => setInitConv(true)}
                        >
                          <Icon name="env" size={24} />
                          <p className="p-medium">{t("AN0NVU3")}</p>
                        </div>
                        <div style={{ paddingLeft: ".75rem" }}>
                          <ZapTip
                            recipientLNURL={checkForLUDS(
                              author.lud16,
                              author.lud06,
                            )}
                            recipientPubkey={author.pubkey}
                            senderPubkey={userKeys.pub}
                            recipientInfo={author}
                            zapLabel={true}
                          />
                        </div>
                      </div>,
                    ]
                }
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

const RankedZappers = ({ users, onClick }) => {
  const nostrAuthors = useSelector((state) => state.nostrAuthors);
  const ranked = useMemo(() => {
    return users.map((_) => {
      let metadata = getUser(_.pubkey) || getEmptyuserMetadata(_.pubkey);
      return metadata;
    });
  }, [nostrAuthors, users]);

  return (
    <div className="fx-centered fx-end-h slide-right" onClick={onClick}>
      <div className="fx-centered" style={{ gap: 0 }}>
        {ranked.map((user, index) => {
          return (
            <div
              key={index}
              style={{
                transform: `translateX(${8 * (ranked.length - 1 - index)}px)`,
                outline: "2px solid var(--white)",
                borderRadius: "50%",
                width: "25px",
                height: "25px"
              }}
            >
              <UserProfilePic
                user_id={user?.pubkey}
                size={25}
                mainAccountUser={false}
                allowPropagation={true}
                img={user.picture}
                allowClick={false}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
