import React, { useMemo, useRef, useState, useEffect } from "react";
import HighlightSelectionPopup from "@/Components/HighlightSelectionPopup";
import ArticlePreview from "@/Components/ArticlePreview";
import {
  checkForLUDS,
  convertDate,
  getParsedRepEvent,
  minimizeKey,
  detectDirection,
} from "@/Helpers/Encryptions";
import { getContentTranslationConfig, shuffleArray } from "@/Helpers/Helpers";
import UserProfilePic from "@/Components/UserProfilePic";
import Date_ from "@/Components/Date_";
import Follow from "@/Components/Follow";
import ZapTip from "@/Components/ZapTip";
import ShowUsersList from "@/Components/ShowUsersList";
import ArrowUp from "@/Components/ArrowUp";
import CheckNOSTRClient from "@/Components/CheckNOSTRClient";
import { useDispatch, useSelector } from "react-redux";
import TopicsTags from "@/Content/TopicsTags";
import DynamicIndicator from "@/Components/DynamicIndicator";
import useRepEventStats from "@/Hooks/useRepEventStats";
import RepEventCommentsSection from "@/Components/RepEventCommentsSection";
import Backbar from "@/Components/Backbar";
import { useTranslation } from "react-i18next";
import { translate } from "@/Helpers/Controlers";
import { setToast } from "@/Store/Slides/Publishers";
import PagePlaceholder from "@/Components/PagePlaceholder";
import PremiumContentGate from "@/Components/PremiumContentGate";
import { useIsSubscribedToCreator } from "@/Hooks/useSubscriberSubscriptions";
import bannedList from "@/Content/BannedList";
import ZapAd from "@/Components/ZapAd";
import useUserProfile from "@/Hooks/useUsersProfile";
import { saveUsers } from "@/Helpers/DB";
import useIsMute from "@/Hooks/useIsMute";
import EventOptions from "@/Components/ElementOptions/EventOptions";
import { getSubData, getUserRelaysFromNOSTR } from "@/Helpers/Controlers";
import {
  getTemporaryNDKInstance,
  releaseTemporaryNDKInstance,
} from "@/Helpers/utils/ndkInstancesCache";
import Link from "next/link";
import { customHistory } from "@/Helpers/History";
import PostReaction from "@/Components/PostReaction";
import Spinner from "@/Components/Spinner";
import Icon from "@/Components/Icon";
import Badge from "@/Helpers/Badge";
import EventStats from "@/Components/EventStats";
import ArticleZapGoal from "@/Components/ZapGoal/ArticleZapGoal";
import { usePostWithLatestGoal } from "@/Hooks/useZapGoal";
import useArchivedZaps from "@/Hooks/useArchivedZaps";
import useQuotaGuard from "@/Hooks/useQuotaGuard";

