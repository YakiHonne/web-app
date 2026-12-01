import React, { useMemo, useState } from "react";
import Link from "next/link";
import UserProfilePic from "@/Components/UserProfilePic";
import { useSelector } from "react-redux";
import DynamicIndicator from "@/Components/DynamicIndicator";
import { customHistory } from "@/Helpers/History";
import { useTranslation } from "react-i18next";
import useRepEventStats from "@/Hooks/useRepEventStats";
import ShowUsersList from "@/Components/ShowUsersList";
import ZapAd from "@/Components/ZapAd";
import RepEventCommentsSection from "@/Components/RepEventCommentsSection";
import EventOptions from "@/Components/ElementOptions/EventOptions";
import useUserProfile from "@/Hooks/useUsersProfile";
import PostReaction from "./PostReaction";
import Icon from "@/Components/Icon";
import Badge from "@/Helpers/Badge";
import Overlay from "@/Components/Overlay";
import EventStats from "./EventStats";

const checkFollowing = (list, toFollowKey) => {
  if (!list) return false;
  return list.find((people) => people[1] === toFollowKey) ? true : false;
};

const getURL = (item, isNip05Verified) => {
  if (!isNip05Verified) {
    if (item.kind === 30023) return `/article/${item.naddr}`;
    if ([30004, 30005].includes(item.kind)) return `/curation/${item.naddr}`;
    if ([34235, 34236].includes(item.kind)) return `/video/${item.naddr}`;
    if ([21, 22].includes(item.kind)) return `/video/${item.nEvent}`;
  }
  if (item.kind === 30023) return `/article/s/${isNip05Verified}/${encodeURIComponent(item.d)}`;
  if (item.kind === 30004) return `/curation/a/${isNip05Verified}/${encodeURIComponent(item.d)}`;
  if (item.kind === 30005) return `/curation/v/${isNip05Verified}/${encodeURIComponent(item.d)}`;
  if ([34235, 34236].includes(item.kind))
    return `/video/s/${isNip05Verified}/${encodeURIComponent(item.d)}`;
  if ([21, 22].includes(item.kind)) return `/video/${item.nEvent}`;
};
export default function RepEventPreviewCard({
  item,
  border = true,
  minimal = false,
}) {
  const userFollowings = useSelector((state) => state.userFollowings);
  const { t } = useTranslation();
  const [showContent, setShowContent] = useState(!item.contentSensitive);
  const { isNip05Verified, userProfile, proUser } = useUserProfile(item.pubkey);
  const isFollowing = useMemo(() => {
    return checkFollowing(userFollowings, item.pubkey);
  }, [userFollowings]);
  const url = useMemo(() => {
    return getURL(item, userProfile.nip05);
  }, [isNip05Verified]);
  if (minimal)
    return (
      <>
        <div
          className={`fit-container fx-scattered  fx-col sc-s-18 bg-img cover-bg pointer${item.isPremium ? " premium-glass" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            customHistory(url);
          }}
          style={{
            position: "relative",
            gap: "0",
            width: "200px",
            aspectRatio: "1/1.2",
          }}
        >
          <div
            className="fx-centered fit-container bg-img cover-bg"
            style={{
              height: "45%",
              backgroundImage: `url(${item.image || item.imagePP})`,
            }}
          >
            {(item.kind === 34235 || item.kind === 21 || item.kind === 22) && (
              <Icon name="play-vid" size={58} />
            )}
          </div>
          <div
            className="fx-scattered fx-start-v fit-container fx-col  box-pad-v-s"
            style={{
              height: "55%",
              backgroundColor: "var(--white)",
            }}
          >
            <div className="fit-container fx-centered fx-col fx-start-h fx-start-v">
              <div className="fx-scattered fit-container">
                <div className="fx-centered box-pad-h-m">
                  <AuthorPreviewMinimal
                    author={userProfile}
                    item={item}
                    isNip05Verified={isNip05Verified}
                    proUser={proUser}
                  />
                </div>
              </div>
              <p className="p-two-lines box-pad-h-m">{item.title}</p>
            </div>
            <div className="box-pad-h-m">
              <DynamicIndicator item={item} />
            </div>
          </div>
        </div>
      </>
    );
  return (
    <>
      <div
        className={`fit-container fx-scattered box-pad-h-m mediacard sc-s box-marg-s${item.isPremium ? " premium-glass" : ""}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          border: item.isPremium ? undefined : "none",
          position: "relative",
          overflow: "visible",
          columnGap: "16px",
          // paddingBottom: "1rem",
          // borderBottom: border ? "1px solid var(--very-dim-gray)" : "",
        }}
      >
        {!showContent && (
          <div className="rvl-btn sc-s-18">
            <p className="box-pad-v-m gray-c">{t("AhqN9mg")}</p>
            <button
              className="btn-small btn-normal"
              onClick={() => setShowContent(true)}
            >
              {t("A9VKdry")}
            </button>
          </div>
        )}
        <div
          className="fx-scattered fit-container fx-col"
          style={{ columnGap: "32px" }}
        >
          <div className="fit-container">
            <div className="fx-scattered box-pad-v-m">
              <div className="fx-centered">
                <AuthorPreview
                  author={userProfile}
                  item={item}
                  isNip05Verified={isNip05Verified}
                  proUser={proUser}
                />
                {isFollowing && (
                  <div
                    className="round-icon-small round-icon-tooltip"
                    data-tooltip={t("A9TqNxQ")}
                  >
                    <Icon name="user-followed" />
                  </div>
                )}
              </div>
            </div>
            <Link
              href={url}
              style={{ columnGap: "16px" }}
              className="fit-container fx-scattered"
            >
              <div style={{ width: "max(70%, 800px)" }} dir={item.dir}>
                <div className="fx-scattered">
                  <h4
                    className="p-three-lines"
                    style={{ fontSize: "24px", lineHeight: "130%" }}
                  >
                    {item.title}
                  </h4>
                </div>
                <div className="box-pad-v-s ">
                  <p className="p-three-lines gray-c fit-container">
                    {item.description || (
                      <span className="p-italic ">{t("AtZrjns")}</span>
                    )}
                  </p>
                </div>
              </div>
              <div
                className="bg-img cover-bg sc-s"
                style={{
                  backgroundColor:
                    "linear-gradient(93deg, #880185 -6.44%, #FA4EFF 138.71%)",
                  backgroundImage: `url(${item.image || userProfile.picture || item.imagePP
                    })`,
                  width: "max(25%,150px)",
                  aspectRatio: "1/1",
                  border: "none",
                  position: "relative",
                }}
              >
                {(item.kind === 34235 ||
                  item.kind === 21 ||
                  item.kind === 22) && (
                    <div
                      className="fx-centered"
                      style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        width: "100%",
                        height: "100%",
                      }}
                    >
                      <Icon name="play-vid" size={58} />
                    </div>
                  )}
              </div>
            </Link>
          </div>
          <Reactions post={item} author={userProfile} />
        </div>
      </div>
    </>
  );
}

