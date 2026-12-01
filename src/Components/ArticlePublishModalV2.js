import React, { useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setToast, setPublishedEvent } from "@/Store/Slides/Publishers";
import { nanoid } from "nanoid";
import { extractNip19, filterImetas } from "@/Helpers/Helpers";
import { FileUpload } from "@/Helpers/Helpers";
import Overlay from "@/Components/Overlay";
import Spinner from "@/Components/Spinner";
import Icon from "@/Components/Icon";
import Toggle from "@/Components/Toggle";
import Button from "@/Components/UI/Button";
import { InitEvent, publishEvent, saveRelayMetadata } from "@/Helpers/Controlers";
import { getRelayMetadata } from "@/Helpers/utils/relayMetadataCache";
import { useTranslation } from "react-i18next";
import useAccess from "@/Hooks/useAccess";
import { useGoalById } from "@/Hooks/useZapGoal";
import ZapGoalForm, {
  EMPTY_GOAL,
  GOAL_ERRORS,
  useGoalWalletError,
} from "@/Components/ZapGoal/ZapGoalForm";
import {
  FREE_ZAP_GOAL_LIMIT,
  ZAP_GOAL_KIND,
  getGoalError,
  publishZapGoal,
} from "@/Helpers/ZapGoals";

const CLIENT_TAG = [
  "client",
  "Yakihonne",
  "31990:20986fb83e775d96d188ca5c9df10ce6d613e0eb7e5768a0f0b12b37cdac21b3:1700732875747",
];

function wordCount(str) {
  if (!str) return 0;
  return str.trim() ? str.trim().split(/\s+/).length : 0;
}
function readTime(str) {
  return Math.max(1, Math.round(wordCount(str) / 200));
}

const ImgIcon = () => (
  <svg
    width="48"
    height="48"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ color: "var(--dim-color)" }}
  >
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </svg>
);