export default function Article({ event, userProfile, naddrData }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { handleTranslateError } = useQuotaGuard();
  const userKeys = useSelector((state) => state.userKeys);
  const [isLoading, setIsLoading] = useState(event ? false : true);
  const [post, setPost] = useState(event);
  const goalPost = usePostWithLatestGoal(post);
  const [usersList, setUsersList] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showCommentsSection, setShowCommentsSections] = useState(false);
  const [translatedTitle, setTranslatedTitle] = useState("");
  const [translatedDescription, setTranslatedDescription] = useState("");
  const [translatedDir, setTranslatedDir] = useState(false);
  const [translatedContent, setTranslatedContent] = useState("");
  const [showTranslation, setShowTranslation] = useState(false);
  const [isContentTranslating, setIsContentTranslating] = useState(false);
  const containerRef = useRef(null);
  const articleBodyRef = useRef(null);
  const { muteUnmute, isMuted } = useIsMute(
    naddrData ? naddrData.pubkey : null,
  );
  const customService = getContentTranslationConfig();
  const isSubscribedToAuthor = useIsSubscribedToCreator(post?.pubkey);
  const isPremiumUnlocked =
    userKeys?.pub === post?.pubkey || isSubscribedToAuthor;
  useEffect(() => {
    const handleScroll = () => {
      if (containerRef.current) {
        setShowPreview(containerRef.current.scrollTop >= 200);
      }
    };

    const observer = new MutationObserver((mutations) => {
      for (let mutation of mutations) {
        if (mutation.type === "childList") {
          const container = document.querySelector(".page-container");
          if (container) {
            containerRef.current = container;
            container.addEventListener("scroll", handleScroll);
            observer.disconnect();
          }
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (containerRef.current) {
        containerRef.current.removeEventListener("scroll", handleScroll);
      }
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const articleFilter = [
      {
        authors: naddrData?.pubkey ? [naddrData.pubkey] : undefined,
        kinds: [naddrData?.kind],
        "#d": [naddrData?.identifier],
      },
    ];

    const fetchFromRelays = async (relays) => {
      if (!relays || relays.length === 0) return [];
      const tempNDK = await getTemporaryNDKInstance(relays);
      if (!tempNDK) return [];
      const res = await getSubData(
        articleFilter,
        5000,
        relays,
        tempNDK,
        1,
        false,
        "ONLY_RELAY",
      );
      return res.data;
    };

    const getAuthorRelays = async () => {
      if (!naddrData?.pubkey) return [];
      const relayListEvent = await getUserRelaysFromNOSTR(naddrData.pubkey);
      if (!relayListEvent?.tags) return [];
      return [
        ...new Set(
          relayListEvent.tags
            .filter((tag) => tag[0] === "r" && tag[1])
            .filter(
              (tag) => !tag[2] || tag[2] === "read" || tag[2] === "write",
            )
            .map((tag) => tag[1]),
        ),
      ];
    };

    const fetchPost = async () => {
      setIsLoading(true);
      try {
        let data = [];
        const hintRelays = naddrData.relays || [];
        if (hintRelays.length > 0) data = await fetchFromRelays(hintRelays);
        if (data.length === 0 && !cancelled) {
          const res = await getSubData(articleFilter, 5000, undefined, undefined, 1);
          data = res.data;
        }
        if (data.length === 0 && !cancelled) {
          const authorRelays = await getAuthorRelays();
          const remaining = authorRelays.filter(
            (relay) => !hintRelays.includes(relay),
          );
          data = await fetchFromRelays(remaining);
        }
        if (cancelled) return;
        if (data.length === 0) {
          setIsLoading(false);
          return;
        }
        let post_ = {
          ...data[0],
        };
        let parsedPost = getParsedRepEvent(post_);
        saveUsers([post_.pubkey]);
        setPost(parsedPost);
      } catch (err) {
        console.log(err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    if (!event && naddrData) fetchPost();
    if (!event && !naddrData) setIsLoading(false);
    return () => {
      cancelled = true;
      releaseTemporaryNDKInstance();
    };
  }, []);

  useEffect(() => {
    if (post && customService?.autoTranslate) translateArticle();
  }, [post]);

  const translateArticle = async () => {
    if (!userKeys) {
      dispatch(
        setToast({
          type: 3,
          desc: t("ALtr4nL"),
        }),
      );
      return;
    }
    setIsContentTranslating(true);
    if (translatedContent) {
      setShowTranslation(true);
      setIsContentTranslating(false);
      return;
    }
    try {
      let res = await translate(
        [post.title, post.description || " ", post.content].join(" ABCAF "),
      );
      if (res.status !== 200) {
        handleTranslateError(res);
      }
      if (res.status === 200) {
        setTranslatedTitle(res.res.split("ABCAF")[0]);
        setTranslatedDescription(res.res.split("ABCAF")[1]);
        setTranslatedContent(res.res.split("ABCAF")[2]);
        setTranslatedDir(detectDirection(res.res.split("ABCAF")[2]));
        setShowTranslation(true);
      }
      setIsContentTranslating(false);
    } catch (err) {
      setShowTranslation(false);
      setIsContentTranslating(false);
      dispatch(
        setToast({
          type: 2,
          desc: t("AZ5VQXL"),
        }),
      );
    }
  };

  if (bannedList.includes(post?.pubkey)) {
    customHistory("/");
    return;
  }
  if (isLoading)
    return (
      <div
        className="fit-container fx-centered fx-col"
        style={{ height: "100vh" }}
      >
        <Spinner size={32} />
      </div>
    );

  if (post?.isPremium && !isPremiumUnlocked)
    return <PremiumContentGate pubkey={post.pubkey} />;

  if (!post && !isLoading)
    return (
      <div
        className="fit-container fx-centered fx-col"
        style={{ height: "100vh" }}
      >
        <h4>{t("AH90wGL")}</h4>
        <p className="gray-c p-centered">{t("Agge1Vg")}</p>
        <Link href="/">
          <button className="btn btn-normal btn-small">{t("AWroZQj")}</button>
        </Link>
      </div>
    );
  return (
    <div>
      {usersList && (
        <ShowUsersList
          exit={() => setUsersList(false)}
          title={usersList.title}
          list={usersList.list}
          extras={usersList.extras}
          extrasType={usersList.extrasType}
        />
      )}

      <ArrowUp />
      {post.title && (
        <>
          <div
            className="fit-container fx-centered fx-start-v box-pad-h-m"
            style={{ minHeight: "100vh" }}
          >
            {isMuted && (
              <PagePlaceholder page={"muted-user"} onClick={muteUnmute} />
            )}
            {!isMuted && (
              <div className={`fit-container fx-centered fx-wrap  main-middle`}>
                {showCommentsSection && (
                  <RepEventCommentsSection
                    id={post.aTag}
                    author={userProfile}
                    eventPubkey={post.pubkey}
                    leaveComment={showCommentsSection.comment}
                    exit={() => setShowCommentsSections(false)}
                    kind={post.kind}
                    event={post}
                  />
                )}
                {!showCommentsSection && (
                  <div
                    className="fit-container fx-centered fx-start-h fx-start-v fx-col nostr-article"
                    style={{ gap: 0 }}
                  >
                    <Backbar />
                    {showPreview && (
                      <>
                        <div
                          className="fx-centered fx-col fx-start-h fx-start-v fit-container box-pad-v sticky slide-down"
                          style={{
                            paddingBottom: 0,
                          }}
                        >
                          <div className="fx-centered">
                            <UserProfilePic
                              size={20}
                              img={userProfile.picture}
                              mainAccountUser={false}
                              user_id={userProfile.pubkey}
                              allowClick={true}
                            />
                            <div className="fx-centered fx-start-h">
                              <div>
                                <p>
                                  {t("AsXpL4b", {
                                    name:
                                      userProfile.display_name ||
                                      userProfile.name ||
                                      minimizeKey(post.pubkey),
                                  })}
                                </p>
                              </div>
                              <p className="gray-c p-medium">&#8226;</p>
                              <p className="gray-c">
                                <Date_
                                  toConvert={new Date(post.created_at * 1000)}
                                />
                              </p>
                            </div>
                          </div>
                          <h4>
                            {showTranslation ? translatedTitle : post.title}
                          </h4>
                          <div style={{ height: ".125rem" }}></div>
                          <ReaderIndicator />
                        </div>
                      </>
                    )}
                    {/* {!showPreview && (
                      <div
                        className="fx-scattered fit-container box-pad-v"
                        style={{
                          paddingTop: 0,
                          borderBottom: "1px solid var(--very-dim-gray)",
                        }}
                      >
                        <AuthPreview pubkey={post.pubkey} />
                        {userKeys.pub !== post.pubkey && (
                          <div className="fx-centered">
                            <Follow
                              toFollowKey={userProfile.pubkey}
                              toFollowName={userProfile.name}
                              bulk={false}
                              bulkList={[]}
                            />
                            <ZapTip
                              recipientLNURL={checkForLUDS(
                                userProfile.lud06,
                                userProfile.lud16,
                              )}
                              recipientPubkey={userProfile.pubkey}
                              senderPubkey={userKeys.pub}
                              recipientInfo={{
                                name: userProfile.name,
                                img: userProfile.picture,
                              }}
                              aTag={post.aTag}
                              goalEvent={goalPost}
                              forContent={post.title}
                            />
                          </div>
                        )}
                        {userKeys.pub === post.pubkey && (
                          <Link
                            href={"/write-article?edit=" + post.naddr}
                            onClick={() => {
                              localStorage.setItem(
                                "ArticleToEdit",
                                JSON.stringify({
                                  post_pubkey: post.pubkey,
                                  post_id: post.id,
                                  post_kind: post.kind,
                                  post_title: post.title,
                                  post_desc: post.description,
                                  post_thumbnail: post.image,
                                  post_tags: post.items,
                                  post_d: post.d,
                                  post_content: post.content,
                                  post_published_at: post.published_at,
                                }),
                              );
                            }}
                          >
                            <button className="btn btn-gray">
                              {t("Aig65l1")}
                            </button>
                          </Link>
                        )}
                      </div>
                    )} */}
                    <div
                      className="fit-container fx-centered fx-col box-pad-v-m"
                      style={{ columnGap: "16px" }}
                    >
                      <div
                        className="fx-centered fit-container "
                        style={{ minWidth: "max-content" }}
                      >
                        <p className="gray-c">{t("AHhPGax", { date: "" })}</p>
                        <span
                          className="orange-c p-one-line"
                          style={{ maxWidth: "200px" }}
                        >
                          <CheckNOSTRClient client={post.client} clientName={post.clientName} />
                        </span>
                        <p className="gray-c p-medium">&#8226;</p>
                        <div className="fx-start-h fx-centered">
                          <p
                            className="gray-c pointer round-icon-tooltip"
                            data-tooltip={t("AOsxQxu", {
                              cdate: convertDate(post.published_at * 1000),
                              edate: convertDate(post.created_at * 1000),
                            })}
                          >
                            <Date_
                              toConvert={new Date(post.created_at * 1000)}
                            />
                          </p>
                        </div>
                      </div>
                      {post.isPremium && (
                        <div className="fit-container fx-centered box-pad-v-s">
                          <div className="premium-glass-tag premium-glass-tag-lg">
                            <Icon name="crown" size={16} isColored />
                            {t("AW299l2")}
                          </div>
                        </div>
                      )}
                      <h1 className="p-centered" dir={showTranslation ? translatedDir : post.dir}>
                        {showTranslation ? translatedTitle : post.title}
                      </h1>
                      <div
                        className="fx-scattered  box-pad-v-s"
                        style={{
                          gap: "24px"
                        }}
                      >
                        <AuthPreview pubkey={post.pubkey} />
                        <p className="gray-c">|</p>
                        {userKeys.pub !== post.pubkey && (
                          <div className="fx-centered">
                            <Follow
                              toFollowKey={userProfile.pubkey}
                              toFollowName={userProfile.name}
                              bulk={false}
                              bulkList={[]}
                            />
                            <ZapTip
                              recipientLNURL={checkForLUDS(
                                userProfile.lud06,
                                userProfile.lud16,
                              )}
                              recipientPubkey={userProfile.pubkey}
                              senderPubkey={userKeys.pub}
                              recipientInfo={{
                                name: userProfile.name,
                                img: userProfile.picture,
                              }}
                              aTag={post.aTag}
                              goalEvent={goalPost}
                              forContent={post.title}
                            />
                          </div>
                        )}
                        {userKeys.pub === post.pubkey && (
                          <Link
                            href={"/write-article?edit=" + post.naddr}
                            onClick={() => {
                              localStorage.setItem(
                                "ArticleToEdit",
                                JSON.stringify({
                                  post_pubkey: post.pubkey,
                                  post_id: post.id,
                                  post_kind: post.kind,
                                  post_title: post.title,
                                  post_desc: post.description,
                                  post_thumbnail: post.image,
                                  post_tags: post.items,
                                  post_d: post.d,
                                  post_content: post.content,
                                  post_published_at: post.published_at,
                                }),
                              );
                            }}
                          >
                            <button className="btn btn-gray">
                              {t("Aig65l1")}
                            </button>
                          </Link>
                        )}
                      </div>
                      <ArticleZapGoal post={goalPost} />
                      {post.description && (
                        <div
                          className="fit-container p-centered p-big"
                          style={{ whiteSpace: "pre-line" }}
                          dir={showTranslation ? translatedDir : post.dir}
                        >
                          {showTranslation
                            ? translatedDescription
                            : post.description}
                        </div>
                      )}

                    </div>
                    {post.image && (
                      <div className="box-marg-s fit-container">
                        <img
                          className="sc-s bg-img cover-bg fit-container"
                          style={{
                            backgroundColor: "var(--very-dim-gray)",
                            height: "auto",
                          }}
                          src={post.image}
                          alt={post.title}
                        />
                      </div>
                    )}
                    <div
                      className="article fit-container"
                      dir={showTranslation ? translatedDir : post.dir}
                      ref={articleBodyRef}
                    >
                      <ArticlePreview
                        content={
                          showTranslation ? translatedContent : post.content
                        }
                      />
                    </div>
                    <HighlightSelectionPopup
                      containerRef={articleBodyRef}
                      sourceEvent={post}
                    />
                    {post.tTags?.length > 0 && (
                      <div
                        className="fx-centered fx-start-h fx-wrap box-pad-v-m"
                        style={{ marginLeft: 0 }}
                      >
                        {post.tTags?.map((tag, index) => {
                          return (
                            <Link
                              key={`${tag}-${index}`}
                              style={{
                                textDecoration: "none",

                              }}
                              className="box-pad-h-s bg-dropdown"
                              href={`/search?keyword=${tag.replace(
                                "#",
                                "%23",
                              )}`}
                              state={{ tab: "articles" }}
                            // target={"_blank"}
                            >
                              {tag}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                    <ReadMore />
                  </div>
                )}
              </div>
            )}
          </div>
          {!showCommentsSection && !isMuted && (
            <div
              className="fit-container fx-centered fx-col box-marg-s sticky-to-fixed bg-dropdown"
              style={{
                bottom: "10px",
                // borderTop: "1px solid var(--very-dim-gray)",
              }}
            >
              <div
                style={{ position: "relative" }}
                className="slide-up fx-centered fit-container"
              >
                {!isContentTranslating && !showTranslation && (
                  <button
                    className="btn btn-normal slide-up"
                    style={{
                      position: "absolute",
                      top: "-50px",
                      borderRadius: "45px",
                      minWidth: "max-content",
                    }}
                    onClick={translateArticle}
                  >
                    {t("AdHV2qJ")}
                  </button>
                )}
                {!isContentTranslating && showTranslation && (
                  <button
                    className="btn btn-red slide-up"
                    style={{
                      position: "absolute",
                      top: "-50px",
                      borderRadius: "45px",
                      minWidth: "max-content",
                    }}
                    onClick={() => setShowTranslation(false)}
                  >
                    {t("AE08Wte")}
                  </button>
                )}
                {isContentTranslating && (
                  <button
                    className="btn btn-normal slide-up"
                    style={{
                      position: "absolute",
                      top: "-50px",
                      borderRadius: "45px",
                      minWidth: "max-content",
                    }}
                  >
                    <Spinner />
                  </button>
                )}
              </div>
              <PostStats
                post={goalPost}
                userProfile={userProfile}
                showCommentsSection={showCommentsSection}
                setShowCommentsSections={setShowCommentsSections}
                setUsersList={setUsersList}
              />
            </div>
          )}
        </>
      )}
      {!post.title && (
        <div
          className="fit-container fx-centered fx-col"
          style={{ height: "100vh" }}
        >
          <h4>{t("AawvPaR")}</h4>
          <p className="gray-c p-centered">{t("AwARx3K")}</p>
          <Link href="/discover">
            <button className="btn btn-normal btn-small">{t("AJGu0M0")}</button>
          </Link>
        </div>
      )}
    </div>
  );
}

const ReaderIndicator = () => {
  const [scrollPercent, setScrollPercent] = useState(0);
  useEffect(() => {
    const handleScroll = (container) => {
      if (container) {
        const scrollHeight = container.scrollHeight;
        const clientHeight = window.innerHeight;
        const scrollTop = container.scrollTop;

        const remaining =
          100 - (1 - scrollTop / (scrollHeight - clientHeight)) * 100;

        setScrollPercent(remaining);
      }
    };

    const container = document.querySelector(".page-container");

    if (container) {
      container.addEventListener("scroll", () => handleScroll(container));
    }

    return () => {
      if (container) {
        container.removeEventListener("scroll", () => handleScroll(container));
      }
    };
  }, []);

  return (
    <div className="fit-container">
      <div
        style={{
          width: `${scrollPercent}%`,
          height: "4px",
          backgroundColor: "var(--c1)",
          transition: ".05s linear",
        }}
      ></div>
    </div>
  );
};

const AuthPreview = ({ pubkey }) => {
  const { t } = useTranslation();
  const { userProfile, isNip05Verified, proUser } = useUserProfile(pubkey);

  return (
    <div className="fx-centered">
      <UserProfilePic
        size={38}
        img={userProfile.picture}
        mainAccountUser={false}
        user_id={userProfile.pubkey}
        allowClick={true}
      />
      <div className="fx-centered fx-col fx-start-v">
        <div>
          {/* <p className="p-medium gray-c">{t("AVG3Uga")}</p> */}
          <div className="fx-centered" style={{ gap: "3px" }}>
            <p>
              {userProfile.display_name || userProfile.name}
            </p>
            {isNip05Verified && <Icon name="checkmark-c1" size={20} isColored />}
            {proUser.isProUser && <Badge data={proUser} size={20} />}
          </div>
        </div>
      </div>
    </div>
  );
};

const ReadMore = () => {
  const { t } = useTranslation();
  const [readMore, setReadMore] = useState([]);
  useEffect(() => {
    const fetchData = async () => {
      try {
        let tempArray = shuffleArray(TopicsTags);
        let tempArray_2 = tempArray.splice(0, 5);
        let tags = shuffleArray(
          tempArray_2.map((item) => [item.main_tag, ...item.sub_tags]).flat(),
        );
        let recommendedPosts = await getSubData(
          [
            {
              kinds: [30023],
              "#t": tags,
              limit: 5,
            },
          ],
          50,
          undefined,
          undefined,
          5,
        );
        if (recommendedPosts.data.length > 0) {
          setReadMore(recommendedPosts.data.map((_) => getParsedRepEvent(_)));
          saveUsers(recommendedPosts.pubkeys);
        }
      } catch (err) {
        console.log(err);
      }
    };
    fetchData();
  }, []);

  return (
    <>
      {readMore.length > 0 && (
        <div className="fx-centered fx-start-h fx-wrap fit-container box-marg-s box-pad-v">
          <p className="gray-c">{t("AArGqN7")}</p>
          {readMore.map((post) => {
            if (post.image)
              return (
                <Link
                  className="fit-container fx-scattered box-pad-h-s box-pad-v-s bg-dropdown"
                  key={post.id}
                  style={{
                    textDecoration: "none",
                    color: "var(--black)",
                  }}
                  href={`/article/${post.naddr}`}
                  target="_blank"
                >
                  <div className="fx-centered">
                    {post.image && (
                      <div
                        className=" bg-img cover-bg sc-s-18 "
                        style={{
                          backgroundImage: `url(${post.image})`,
                          minWidth: "68px",
                          aspectRatio: "1/1",
                          borderRadius: "var(--border-r-18)",
                          border: "none",
                        }}
                      ></div>
                    )}
                    <div>
                      <p className="p-one-line">{post.title}</p>
                      <DynamicIndicator item={post} />
                    </div>
                  </div>
                </Link>
              );
          })}
        </div>
      )}
    </>
  );
};

const PostStats = ({
  post,
  userProfile,
  showCommentsSection,
  setShowCommentsSections,
  setUsersList,
}) => {
  const { t } = useTranslation();
  const { postActions: stats } = useRepEventStats(post.aTag, post.pubkey);
  const postActions = useArchivedZaps(post.aTag, post.pubkey, stats);

  return (
    <>
      {postActions?.zaps?.zaps?.length > 0 && (
        <div className="main-middle box-pad-h-m">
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
        </div>
      )}
      <div className="main-middle fx-scattered box-pad-h-m ">
        <PostReaction
          event={post}
          userProfile={userProfile}
          postActions={postActions}
          openComment={showCommentsSection.comment}
          setShowComments={() => setShowCommentsSections({ comment: false })}
          setOpenComment={() => setShowCommentsSections({ comment: true })}
        />
        <div className="fx-centered">

          <EventStats postActions={postActions} isRepEvent={true} seenOn={post.seenOn} />
          <EventOptions event={post} component="repEvents" />
        </div>
      </div>
    </>
  );
};
// import React, { useMemo, useRef, useState, useEffect } from "react";
// import MarkdownPreview from "@uiw/react-markdown-preview";
// import katex from "katex";
// import {
//   checkForLUDS,
//   convertDate,
//   getParsedRepEvent,
//   minimizeKey,
//   detectDirection,
// } from "@/Helpers/Encryptions";
// import { getComponent } from "@/Helpers/ClientHelpers";
// import { getContentTranslationConfig, shuffleArray } from "@/Helpers/Helpers";
// import UserProfilePic from "@/Components/UserProfilePic";
// import Date_ from "@/Components/Date_";
// import Follow from "@/Components/Follow";
// import ZapTip from "@/Components/ZapTip";
// import ShowUsersList from "@/Components/ShowUsersList";
// import ArrowUp from "@/Components/ArrowUp";
// import CheckNOSTRClient from "@/Components/CheckNOSTRClient";
// import { useDispatch, useSelector } from "react-redux";
// import TopicsTags from "@/Content/TopicsTags";
// import DynamicIndicator from "@/Components/DynamicIndicator";
// import useRepEventStats from "@/Hooks/useRepEventStats";
// import RepEventCommentsSection from "@/Components/RepEventCommentsSection";
// import Backbar from "@/Components/Backbar";
// import { useTranslation } from "react-i18next";
// import { translate } from "@/Helpers/Controlers";
// import Spinner from "@/Components/Spinner";
// import { setToast } from "@/Store/Slides/Publishers";
// import PagePlaceholder from "@/Components/PagePlaceholder";
// import bannedList from "@/Content/BannedList";
// import ZapAd from "@/Components/ZapAd";
// import useUserProfile from "@/Hooks/useUsersProfile";
// import { saveUsers } from "@/Helpers/DB";
// import useIsMute from "@/Hooks/useIsMute";
// import EventOptions from "@/Components/ElementOptions/EventOptions";
// import { getSubData } from "@/Helpers/Controlers";
// import Link from "next/link";
// import { customHistory } from "@/Helpers/History";
// import PostReaction from "@/Components/PostReaction";
// import { useTheme } from "next-themes";
// import Spinner from "@/Components/Spinner";
// import Icon from "@/Components/Icon";

// export default function Article({ event, userProfile, naddrData }) {
//   const { t } = useTranslation();
//   const dispatch = useDispatch();
//   const userKeys = useSelector((state) => state.userKeys);
//   const { resolvedTheme } = useTheme();
//   const isDarkMode = ["dark", "gray", "system"].includes(resolvedTheme);
//   const [isLoading, setIsLoading] = useState(event ? false : true);
//   const [post, setPost] = useState(event);
//   const [usersList, setUsersList] = useState(false);
//   const [showPreview, setShowPreview] = useState(false);
//   const [showCommentsSection, setShowCommentsSections] = useState(false);
//   const [translatedTitle, setTranslatedTitle] = useState("");
//   const [translatedDescription, setTranslatedDescription] = useState("");
//   const [translatedDir, setTranslatedDir] = useState(false);
//   const [translatedContent, setTranslatedContent] = useState("");
//   const [showTranslation, setShowTranslation] = useState(false);
//   const [isContentTranslating, setIsContentTranslating] = useState(false);
//   const containerRef = useRef(null);
//   const { muteUnmute, isMuted } = useIsMute(
//     naddrData ? naddrData.pubkey : null,
//   );
//   const customService = getContentTranslationConfig();
//   useEffect(() => {
//     const handleScroll = () => {
//       if (containerRef.current) {
//         setShowPreview(containerRef.current.scrollTop >= 200);
//       }
//     };

//     const observer = new MutationObserver((mutations) => {
//       for (let mutation of mutations) {
//         if (mutation.type === "childList") {
//           const container = document.querySelector(".page-container");
//           if (container) {
//             containerRef.current = container;
//             container.addEventListener("scroll", handleScroll);
//             observer.disconnect();
//           }
//         }
//       }
//     });

//     observer.observe(document.body, { childList: true, subtree: true });

//     return () => {
//       if (containerRef.current) {
//         containerRef.current.removeEventListener("scroll", handleScroll);
//       }
//       observer.disconnect();
//     };
//   }, []);

//   useEffect(() => {
//     const fetchPost = async () => {
//       setIsLoading(true);
//       const res = await getSubData(
//         [
//           {
//             authors: naddrData.pubkey ? [naddrData.pubkey] : undefined,
//             kinds: [naddrData.kind],
//             "#d": [naddrData.identifier],
//           },
//         ],
//         5000,
//         naddrData.relays || undefined,
//         undefined,
//         1,
//       );
//       if (res.data.length === 0) {
//         setIsLoading(false);
//         return;
//       }
//       let post_ = {
//         ...res.data[0],
//       };
//       let parsedPost = getParsedRepEvent(post_);
//       saveUsers([post_.pubkey]);
//       setPost(parsedPost);
//       setIsLoading(false);
//     };
//     if (!event && naddrData) fetchPost();
//     if (!event && !naddrData) setIsLoading(false);
//   }, []);

//   useEffect(() => {
//     if (post && customService?.autoTranslate) translateArticle();
//   }, [post]);

//   const translateArticle = async () => {
//     setIsContentTranslating(true);
//     if (translatedContent) {
//       setShowTranslation(true);
//       setIsContentTranslating(false);
//       return;
//     }
//     try {
//       let res = await translate(
//         [post.title, post.description || " ", post.content].join(" ABCAF "),
//       );
//       if (res.status === 500) {
//         dispatch(
//           setToast({
//             type: 2,
//             desc: t("AZ5VQXL"),
//           }),
//         );
//       }
//       if (res.status === 400) {
//         dispatch(
//           setToast({
//             type: 2,
//             desc: t("AJeHuH1"),
//           }),
//         );
//       }
//       if (res.status === 200) {
//         setTranslatedTitle(res.res.split("ABCAF")[0]);
//         setTranslatedDescription(res.res.split("ABCAF")[1]);
//         setTranslatedContent(res.res.split("ABCAF")[2]);
//         setTranslatedDir(detectDirection(res.res.split("ABCAF")[2]));
//         setShowTranslation(true);
//       }
//       setIsContentTranslating(false);
//     } catch (err) {
//       setShowTranslation(false);
//       setIsContentTranslating(false);
//       dispatch(
//         setToast({
//           type: 2,
//           desc: t("AZ5VQXL"),
//         }),
//       );
//     }
//   };

//   if (bannedList.includes(post?.pubkey)) {
//     customHistory("/");
//     return;
//   }
//   if (isLoading)
//     return (
//       <div
//         className="fit-container fx-centered fx-col"
//         style={{ height: "100vh" }}
//       >
//         <Spinner size={32} />
//       </div>
//     );

//   if (!post && !isLoading)
//     return (
//       <div
//         className="fit-container fx-centered fx-col"
//         style={{ height: "100vh" }}
//       >
//         <h4>{t("AH90wGL")}</h4>
//         <p className="gray-c p-centered">{t("Agge1Vg")}</p>
//         <Link href="/">
//           <button className="btn btn-normal btn-small">{t("AWroZQj")}</button>
//         </Link>
//       </div>
//     );
//   return (
//     <div>
//       {usersList && (
//         <ShowUsersList
//           exit={() => setUsersList(false)}
//           title={usersList.title}
//           list={usersList.list}
//           extras={usersList.extras}
//           extrasType={usersList.extrasType}
//         />
//       )}

//       <ArrowUp />
//       {post.title && (
//         <>
//           <div
//             className="fit-container fx-centered fx-start-v box-pad-h-m"
//             style={{ minHeight: "100vh" }}
//           >
//             {isMuted && (
//               <PagePlaceholder page={"muted-user"} onClick={muteUnmute} />
//             )}
//             {!isMuted && (
//               <div className={`fit-container fx-centered fx-wrap  main-middle`}>
//                 {showCommentsSection && (
//                   <RepEventCommentsSection
//                     id={post.aTag}
//                     author={userProfile}
//                     eventPubkey={post.pubkey}
//                     leaveComment={showCommentsSection.comment}
//                     exit={() => setShowCommentsSections(false)}
//                     kind={post.kind}
//                     event={post}
//                   />
//                 )}
//                 {!showCommentsSection && (
//                   <div
//                     className="fit-container fx-centered fx-start-h fx-start-v fx-col nostr-article"
//                     style={{ gap: 0 }}
//                   >
//                     <Backbar />
//                     {showPreview && (
//                       <>
//                         <div
//                           className="fx-centered fx-col fx-start-h fx-start-v fit-container box-pad-v sticky slide-down"
//                           style={{
//                             paddingBottom: 0,
//                           }}
//                         >
//                           <div className="fx-centered">
//                             <UserProfilePic
//                               size={20}
//                               img={userProfile.picture}
//                               mainAccountUser={false}
//                               user_id={userProfile.pubkey}
//                               allowClick={true}
//                             />
//                             <div className="fx-centered fx-start-h">
//                               <div>
//                                 <p className="p-caps">
//                                   {t("AsXpL4b", {
//                                     name:
//                                       userProfile.display_name ||
//                                       userProfile.name ||
//                                       minimizeKey(post.pubkey),
//                                   })}
//                                 </p>
//                               </div>
//                               <p className="gray-c p-medium">&#8226;</p>
//                               <p className="gray-c">
//                                 <Date_
//                                   toConvert={new Date(post.created_at * 1000)}
//                                 />
//                               </p>
//                             </div>
//                           </div>
//                           <h4>
//                             {showTranslation ? translatedTitle : post.title}
//                           </h4>
//                           <div style={{ height: ".125rem" }}></div>
//                           <ReaderIndicator />
//                         </div>
//                       </>
//                     )}
//                     {!showPreview && (
//                       <div
//                         className="fx-scattered fit-container box-pad-v"
//                         style={{
//                           paddingTop: 0,
//                           borderBottom: "1px solid var(--very-dim-gray)",
//                         }}
//                       >
//                         <AuthPreview pubkey={post.pubkey} />
//                         {userKeys.pub !== post.pubkey && (
//                           <div className="fx-centered">
//                             <Follow
//                               toFollowKey={userProfile.pubkey}
//                               toFollowName={userProfile.name}
//                               bulk={false}
//                               bulkList={[]}
//                             />
//                             <ZapTip
//                               recipientLNURL={checkForLUDS(
//                                 userProfile.lud06,
//                                 userProfile.lud16,
//                               )}
//                               recipientPubkey={userProfile.pubkey}
//                               senderPubkey={userKeys.pub}
//                               recipientInfo={{
//                                 name: userProfile.name,
//                                 img: userProfile.picture,
//                               }}
//                               aTag={post.naddr}
//                               forContent={post.title}
//                             />
//                           </div>
//                         )}
//                         {userKeys.pub === post.pubkey && (
//                           <Link
//                             href={"/write-article?edit=" + post.naddr}
//                             onClick={() => {
//                               localStorage.setItem(
//                                 "ArticleToEdit",
//                                 JSON.stringify({
//                                   post_pubkey: post.pubkey,
//                                   post_id: post.id,
//                                   post_kind: post.kind,
//                                   post_title: post.title,
//                                   post_desc: post.description,
//                                   post_thumbnail: post.image,
//                                   post_tags: post.items,
//                                   post_d: post.d,
//                                   post_content: post.content,
//                                   post_published_at: post.published_at,
//                                 }),
//                               );
//                             }}
//                           >
//                             <button className="btn btn-gray">
//                               {t("Aig65l1")}
//                             </button>
//                           </Link>
//                         )}
//                       </div>
//                     )}
//                     <div
//                       className="fit-container fx-scattered fx-start-v fx-col box-pad-v"
//                       style={{ columnGap: "10px" }}
//                     >
//                       <h3 dir={showTranslation ? translatedDir : post.dir}>
//                         {showTranslation ? translatedTitle : post.title}
//                       </h3>
//                       <div
//                         className="fx-centered fit-container fx-start-h"
//                         style={{ minWidth: "max-content" }}
//                       >
//                         <p className="gray-c">{t("AHhPGax", { date: "" })}</p>
//                         <span
//                           className="orange-c p-one-line"
//                           style={{ maxWidth: "200px" }}
//                         >
//                           <CheckNOSTRClient client={post.client} />
//                         </span>
//                         <p className="gray-c p-medium">&#8226;</p>
//                         <div className="fx-start-h fx-centered">
//                           <p
//                             className="gray-c pointer round-icon-tooltip"
//                             data-tooltip={t("AOsxQxu", {
//                               cdate: convertDate(post.published_at * 1000),
//                               edate: convertDate(post.created_at * 1000),
//                             })}
//                           >
//                             <Date_
//                               toConvert={new Date(post.created_at * 1000)}
//                             />
//                           </p>
//                         </div>
//                       </div>
//                       {post.description && (
//                         <div
//                           className="fit-container"
//                           style={{ whiteSpace: "pre-line" }}
//                           dir={showTranslation ? translatedDir : post.dir}
//                         >
//                           {showTranslation
//                             ? translatedDescription
//                             : post.description}
//                         </div>
//                       )}
//                       {post.tTags?.length > 0 && (
//                         <div
//                           className="fx-centered fx-start-h fx-wrap"
//                           style={{ marginLeft: 0 }}
//                         >
//                           {post.tTags?.map((tag, index) => {
//                             return (
//                               <Link
//                                 key={`${tag}-${index}`}
//                                 style={{
//                                   textDecoration: "none",
//                                   color: "white",
//                                 }}
//                                 className="sticker sticker-c1 sticker-small"
//                                 href={`/search?keyword=${tag.replace(
//                                   "#",
//                                   "%23",
//                                 )}`}
//                                 state={{ tab: "articles" }}
//                                 // target={"_blank"}
//                               >
//                                 {tag}
//                               </Link>
//                             );
//                           })}
//                         </div>
//                       )}
//                     </div>
//                     {post.image && (
//                       <div className="box-marg-s fit-container">
//                         <div
//                           className="sc-s-18 bg-img cover-bg fit-container"
//                           style={{
//                             backgroundImage: `url(${post.image})`,
//                             backgroundColor: "var(--very-dim-gray)",
//                             height: "auto",
//                             aspectRatio: "20/9",
//                           }}
//                         ></div>
//                       </div>
//                     )}
//                     <div
//                       className="article fit-container"
//                       dir={showTranslation ? translatedDir : post.dir}
//                     >
//                       <MarkdownPreview
//                         wrapperElement={{
//                           "data-color-mode": isDarkMode ? "dark" : "light",
//                         }}
//                         source={
//                           showTranslation ? translatedContent : post.content
//                         }
//                         rehypeRewrite={(node, index, parent) => {
//                           if (
//                             node.tagName === "a" &&
//                             parent &&
//                             /^h(1|2|3|4|5|6)/.test(parent.tagName)
//                           ) {
//                             parent.children = parent.children.slice(1);
//                           }
//                         }}
//                         components={{
//                           p: ({ children }) => {
//                             return (
//                               <div className="box-marg-s">
//                                 {getComponent(children)}
//                               </div>
//                             );
//                           },
//                           h1: ({ children }) => {
//                             return <h1>{children}</h1>;
//                           },
//                           h2: ({ children }) => {
//                             return <h2>{children}</h2>;
//                           },
//                           h3: ({ children }) => {
//                             return <h3>{children}</h3>;
//                           },
//                           h4: ({ children }) => {
//                             return <h4>{children}</h4>;
//                           },
//                           h5: ({ children }) => {
//                             return <h5>{children}</h5>;
//                           },
//                           h6: ({ children }) => {
//                             return <h6>{children}</h6>;
//                           },
//                           li: ({ children }) => {
//                             return <li>{children}</li>;
//                           },
//                           code: ({ inline, children, className, ...props }) => {
//                             if (!children) return;
//                             const txt = children[0] || "";

//                             if (inline) {
//                               if (
//                                 typeof txt === "string" &&
//                                 /^\$\$(.*)\$\$/.test(txt)
//                               ) {
//                                 const html = katex.renderToString(
//                                   txt.replace(/^\$\$(.*)\$\$/, "$1"),
//                                   {
//                                     throwOnError: false,
//                                   },
//                                 );
//                                 return (
//                                   <code
//                                     dangerouslySetInnerHTML={{
//                                       __html: html,
//                                     }}
//                                   />
//                                 );
//                               }
//                               return (
//                                 <code
//                                   dangerouslySetInnerHTML={{
//                                     __html: txt,
//                                   }}
//                                 />
//                               );
//                             }
//                             if (
//                               typeof txt === "string" &&
//                               typeof className === "string" &&
//                               /^language-katex/.test(
//                                 className.toLocaleLowerCase(),
//                               )
//                             ) {
//                               const html = katex.renderToString(txt, {
//                                 throwOnError: false,
//                               });
//                               return (
//                                 <code
//                                   dangerouslySetInnerHTML={{
//                                     __html: html,
//                                   }}
//                                 />
//                               );
//                             }

//                             return (
//                               <code className={String(className)}>
//                                 {children}
//                               </code>
//                             );
//                           },
//                         }}
//                       />
//                     </div>
//                     <ReadMore />
//                   </div>
//                 )}
//               </div>
//             )}
//           </div>
//           {!showCommentsSection && !isMuted && (
//             <div
//               className="fit-container fx-centered fx-col sticky-to-fixed"
//               style={{
//                 bottom: 0,
//                 borderTop: "1px solid var(--very-dim-gray)",
//               }}
//             >
//               <div
//                 style={{ position: "relative" }}
//                 className="slide-up fx-centered fit-container"
//               >
//                 {!isContentTranslating && !showTranslation && (
//                   <button
//                     className="btn btn-normal slide-up"
//                     style={{
//                       position: "absolute",
//                       top: "-50px",
//                       borderRadius: "45px",
//                       minWidth: "max-content",
//                     }}
//                     onClick={translateArticle}
//                   >
//                     {t("AdHV2qJ")}
//                   </button>
//                 )}
//                 {!isContentTranslating && showTranslation && (
//                   <button
//                     className="btn btn-red slide-up"
//                     style={{
//                       position: "absolute",
//                       top: "-50px",
//                       borderRadius: "45px",
//                       minWidth: "max-content",
//                     }}
//                     onClick={() => setShowTranslation(false)}
//                   >
//                     {t("AE08Wte")}
//                   </button>
//                 )}
//                 {isContentTranslating && (
//                   <button
//                     className="btn btn-normal slide-up"
//                     style={{
//                       position: "absolute",
//                       top: "-50px",
//                       borderRadius: "45px",
//                       minWidth: "max-content",
//                     }}
//                   >
//                     <Spinner />
//                   </button>
//                 )}
//               </div>
//               <PostStats
//                 post={post}
//                 userProfile={userProfile}
//                 showCommentsSection={showCommentsSection}
//                 setShowCommentsSections={setShowCommentsSections}
//               />
//             </div>
//           )}
//         </>
//       )}
//       {!post.title && (
//         <div
//           className="fit-container fx-centered fx-col"
//           style={{ height: "100vh" }}
//         >
//           <h4>{t("AawvPaR")}</h4>
//           <p className="gray-c p-centered">{t("AwARx3K")}</p>
//           <Link href="/discover">
//             <button className="btn btn-normal btn-small">{t("AJGu0M0")}</button>
//           </Link>
//         </div>
//       )}
//     </div>
//   );
// }

// const ReaderIndicator = () => {
//   const [scrollPercent, setScrollPercent] = useState(0);
//   useEffect(() => {
//     const handleScroll = (container) => {
//       if (container) {
//         const scrollHeight = container.scrollHeight;
//         const clientHeight = window.innerHeight;
//         const scrollTop = container.scrollTop;

//         const remaining =
//           100 - (1 - scrollTop / (scrollHeight - clientHeight)) * 100;

//         setScrollPercent(remaining);
//       }
//     };

//     const container = document.querySelector(".page-container");

//     if (container) {
//       container.addEventListener("scroll", () => handleScroll(container));
//     }

//     return () => {
//       if (container) {
//         container.removeEventListener("scroll", () => handleScroll(container));
//       }
//     };
//   }, []);

//   return (
//     <div className="fit-container">
//       <div
//         style={{
//           width: `${scrollPercent}%`,
//           height: "4px",
//           backgroundColor: "var(--c1)",
//           transition: ".05s linear",
//         }}
//       ></div>
//     </div>
//   );
// };

// const AuthPreview = ({ pubkey }) => {
//   const { t } = useTranslation();
//   const { userProfile, isNip05Verified } = useUserProfile(pubkey);

//   return (
//     <div className="fx-centered">
//       <UserProfilePic
//         size={48}
//         img={userProfile.picture}
//         mainAccountUser={false}
//         user_id={userProfile.pubkey}
//         allowClick={true}
//       />
//       <div className="fx-centered fx-col fx-start-v">
//         <div>
//           <p className="gray-c">{t("AVG3Uga")}</p>
//           <div className="fx-centered" style={{ gap: "3px" }}>
//             <p className="p-big p-caps">
//               {userProfile.display_name || userProfile.name}
//             </p>
//             {isNip05Verified && <Icon name="checkmark-c1" size={24} isColored />}
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// };

// const ReadMore = () => {
//   const { t } = useTranslation();
//   const [readMore, setReadMore] = useState([]);
//   useEffect(() => {
//     const fetchData = async () => {
//       try {
//         let tempArray = shuffleArray(TopicsTags);
//         let tempArray_2 = tempArray.splice(0, 5);
//         let tags = shuffleArray(
//           tempArray_2.map((item) => [item.main_tag, ...item.sub_tags]).flat(),
//         );
//         let recommendedPosts = await getSubData(
//           [
//             {
//               kinds: [30023],
//               "#t": tags,
//               limit: 5,
//             },
//           ],
//           50,
//           undefined,
//           undefined,
//           5,
//         );
//         if (recommendedPosts.data.length > 0) {
//           setReadMore(recommendedPosts.data.map((_) => getParsedRepEvent(_)));
//           saveUsers(recommendedPosts.pubkeys);
//         }
//       } catch (err) {
//         console.log(err);
//       }
//     };
//     fetchData();
//   }, []);

//   return (
//     <>
//       {readMore.length > 0 && (
//         <div className="fx-centered fx-start-h fx-wrap fit-container box-marg-s box-pad-v">
//           <hr />
//           <p className="p-big">{t("AArGqN7")}</p>
//           {readMore.map((post) => {
//             if (post.image)
//               return (
//                 <Link
//                   className="fit-container fx-scattered"
//                   key={post.id}
//                   style={{
//                     textDecoration: "none",
//                     color: "var(--black)",
//                   }}
//                   href={`/article/${post.naddr}`}
//                   target="_blank"
//                 >
//                   <div className="fx-centered">
//                     {post.image && (
//                       <div
//                         className=" bg-img cover-bg sc-s-18 "
//                         style={{
//                           backgroundImage: `url(${post.image})`,
//                           minWidth: "48px",
//                           aspectRatio: "1/1",
//                           borderRadius: "var(--border-r-18)",
//                           border: "none",
//                         }}
//                       ></div>
//                     )}
//                     <div>
//                       <p className="p-one-line">{post.title}</p>
//                       <DynamicIndicator item={post} />
//                     </div>
//                   </div>
//                 </Link>
//               );
//           })}
//         </div>
//       )}
//     </>
//   );
// };

// const PostStats = ({
//   post,
//   userProfile,
//   showCommentsSection,
//   setShowCommentsSections,
// }) => {
//   const { postActions } = useRepEventStats(post.aTag, post.pubkey);

//   return (
//     <>
//       {postActions?.zaps?.zaps?.length > 0 && (
//         <div className="main-middle box-pad-h-m">
//           <ZapAd
//             zappers={postActions.zaps.zaps}
//             onClick={() =>
//               setUsersList({
//                 title: t("AVDZ5cJ"),
//                 list: postActions.zaps.zaps.map((item) => item.pubkey),
//                 extras: postActions.zaps.zaps,
//               })
//             }
//             margin={false}
//           />
//         </div>
//       )}
//       <div className="main-middle fx-scattered box-pad-h-m box-marg-s">
//         <PostReaction
//           event={post}
//           userProfile={userProfile}
//           postActions={postActions}
//           openComment={showCommentsSection.comment}
//           setShowComments={() => setShowCommentsSections({ comment: false })}
//           setOpenComment={() => setShowCommentsSections({ comment: true })}
//         />
//         <EventOptions event={post} component="repEvents" />
//       </div>
//     </>
//   );
// };