const AuthorPreview = ({ author, item, isNip05Verified, proUser }) => {
  const { t } = useTranslation();
  return (
    <div className="fx-centered fx-start-h ">
      <UserProfilePic
        size={40}
        mainAccountUser={false}
        user_id={author.pubkey}
        img={author.picture}
        metadata={author}
      />
      <div>
        <div className="fx-centered fx-start-h" style={{ gap: "3px" }}>
          <p className="p-bold">{author.display_name || author.name}</p>
          {isNip05Verified && <Icon name="checkmark-c1" isColored />}
          {proUser.isProUser && <Badge data={proUser} size={16} />}
          {item?.isPremium && (
            <div className="premium-glass-tag">
              <Icon name="crown" size={12} isColored />
              {t("AW299l2")}
            </div>
          )}
        </div>
        <DynamicIndicator item={item} />
      </div>
    </div>
  );
};
const AuthorPreviewMinimal = ({ author, isNip05Verified, proUser }) => {
  return (
    <div className="fx-centered fx-start-h ">
      <UserProfilePic
        size={16}
        mainAccountUser={false}
        user_id={author.pubkey}
        img={author.picture}
      />

      <div className="fx-centered  fx-start-h" style={{ gap: "3px" }}>
        <p className="p-bold p-medium p-one-line">
          {author.display_name || author.name}
        </p>
        {isNip05Verified && <Icon name="checkmark-c1" isColored />}
        {proUser.isProUser && <Badge data={proUser} size={16} />}
      </div>
    </div>
  );
};

const Reactions = ({ post, author }) => {
  const { t } = useTranslation();
  const { postActions } = useRepEventStats(post.aTag, post.pubkey);
  const [usersList, setUsersList] = useState(false);
  const [showCommentsSection, setShowCommentsSections] = useState(false);

  return (
    <>
      {usersList && (
        <ShowUsersList
          exit={() => setUsersList(false)}
          title={usersList.title}
          list={usersList.list}
          extras={usersList.extras}
          extrasType={usersList.extrasType}
        />
      )}
      {showCommentsSection && (
        <Overlay exit={() => setShowCommentsSections(false)}>
          <RepEventCommentsSection
            id={post.aTag}
            author={author}
            eventPubkey={post.pubkey}
            leaveComment={showCommentsSection.comment}
            exit={() => setShowCommentsSections(false)}
            kind={post.kind}
            event={post}
          />
        </Overlay>
      )}
      <div
        className="fit-container fx-centered fx-col box-pad-v-s"
        style={{ gap: "10px" }}
      >
        {postActions?.zaps?.zaps?.length > 0 && (
          <ZapAd
            zappers={postActions.zaps.zaps}
            onClick={() =>
              setUsersList({
                title: t("AVDZ5cJ"),
                list: postActions.zaps.zaps.map((item) => item.pubkey),
                extras: postActions.zaps.zaps,
              })
            }
            margin={false}
          />
        )}
        <div className="fit-container fx-scattered">
          <PostReaction
            event={post}
            setShowComments={setShowCommentsSections}
            setOpenComment={setShowCommentsSections}
            postActions={postActions}
            userProfile={author}
          />
          <div className="fx-centered">
            <EventStats postActions={postActions} isRepEvent={true} seenOn={post.seenOn} />
            <EventOptions event={post} component="repEventsCard" />
          </div>
        </div>
      </div>
    </>
  );
};
