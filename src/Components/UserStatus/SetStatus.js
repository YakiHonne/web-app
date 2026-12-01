import React, { useRef, useState } from "react";
import { useTheme } from "next-themes";
import dynamic from "next/dynamic";
import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { Plus, X } from "lucide-react";
import Icon from "@/Components/Icon";
import Overlay from "@/Components/Overlay";
import Button from "@/Components/UI/Button";
import { setToast } from "@/Store/Slides/Publishers";
import {
  EXPIRY_CHOICES,
  MAX_STATUS_LENGTH,
  publishStatus,
} from "@/Helpers/UserStatus";

const EmojiPickerWithCustom = dynamic(
  () => import("@/Components/EmojiPickerWithCustom"),
  { ssr: false },
);

const EXPIRY_LABELS = {
  never: "ASt6NeV",
  hour: "ASt7HoU",
  hours4: "ASt8HoF",
  day: "ASt9DaY",
  week: "AStAWeK",
};

const isHttpUrl = (url) => {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

const formatExpiry = (seconds, locale) =>
  new Intl.DateTimeFormat(locale, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    day: "numeric",
  }).format(seconds * 1000);

// The text area grows with its content.
const grow = (el) => {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
};

/**
 * Sets, edits or clears the status of the connected account. The text is
 * typed inside the cloud, above the user's picture, as others will see it.
 */
export default function SetStatus({ status, exit }) {
  const { t, i18n } = useTranslation();
  const dispatch = useDispatch();
  const userMetadata = useSelector((state) => state.userMetadata);
  const { resolvedTheme } = useTheme();
  const inputRef = useRef(null);
  const [content, setContent] = useState(status?.content || "");
  const [url, setUrl] = useState(status?.url || "");
  const [showLink, setShowLink] = useState(!!status?.url);
  // An existing expiry is kept unless another choice is made.
  const [expiry, setExpiry] = useState(status?.expiresAt ? "keep" : "never");
  const [busy, setBusy] = useState("");
  const [showEmojis, setShowEmojis] = useState(false);
  const length = Array.from(content).length;
  const trimmedUrl = url.trim();
  const urlError = trimmedUrl && !isHttpUrl(trimmedUrl);

  const insertEmoji = (emoji) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? content.length;
    const end = input?.selectionEnd ?? content.length;
    const next = content.slice(0, start) + emoji + content.slice(end);
    if (Array.from(next).length > MAX_STATUS_LENGTH) return;
    setContent(next);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const getExpiresAt = () => {
    if (expiry === "keep") return status.expiresAt;
    const choice = EXPIRY_CHOICES.find(({ key }) => key === expiry);
    return choice?.seconds ? Math.floor(Date.now() / 1000) + choice.seconds : 0;
  };

  const save = async (clear = false) => {
    if (!clear && !content.trim()) return;
    if (!clear && urlError) return;
    setBusy(clear ? "clear" : "save");
    const event = await publishStatus(
      clear
        ? { content: "" }
        : { content, url: trimmedUrl, expiresAt: getExpiresAt() },
    );
    setBusy("");
    if (!event) {
      dispatch(setToast({ type: 2, desc: t("AStBErR") }));
      return;
    }
    exit();
  };

  const choices = [
    ...(status?.expiresAt
      ? [
          {
            key: "keep",
            label: t("AStCUnT", {
              date: formatExpiry(status.expiresAt, i18n.language),
            }),
          },
        ]
      : []),
    ...EXPIRY_CHOICES.map(({ key }) => ({ key, label: t(EXPIRY_LABELS[key]) })),
  ];

  return (
    <Overlay exit={busy ? () => null : exit} width={480} allowOverFlow={true}>
      <div className="status-composer" onClick={(e) => e.stopPropagation()}>
        <div className="fx-scattered fit-container">
          <h4>{t(status ? "ASt4EdS" : "ASt1SeT")}</h4>
          <button
            type="button"
            className="status-icon-btn"
            onClick={exit}
            disabled={!!busy}
            aria-label={t("AReFNns")}
          >
            <X size={22} />
          </button>
        </div>
        <div className="status-composer-stage">
          <div className="status-composer-cloud">
            <textarea
              ref={(el) => {
                inputRef.current = el;
                grow(el);
              }}
              rows={1}
              dir="auto"
              autoFocus
              placeholder={t("ASt2WhA")}
              aria-label={t("ASt2WhA")}
              value={content}
              maxLength={MAX_STATUS_LENGTH}
              disabled={!!busy}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
            />
            <button
              type="button"
              className={`status-icon-btn ${showEmojis ? "status-icon-on" : ""}`}
              aria-label={t("AStGEmO")}
              aria-expanded={showEmojis}
              title={t("AStGEmO")}
              onClick={() => setShowEmojis((prev) => !prev)}
              disabled={!!busy}
            >
              <Icon name="emoji" size={22} />
            </button>
            <span className="status-cloud-dots" aria-hidden="true">
              <i />
              <i />
            </span>
          </div>
          {userMetadata?.picture ? (
            <img
              className="status-composer-avatar"
              src={userMetadata.picture}
              alt=""
            />
          ) : (
            <span className="status-composer-avatar" />
          )}
          <p className="gray-c" dir="ltr">
            {length}/{MAX_STATUS_LENGTH}
          </p>
        </div>
        {showEmojis && (
          <div className="status-composer-picker">
            <EmojiPickerWithCustom
              theme={["dark", "gray", "system"].includes(resolvedTheme) ? "dark" : "light"}
              skinTonesDisabled={true}
              height={300}
              onSelect={insertEmoji}
            />
          </div>
        )}
        {showLink ? (
          <div className="fit-container fx-col status-composer-field">
            <div className="status-composer-link">
              <Icon name="link" size={20} />
              <input
                type="url"
                className="if ifs-full"
                placeholder="https://"
                aria-label={t("ASt3LiN")}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={!!busy}
                dir="ltr"
                autoFocus={!status?.url}
              />
              <button
                type="button"
                className="status-icon-btn"
                aria-label={t("AStJReL")}
                title={t("AStJReL")}
                onClick={() => {
                  setUrl("");
                  setShowLink(false);
                }}
                disabled={!!busy}
              >
                <X size={20} />
              </button>
            </div>
            {urlError && <p className="red-c">{t("AStDLiE")}</p>}
          </div>
        ) : (
          <button
            type="button"
            className="status-composer-add-link"
            onClick={() => setShowLink(true)}
            disabled={!!busy}
          >
            <Plus size={20} />
            {t("AStIAdL")}
          </button>
        )}
        <div className="fit-container fx-col status-composer-field">
          <p>{t("AStEClA")}</p>
          <div className="status-composer-expiry" role="radiogroup">
            {choices.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={expiry === key}
                onClick={() => setExpiry(key)}
                disabled={!!busy}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="fit-container fx-scattered status-composer-actions">
          {status ? (
            <Button
              label={t("AStFClS")}
              type="gst-red"
              onClick={() => save(true)}
              loading={busy === "clear"}
              disabled={!!busy}
            />
          ) : (
            <span />
          )}
          <Button
            label={t("AStKShA")}
            onClick={() => save(false)}
            loading={busy === "save"}
            disabled={!!busy || !content.trim() || urlError}
          />
        </div>
      </div>
    </Overlay>
  );
}