export default function ArticlePublishModalV2({
  exit,
  initialTitle = "",
  initialSummary = "",
  initialCoverUrl = "",
  initialTags = [],
  postContent,
  imetas = [],
  editId = "",
  editEventId = "",
  editPublishedAt,
  editKind,
  editGoalTag = null,
}) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const userKeys = useSelector((state) => state.userKeys);
  const userRelays = useSelector((state) => state.userRelays);

  const [title, setTitle] = useState(initialTitle);
  const [summary, setSummary] = useState(initialSummary);
  const [coverUrl, setCoverUrl] = useState(initialCoverUrl);
  const [tagsInput, setTagsInput] = useState(initialTags.join(", "));
  const [isLoading, setIsLoading] = useState(false);
  const [isCoverUploading, setIsCoverUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isPremium, setIsPremium] = useState(false);
  const coverInputRef = useRef(null);
  const { isPaid } = useAccess();
  const walletError = useGoalWalletError();
  // "keep" the article's goal, publish a "new" one, or "none".
  const [goalMode, setGoalMode] = useState(editGoalTag ? "keep" : "none");
  const keepGoal = goalMode === "keep";
  const [goal, setGoal] = useState(EMPTY_GOAL);
  const currentGoal = useGoalById(editGoalTag?.[1], editGoalTag?.[2]);
  // Both survive a failed publish, so a retry targets the same article and
  // reuses the goal that already went out.
  const dTagRef = useRef(editId || nanoid());
  const publishedGoalRef = useRef(null);

  const words = wordCount(postContent);
  const mins = readTime(postContent);

  const uploadCover = async (file) => {
    if (!file?.type.startsWith("image/")) return;
    setIsCoverUploading(true);
    const result = await FileUpload({ file, userKeys, includeImeta: false });
    setIsCoverUploading(false);
    const url = typeof result === "string" ? result : result?.url;
    if (url) setCoverUrl(url);
    else dispatch(setToast({ type: 2, desc: t("AI5bZvP") }));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) uploadCover(file);
  };

  const publish = async (kind = 30023) => {
    if (!title?.trim()) {
      dispatch(setToast({ type: 2, desc: t("A2gbikk") }));
      return;
    }
    if (!postContent?.trim()) {
      dispatch(setToast({ type: 2, desc: t("AObcHKL") }));
      return;
    }
    // Drafts never create a goal, they only carry one that already exists.
    const withNewGoal = kind === 30023 && goalMode === "new";
    if (withNewGoal) {
      const goalError = walletError || getGoalError(goal, { isPaid });
      if (goalError) {
        dispatch(
          setToast({
            type: 2,
            desc: t(GOAL_ERRORS[goalError], {
              max: FREE_ZAP_GOAL_LIMIT.toLocaleString("en"),
            }),
          }),
        );
        return;
      }
    }
    setIsLoading(true);

    const created_at = Math.floor(Date.now() / 1000);
    const dTag = dTagRef.current;

    let goalTag = keepGoal ? editGoalTag : null;
    if (withNewGoal) {
      const key = JSON.stringify(goal);
      if (publishedGoalRef.current?.key !== key) {
        const published = await publishZapGoal(
          { ...goal, aTag: `30023:${userKeys.pub}:${dTag}`, userRelays },
          userKeys,
        );
        if (!published) {
          setIsLoading(false);
          dispatch(setToast({ type: 2, desc: t("AOEq3Gy") }));
          return;
        }
        publishedGoalRef.current = {
          key,
          tag: ["goal", published.goal.id, published.relay],
        };
      }
      goalTag = publishedGoalRef.current.tag;
    }

    const userTags = tagsInput
      .split(",")
      .map((t_) => t_.trim().toLowerCase())
      .filter(Boolean)
      .map((t_) => ["t", t_]);

    const processedContent = extractNip19(postContent);
    const imageRegex =
      /(?<!\!\[image\]\()https?:\/\/\S+\.(?:jpg|jpeg|png|gif|webp|bmp|svg)(?!\))/g;
    const eventContent = processedContent.content.replace(
      imageRegex,
      "![image]($&)",
    );

    const cloneTag = (t_) => (Array.isArray(t_) ? t_.map(String) : t_);

    const tags = [
      CLIENT_TAG.slice(),
      [
        "published_at",
        editPublishedAt ? String(editPublishedAt) : String(created_at),
      ],
      ["d", dTag],
      ["image", coverUrl],
      ["title", title],
      ["summary", summary],
      ...(isPremium ? [["-"], ["nip63"]] : []),
      ...(goalTag ? [cloneTag(goalTag)] : []),
      ...userTags,
      ...processedContent.tags.filter((t_) => t_[0] !== "t").map(cloneTag),
      ...imetas.map(cloneTag),
    ];

    const eventInitEx = await InitEvent(
      kind,
      eventContent,
      tags,
      created_at,
      userKeys,
    );
    if (!eventInitEx) {
      setIsLoading(false);
      return;
    }

    let relaysToPublish = [];
    if (isPremium) {
      const relayUrls = (userRelays || []).filter(
        (relay) => typeof relay === "string" && relay,
      );
      await saveRelayMetadata(relayUrls);
      relaysToPublish = relayUrls.filter((url) => {
        const metadata = getRelayMetadata(url);
        return metadata?.supported_nips?.includes(63);
      });
    }
    const isPublished = await publishEvent(eventInitEx, relaysToPublish);

    if (kind === 30023 && editKind === 30024 && editEventId) {
      const deletionEvent = await InitEvent(
        5,
        "A draft to delete",
        [["e", editEventId]],
        created_at,
        userKeys,
      );
      if (deletionEvent) await publishEvent(deletionEvent, []);
    }

    setIsLoading(false);

    if (!isPublished) {
      dispatch(setToast({ type: 2, desc: t("Acr4Slu") }));
      return;
    }

    if (editGoalTag && !keepGoal && currentGoal?.pubkey === userKeys.pub) {
      const goalDeletion = await InitEvent(
        5,
        "",
        [
          ["e", editGoalTag[1]],
          ["k", String(ZAP_GOAL_KIND)],
        ],
        undefined,
        userKeys,
      );
      if (goalDeletion) await publishEvent(goalDeletion, []);
    }

    if (kind === 30024) {
      dispatch(setToast({ type: 1, desc: t("ARWJbjS") }));
      exit();
      return;
    }

    dispatch(
      setPublishedEvent({
        event: eventInitEx,
        kind: "article",
        article: {
          title,
          summary,
          image: coverUrl,
          readTime: mins,
        },
      }),
    );
    exit();
  };

  const parsedTags = tagsInput
    .split(",")
    .map((t_) => t_.trim().toLowerCase())
    .filter(Boolean);

  return (
    <Overlay exit={exit} width={600}>
      <div className="article-publish">
        <div className="article-publish-section" style={{ gap: "8px" }}>
          <h3 style={{ margin: 0 }}>{t("Ag2ZgtO")}</h3>
          <p>
            <span className="c1-c">{words.toLocaleString()}</span>{" "}
            <span className="gray-c">{t("AFFkPRx")}</span>
            {" ~ "}
            <span className="c1-c">{mins}</span>{" "}
            <span className="gray-c">{t("AN07gUM")}</span>
          </p>
        </div>

        <div className="article-publish-section">
          <input
            type="text"
            className="if ifs-full"
            placeholder={t("AOGCchM")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{
              border: "none",
              fontSize: "2rem",
              fontWeight: 600,
              borderRadius: 0,
              paddingLeft: 0,
            }}
            autoFocus
          />
        </div>

        <div className="article-publish-section">
          <p className="gray-c">{t("AkUqJiz")}</p>

          {coverUrl ? (
            <div style={{ position: "relative" }}>
              <div
                style={{
                  height: "180px",
                  backgroundImage: `url(${coverUrl})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  borderRadius: "10px",
                  border: "1px solid var(--dim-border)",
                }}
              />
              <button
                onClick={() => setCoverUrl("")}
                style={{
                  position: "absolute",
                  top: "8px",
                  right: "8px",
                  width: "28px",
                  height: "28px",
                  borderRadius: "50%",
                  border: "none",
                  background: "rgba(0,0,0,0.55)",
                  color: "#fff",
                  fontSize: "1rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => coverInputRef.current?.click()}
              style={{
                border: `2px dashed ${isDragging ? "var(--c1)" : "var(--very-dim-gray)"}`,
                borderRadius: "10px",
                padding: "2.5rem 1rem",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                cursor: "pointer",
                transition: "border-color 0.15s",
                backgroundColor: isDragging ? "rgba(247,88,22,0.05)" : "transparent",
              }}
            >
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadCover(f);
                }}
              />
              {isCoverUploading ? (
                <Spinner size={32} />
              ) : (
                <>
                  <ImgIcon />
                  <p style={{ margin: 0 }}>{t("AkYfILd")}</p>
                  <p className="gray-c" style={{ margin: 0 }}>{t("Am1WtFq")}</p>
                  <Button
                    label={t("ARLPyKf")}
                    size="s"
                    style={{ marginTop: "4px" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      coverInputRef.current?.click();
                    }}
                  />
                </>
              )}
            </div>
          )}
        </div>

        <div className="article-publish-section">
          <p className="gray-c">{t("ApFiOFA")}</p>
          <textarea
            placeholder={t("AK1Oxyn")}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            style={{
              width: "100%",
              resize: "vertical",
              border: "none",
              borderLeft: "3px solid var(--c1)",
              borderRadius: 0,
              background: "transparent",
              paddingLeft: "12px",
              paddingTop: "4px",
              paddingBottom: "4px",
              outline: "none",
              fontSize: "1rem",
              lineHeight: 1.6,
              fontFamily: "inherit",
            }}
          />
        </div>

        <div className="article-publish-section">
          <p className="gray-c">{t("AFK78FS")}</p>
          <input
            type="text"
            className="if ifs-full"
            placeholder={t("AJRQOle")}
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
          />
          {parsedTags.length > 0 && (
            <div className="fx-centered fx-start-h fx-wrap" style={{ gap: "8px" }}>
              {parsedTags.map((tag) => (
                <span
                  key={tag}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "4px 12px",
                    borderRadius: "20px",
                    fontSize: "1rem",
                    fontWeight: 500,
                    backgroundColor: "rgba(247,88,22,0.1)",
                    color: "var(--c1)",
                    border: "1px solid var(--c1)",
                  }}
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="article-publish-section" style={{ gap: "16px" }}>
          <div className="fit-container fx-scattered">
            <div className="fx-centered fx-col fx-start-v">
              <p>{t(editGoalTag ? "AmajdJ1" : "AF56hUU")}</p>
              {!editGoalTag && <p className="gray-c">{t("AgZeZdg")}</p>}
            </div>
            <Toggle
              status={goalMode !== "none"}
              setStatus={(status) => {
                if (isLoading) return;
                if (!status) setGoalMode("none");
                else setGoalMode(editGoalTag ? "keep" : "new");
              }}
            />
          </div>
          {editGoalTag && (
            <div className="article-goal">
              <div
                className={`article-goal-text ${keepGoal ? "" : "article-goal-off"}`}
                dir="auto"
              >
                <p>{currentGoal?.description || t("AmajdJ1")}</p>
                {currentGoal && (
                  <p className="gray-c">
                    {currentGoal.target.toLocaleString("en")} {t("A8ck81V")}
                  </p>
                )}
              </div>
              {goalMode !== "none" && (
                <Button
                  label={t(keepGoal ? "AXn5cHd" : "AKp7gTe")}
                  type="gray"
                  onClick={() => setGoalMode(keepGoal ? "new" : "keep")}
                  disabled={isLoading}
                />
              )}
            </div>
          )}
          {editGoalTag && !keepGoal && (
            <p className={goalMode === "none" ? "red-c" : ""}>
              {t(goalMode === "none" ? "AWd9rMv" : "AZq4rPl")}
            </p>
          )}
          {goalMode === "new" && (
            <ZapGoalForm
              value={goal}
              onChange={setGoal}
              walletError={walletError}
              note={editKind === 30023 ? "" : t("ALB56qm")}
            />
          )}
        </div>

        <div
          className="article-publish-section"
          style={{
            borderTop: "1px solid var(--pale-gray)",
            paddingTop: "24px",
          }}
        >
          <div className="fx-centered fx-start-h fx-wrap" style={{ gap: "12px" }}>
            {editKind !== 30023 && (
              <Button
                label={t("AjbW7pt")}
                type="gst"
                onClick={() => publish(30024)}
                disabled={isLoading}
              />
            )}
            <Button
              label={isLoading ? t("AOTJ9PF") : t("As7IjvV")}
              onClick={() => publish(30023)}
              disabled={isLoading}
              loading={isLoading}
            />
          </div>
        </div>
      </div>
    </Overlay>
  );
}
