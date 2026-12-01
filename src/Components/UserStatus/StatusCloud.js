import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { Clock, Plus } from "lucide-react";
import Icon from "@/Components/Icon";
import useUserStatus from "@/Hooks/useUserStatus";
import SetStatus from "./SetStatus";
import StatusText from "./StatusText";

const HOUR = 3600;

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const timeLeft = (expiresAt, locale) => {
  const left = expiresAt - Date.now() / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (left < HOUR) return rtf.format(Math.max(1, Math.round(left / 60)), "minute");
  if (left < 24 * HOUR) return rtf.format(Math.round(left / HOUR), "hour");
  return rtf.format(Math.round(left / (24 * HOUR)), "day");
};

const Dots = () => (
  <span className="status-cloud-dots" aria-hidden="true">
    <i />
    <i />
  </span>
);

/**
 * The status of an author as a small floating cloud above their picture. It
 * must sit in a `position: relative` box around the picture. Tapping it shows
 * the whole status; tapping anywhere else, or Escape, makes it small again.
 * On your own profile an empty cloud invites you to set one.
 */
export default function StatusCloud({ pubkey, place = "note", maxStale }) {
  const { t, i18n } = useTranslation();
  const userKeys = useSelector((state) => state.userKeys);
  const status = useUserStatus(pubkey, maxStale);
  const [open, setOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const ref = useRef(null);
  const canEdit =
    userKeys?.pub === pubkey &&
    Boolean(userKeys.sec || userKeys.ext || userKeys.bunker);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!status) setOpen(false);
  }, [status]);

  // Keeps the cloud on screen: shifted sideways near the edges, and opened
  // downwards over the picture when there is no room above.
  const [down, setDown] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.translate = "";
    const rect = el.getBoundingClientRect();
    const margin = 8;
    let shift = 0;
    if (rect.left < margin) shift = margin - rect.left;
    else if (rect.right > window.innerWidth - margin)
      shift = Math.max(window.innerWidth - margin - rect.right, margin - rect.left);
    if (shift) el.style.translate = `${Math.round(shift)}px 0`;
    setDown(open && rect.top < 72);
  }, [open, status?.content, !!status]);

  const form = showForm && (
    <SetStatus status={status} exit={() => setShowForm(false)} />
  );
  const stop = (e) => e.stopPropagation();

  if (!status) {
    if (!canEdit || place !== "profile") return form || null;
    return (
      <>
        {form}
        <div
          ref={ref}
          className={`status-cloud status-cloud-${place} status-cloud-placeholder`}
          onClick={stop}
        >
          <button
            type="button"
            className="status-cloud-body"
            onClick={() => setShowForm(true)}
          >
            <Plus size={18} />
            <span>{t("ASt1SeT")}</span>
          </button>
          <Dots />
        </div>
      </>
    );
  }

  return (
    <>
      {form}
      <div
        ref={ref}
        className={`status-cloud status-cloud-${place} ${open ? "status-cloud-open" : ""} ${down ? "status-cloud-down" : ""}`}
        onClick={stop}
      >
        {!open ? (
          <button
            type="button"
            className="status-cloud-body"
            aria-expanded="false"
            aria-label={status.content}
            title={status.content}
            onClick={() => setOpen(true)}
          >
            <span className="status-cloud-text" dir="auto">
              <StatusText status={status} />
            </span>
            {status.url && (
              <span className="status-cloud-icon">
                <Icon name="link" size={16} />
              </span>
            )}
          </button>
        ) : (
          <div className="status-cloud-body status-cloud-full" role="dialog" aria-label={t("ASt1SeT")}>
            <p className="status-cloud-content" dir="auto">
              <StatusText status={status} />
            </p>
            {status.url && (
              <a
                href={status.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="status-cloud-link"
                title={status.url}
              >
                <Icon name="link" size={18} />
                <span>{hostOf(status.url)}</span>
              </a>
            )}
            {(status.expiresAt || canEdit) && (
              <div className="status-cloud-meta">
                {status.expiresAt > 0 && (
                  <>
                    <Clock size={16} />
                    <span>
                      {t("AStHClI", { time: timeLeft(status.expiresAt, i18n.language) })}
                    </span>
                  </>
                )}
                {canEdit && (
                  <button
                    type="button"
                    className="status-cloud-edit"
                    onClick={() => {
                      setOpen(false);
                      setShowForm(true);
                    }}
                  >
                    <Icon name="edit" size={16} />
                    {t("AsXohpb")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <Dots />
      </div>
    </>
  );
}
