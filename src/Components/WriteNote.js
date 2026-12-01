import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import UploadFile from "@/Components/UploadFile";
import Spinner from "@/Components/Spinner";
import MentionSuggestions from "@/Components/MentionSuggestions";
import { useDispatch, useSelector } from "react-redux";
import { setToast, setToPublish } from "@/Store/Slides/Publishers";
import { extractNip19, filterImetas } from "@/Helpers/Helpers";
import { getEmojiTagsToPublish } from "@/Helpers/CustomEmojis";
import useCustomEmojis from "@/Hooks/useCustomEmojis";
import { getEmojiMapOf, hasShortcode } from "@/Helpers/EmojiTags";
import { getNoteDraft, getNoteTree, updateNoteDraft } from "@/Helpers/ClientHelpers";
import { InitEvent } from "@/Helpers/Controlers";
import { encodeJWT, encryptEventData, shortenKey } from "@/Helpers/Encryptions";
import axios from "axios";
import dynamic from "next/dynamic";
import NotePreview from "@/Components/NotePreview";
import HighlightCard from "@/Components/HighlightCard";
import ScrollFade from "@/Components/ScrollFade";

const QRCode = dynamic(() => import("react-qr-code"), { ssr: false });

const Gifs = dynamic(() => import("@/Components/Gifs"), { ssr: false });
const Emojis = dynamic(() => import("@/Components/Emojis"), { ssr: false });
import { useTranslation } from "react-i18next";
import ActionTools from "@/Components/ActionTools";
import BrowseSmartWidgetsV2 from "@/Components/BrowseSmartWidgetsV2";
import ProfilesPicker from "@/Components/ProfilesPicker";
import { useRouter } from "next/navigation";
import { useRouter as router } from "next/router";
import Toggle from "./Toggle";
import RelayImage from "./RelayImage";
import { SelectTabs } from "./SelectTabs";
import LinkRepEventPreview from "./LinkRepEventPreview";
import { publishScheduledEvent } from "@/Helpers/EventSchedulerHelper";
import DatePicker from "./DatePicker";
import Icon from "@/Components/Icon";
import useLightningWallets from "@/Hooks/useLightningWallets";
import LightningWalletsSelect from "./LightningWalletsSelect";
import Overlay from "./Overlay";
import { nip19 } from "nostr-tools";
import Link from "next/link";
import { iconsNames } from "@/Content/IconV2URL";
import usePaidNoteCost from "@/Hooks/usePaidNoteCost";
import usePoints from "@/Hooks/usePoints";
import useYakiGuard from "@/Hooks/useYakiGuard";
import { publishPaidNoteWithPoints, waitForPaidNote } from "@/Endpoints/Points";
import NumberShrink from "@/Components/NumberShrink";

export default function WriteNote({
  exit,
  border = true,
  borderBottom = false,
  content,
  linkedEvent,
  isQuote = false,
  protectedRelay = false,
  highlight,
}) {
  const navigateTo = useRouter();
  const { query: { r } } = router();
  const dispatch = useDispatch();
  const userKeys = useSelector((state) => state.userKeys);
  const userMetadata = useSelector((state) => state.userMetadata);
  const userRelays = useSelector((state) => state.userRelays);
  const { paidNoteAmount, isPremiumPlan, isBasicPlan } = usePaidNoteCost();
  const { requireYakiConnection, handleAuthError } = useYakiGuard();
  const { config: pointsConfig, fetchConfig: fetchPointsConfig, refreshBalance: refreshPointsBalance } = usePoints();
  const consumablePoints = useSelector((state) => state.yakiChestStats?.consumablePoints);
  const pointsCost = pointsConfig?.paid_note?.[isBasicPlan ? "basic" : "free"];
  const isPointsEligible = typeof pointsCost === "number" && typeof consumablePoints === "number" && consumablePoints >= pointsCost;
  const relayFromURL = r ? r : false;
  const singleRelayToPublish = protectedRelay || relayFromURL || false;
  const {
    selectedWallet,
    setSelectedWallet,
    wallets,
    sendPayment,
    setWallets,
    isSendingLoading,
  } = useLightningWallets();
  const { t } = useTranslation();
  const [note, setNote] = useState(content);
  const [mention, setMention] = useState("");
  const [showGIFs, setShowGIFs] = useState(false);
  const [showMentionSuggestions, setShowMentionSuggestions] = useState(false);
  const [showSmartWidgets, setShowSmartWidgets] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [isProtected, setIsProtected] = useState(singleRelayToPublish || relayFromURL || false);
  const [invoice, setInvoice] = useState(false);
  const [showWarningBox, setShowWarningBox] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);
  const textareaRef = useRef(null);
  const [selectedProfile, setSelectedProfile] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [imetas, setImetas] = useState([]);
  const [selectedScheduleDate, setSelectedScheduleDate] = useState(undefined);
  const ref = useRef();
  const { emojis } = useCustomEmojis(selectedTab === 1 && hasShortcode(note));
  const emojiMap = useMemo(() => getEmojiMapOf(emojis), [emojis]);

  useEffect(() => {
    fetchPointsConfig();
    refreshPointsBalance();
  }, [fetchPointsConfig, refreshPointsBalance]);

  useEffect(() => {
    adjustHeight();
  }, [note, selectedTab]);

  useEffect(() => {
    if (userKeys && !content && !linkedEvent && !highlight) {
      setNote(getNoteDraft("root"));
    }
  }, [userKeys]);

  useEffect(() => {
    if (!content && !linkedEvent && !highlight) updateNoteDraft("root", note);
  }, [note]);

  const adjustHeight = () => {
    if (textareaRef.current) {
      let cursorPosition = textareaRef.current.selectionStart;
      if (note.charAt(cursorPosition - 1) === "@")
        setShowMentionSuggestions(true);
      const previousScrollTop = textareaRef.current.scrollTop;
      const isCaretAtEnd = cursorPosition >= textareaRef.current.value.length;
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
      textareaRef.current.scrollTop = isCaretAtEnd
        ? textareaRef.current.scrollHeight
        : previousScrollTop;
      textareaRef.current.focus();
    }
  };

  const handleChange = (event) => {
    let value = event.target.value;
    let cursorPosition = event.target.selectionStart;
    const textUpToCursor = value.slice(0, cursorPosition);

    const match = textUpToCursor.match(/@(\w*)$/);

    setMention(match ? match[1] : "");
    if (match && !showMentionSuggestions) setShowMentionSuggestions(true);
    if (!match) setShowMentionSuggestions(false);
    setNote(value);
  };

  const handleSelectingMention = (data) => {
    setNote((prev) => prev.replace(`@${mention}`, `${data} `));
    setShowMentionSuggestions(false);
    setMention("");
    if (textareaRef.current) textareaRef.current.focus();
  };

  const publishNote = async (payMethod) => {
    try {
      if (isLoading) return;
      if (!userKeys) return;
      if (highlight) {
        publishHighlight();
        return;
      }
      if (!note && !linkedEvent) {
        dispatch(
          setToast({
            type: 2,
            desc: t("AXwG7Rx"),
          }),
        );
        return;
      }
      let tags = [
        [
          "client",
          "Yakihonne",
          "31990:20986fb83e775d96d188ca5c9df10ce6d613e0eb7e5768a0f0b12b37cdac21b3:1700732875747",
        ],
      ];

      let processedContent = extractNip19(
        linkedEvent
          ? `${note} nostr:${linkedEvent.naddr || linkedEvent.nEvent}`
          : note,
      );

      let processedTags = Array.from(processedContent.tags);

      if (isQuote && linkedEvent) {
        tags.push(["q", linkedEvent.aTag || linkedEvent.id]);
        tags.push(["p", linkedEvent.pubkey]);
        processedTags = processedTags.filter(
          (_) => _[1] !== (linkedEvent.aTag || linkedEvent.id),
        );
      }

      if (isProtected && singleRelayToPublish) {
        tags.push(["-"]);
      }

      let imetasTags = filterImetas({ note, imetas });

      setIsLoading(true);
      let emojiTags = await getEmojiTagsToPublish(processedContent.content);
      setIsLoading(false);

      if (isPaid) {
        publishAsPaid(
          processedContent.content,
          [...tags, ...processedTags, ...imetasTags, ...emojiTags],
          isProtected && singleRelayToPublish ? singleRelayToPublish : false,
          payMethod,
        );
      } else {
        publishAsFree(
          processedContent.content,
          [...tags, ...processedTags, ...imetasTags, ...emojiTags],
          isProtected && singleRelayToPublish ? singleRelayToPublish : false,
        );
      }
    } catch (err) {
      console.log(err);
      dispatch(
        setToast({
          type: 2,
          desc: t("AXNt63U"),
        }),
      );
    }
  };

  const publishHighlight = async () => {
    let tags = [
      [
        "client",
        "Yakihonne",
        "31990:20986fb83e775d96d188ca5c9df10ce6d613e0eb7e5768a0f0b12b37cdac21b3:1700732875747",
      ],
      ...highlight.tags,
    ];
    if (highlight.context && highlight.context !== highlight.text)
      tags.push(["context", highlight.context]);
    let comment = note?.trim();
    if (comment) {
      let processedComment = extractNip19(comment);
      tags.push(["comment", processedComment.content]);
      tags.push(...processedComment.tags);
      setIsLoading(true);
      tags.push(...(await getEmojiTagsToPublish(processedComment.content)));
    }
    publishAsFree(
      highlight.text,
      tags,
      isProtected && singleRelayToPublish ? singleRelayToPublish : false,
      9802,
    );
  };

  const publishAsFree = async (content, tags, relay, kind = 1) => {
    setIsLoading(true);

    let eventInitEx = await InitEvent(
      kind,
      content,
      tags,
      selectedScheduleDate,
      selectedProfile,
    );

    if (!eventInitEx) {
      setIsLoading(false);
      return;
    }
    if (selectedScheduleDate) {
      publishScheduledEvent({
        event: eventInitEx,
        relays: relay ? [relay] : userRelays,
      });
      if (!highlight) updateNoteDraft("root", "");
      let timer = setTimeout(() => {
        navigateTo.push("/dashboard?tabNumber=9");
        exit();
        setIsLoading(false);
        clearTimeout(timer);
      }, 1000);
      return;
    }
    dispatch(
      setToPublish({
        eventInitEx,
        allRelays: relay ? [relay] : [],
        isFavRelay: relay ? relay : false,
        showResult: { kind: "note", isPaid: false },
      }),
    );
    if (!highlight) updateNoteDraft("root", "");
    exit();
    setIsLoading(false);
  };

  const proceedToPublish = (eventInitEx, relay, isPaid = false) => {
    if (selectedScheduleDate) {
      publishScheduledEvent({
        event: eventInitEx,
        relays: relay ? [relay] : userRelays,
      });
      navigateTo.push(
        "/profile/" +
        nip19.nprofileEncode({ pubkey: (selectedProfile || userKeys).pub }),
      );
    } else
      dispatch(
        setToPublish({
          eventInitEx,
          allRelays: relay ? [relay] : [],
          isFavRelay: relay ? relay : false,
          showResult: { kind: "note", isPaid },
        }),
      );
    updateNoteDraft("root", "");
    exit();
    setIsLoading(false);
  };

  const payWithLightning = async (eventInitEx, relay) => {
    let sats = paidNoteAmount * 1000;

    const description = encodeJWT({
      pubkey: (selectedProfile || userKeys).pub,
      note_id: eventInitEx.id,
    });

    const res = await axios(
      `${process.env.NEXT_PUBLIC_YAKI_FUNDS_ADDR_CALLBACK}?amount=${sats}&comment=${encodeURIComponent(description)}`,
    );

    if (res.data.status === "ERROR") {
      setIsLoading(false);
      dispatch(
        setToast({
          type: 2,
          desc: t("AZ43zpG"),
        }),
      );
      return;
    }

    setInvoice(res.data.pr);

    const paid = await waitForPaidNote(eventInitEx.id);

    setInvoice("");

    if (!paid) {
      setIsLoading(false);
      dispatch(
        setToast({
          type: 2,
          desc: t("AZ43zpG"),
        }),
      );
      return;
    }

    dispatch(
      setToast({
        type: 1,
        desc: t("ACDUO1d"),
      }),
    );
    proceedToPublish(eventInitEx, relay, true);
  };

  const payWithPoints = async (eventInitEx, relay) => {
    try {
      await publishPaidNoteWithPoints({ note_id: eventInitEx.id });
      await refreshPointsBalance();
      proceedToPublish(eventInitEx, relay, true);
    } catch (err) {
      setIsLoading(false);
      if (handleAuthError(err)) return;
      dispatch(
        setToast({
          type: 2,
          desc: err?.response?.data?.message || t("AXNt63U"),
        }),
      );
    }
  };

  const publishAsPaid = async (content, tags_, relay, payMethod) => {
    try {
      if (!requireYakiConnection()) return;
      setIsLoading(true);

      let tags = structuredClone(tags_);
      let created_at = selectedScheduleDate || Math.floor(Date.now() / 1000);

      tags.push(["l", "FLASH NEWS"]);
      tags.push(["yaki_flash_news", encryptEventData(`${created_at}`)]);

      let eventInitEx = await InitEvent(
        1,
        content,
        tags,
        created_at,
        selectedProfile,
      );

      if (!eventInitEx) {
        setIsLoading(false);
        return;
      }

      if (!paidNoteAmount) {
        proceedToPublish(eventInitEx, relay);
        return;
      }

      if (payMethod === "points") {
        await payWithPoints(eventInitEx, relay);
      } else {
        await payWithLightning(eventInitEx, relay);
      }
    } catch (err) {
      setIsLoading(false);
      console.log(err);
      dispatch(
        setToast({
          type: 2,
          desc: t("AXNt63U"),
        }),
      );
    }
  };

  const handleAddImage = (data) => {
    handleInsertTextInPosition(data);
  };

  const handleAddWidget = (data) => {
    if (note)
      setNote(
        note +
        " " +
        `https://yakihonne.com/smart-widget-checker?naddr=${data} `,
      );
    if (!note)
      setNote(`https://yakihonne.com/smart-widget-checker?naddr=${data} `);
    setShowSmartWidgets(false);
  };

  const handleInsertTextInPosition = (keyword) => {
    let cursorPosition = 0;
    if (textareaRef.current) {
      cursorPosition = textareaRef.current.selectionStart;
    }
    const updatedText =
      note.slice(0, cursorPosition) +
      ` ${keyword}` +
      note.slice(cursorPosition);
    if (note) setNote(updatedText);
    else setNote(keyword);
    let timeout = setTimeout(() => {
      textareaRef.current.selectionStart = textareaRef.current.selectionEnd =
        cursorPosition + keyword.length + 1;
      textareaRef.current.focus();
      setTimeout(timeout);
    }, 0);
  };

  const handleKeyDown = useCallback(
    (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        publishNote();
      }
    },
    [publishNote],
  );

  const copyKey = (key) => {
    navigator.clipboard.writeText(key);
    dispatch(
      setToast({
        type: 1,
        desc: `${t("AS0m8W5")} 👏`,
      }),
    );
  };

  useEffect(() => {
    const handleOffClick = (e) => {
      e.stopPropagation();
      let swbrowser = document.getElementById("sw-browser");
      let datepicker = document.getElementById("date-picker");
      let pastedImg = document.getElementById("pasted-img");
      if (
        ref.current &&
        !ref.current.contains(e.target) &&
        !swbrowser?.contains(e.target) &&
        !datepicker?.contains(e.target) &&
        !pastedImg?.contains(e.target) &&
        !invoice
      ) {
        if (!note) {
          exit();
        } else {
          setShowWarningBox(true);
        }
      }
    };
    document.addEventListener("mousedown", handleOffClick);
    return () => {
      document.removeEventListener("mousedown", handleOffClick);
    };
  }, [ref, invoice, note]);

  const handleDiscard = (isSave) => {
    if (isSave) {
      exit();
    } else {
      if (!highlight) updateNoteDraft("root", "");
      exit();
    }
  };

  const handlePayInvoice = async () => {
    try {
      let res = await sendPayment(invoice);
      if (!res.status) {
        dispatch(
          setToast({
            type: 2,
            desc: t("AQzOW0J"),
          }),
        );
      }
    } catch (err) {
      console.log(err);
    }
  };

  return (
    <>
      {showWarningBox && (
        <Overlay exit={() => setShowWarningBox(false)} width={500}>
          <div
            className="box-pad-h box-pad-v fx-centered"

          >
            <div className="fx-centered fx-col">
              <h4>{linkedEvent ? t("AirKalq") : t("AGNjoi1")}</h4>
              <p className="gray-c p-centered box-pad-v-m">
                {t(linkedEvent ? "AwNtfnu" : "ATjCUcj")}
              </p>
              <div className="fit-container fx-centered">
                <div className="fx-centered">
                  <button
                    className="btn btn-gst-red"
                    onClick={() => handleDiscard(false)}
                  >
                    {t("AT7NTrQ")}
                  </button>
                  {!linkedEvent && !highlight && (
                    <button
                      className="btn btn-gst"
                      onClick={() => handleDiscard(true)}
                    >
                      {t("ACLAlFM")}
                    </button>
                  )}
                </div>
                <div>
                  <button
                    className="btn btn-normal"
                    onClick={() => setShowWarningBox(false)}
                  >
                    {t("AB4BSCe")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Overlay>
      )}
      {showSmartWidgets && (
        <BrowseSmartWidgetsV2
          exit={() => setShowSmartWidgets(false)}
          setWidget={handleAddWidget}
        />
      )}
      {invoice && (
        <Overlay exit={() => setInvoice("")} width={420}>
          <div
            className="fx-centered fx-col fit-container pos-relative  box-pad-h box-pad-v"
            style={{ gap: "1rem" }}
          >
            <div className="close" onClick={() => setInvoice("")}>
              <div></div>
            </div>
            <p className="gray-c">{t("AUCtylD")}</p>
            <div
              style={{
                width: "100%",
                backgroundColor: "white",
                borderRadius: "18px",
              }}
              className="fx-centered box-pad-h-m box-pad-v-m"
            >
              <QRCode
                style={{ width: "100%", aspectRatio: "1/1" }}
                size={340}
                value={invoice}
              />
            </div>
            <div
              className="fx-scattered if pointer dashed-onH fit-container "
              style={{ borderStyle: "dashed" }}
              onClick={() => copyKey(invoice)}
            >
              <p>{shortenKey(invoice)}</p>
              <Icon name="copy" size={24} />
            </div>
            {selectedWallet && (
              <>
                <p className="gray-c">{t("Ax46s4g")}</p>
                <div className="fx-centered fx-col fit-container ">
                  <LightningWalletsSelect
                    selectedWallet={selectedWallet}
                    setSelectedWallet={setSelectedWallet}
                    wallets={wallets}
                    setWallets={setWallets}
                    label={t("ARXDO1q")}
                  />
                  <button
                    className="btn btn-full btn-normal"
                    onClick={handlePayInvoice}
                    disabled={isSendingLoading}
                  >
                    {isSendingLoading ? (
                      <Spinner />
                    ) : (
                      t("AloNXcI", { amount: paidNoteAmount })
                    )}
                  </button>
                </div>
              </>
            )}
            <div className="fit-container fx-centered ">
              <p className="gray-c p-medium">{t("AoXe2Kx")}</p>
              <Spinner />
            </div>
          </div>
        </Overlay>
      )}
      {showDatePicker && (
        <DatePicker
          close={() => setShowDatePicker(false)}
          selected={selectedScheduleDate}
          onSelect={(data) => {
            setShowDatePicker(false);
            setSelectedScheduleDate(data);
          }}
        />
      )}
      <div
        ref={ref}
        onClick={(e) => {
          // Fields inside the composer (emoji and GIF search...) keep the cursor.
          if (e.target.closest?.("input, textarea, button, .emoji-picker")) return;
          textareaRef?.current?.focus();
        }}
      >
        <div
          className="fit-container fx-scattered fx-start-h fx-start-v box-pad-h box-pad-v"
          style={{ height: linkedEvent || highlight ? "55vh" : "45vh", paddingBottom: 0 }}
        >
          <div style={{ paddingTop: ".2rem" }}>
            <ProfilesPicker setSelectedProfile={setSelectedProfile} />
          </div>
          <div
            className="fit-container fx-scattered fx-col fx-wrap fit-height"
            style={{ maxWidth: "calc(100% - 36px)" }}
          >
            <div
              className="fit-container fx-scattered fx-col note-txtarea"
              style={{
                position: "relative",
                gap: 0,
              }}
            >
              <div
                className="fit-container fx-scattered fx-col fx-start-h fx-start-v"
                style={{
                  height:
                    (linkedEvent || highlight) && selectedTab === 0
                      ? `calc(100% - ${highlight ? 175 : 115}px)`
                      : "100%",
                }}
              >
                <div
                  className="fit-container fx-centered fx-start-h"
                  style={{ gap: "16px" }}
                >
                  <div className="fx-centered">
                    <SelectTabs
                      tabs={[t("AsXohpb"), t("Ao1TlO5")]}
                      selectedTab={selectedTab}
                      setSelectedTab={setSelectedTab}
                    />
                  </div>
                  {singleRelayToPublish && (
                    <div className="fx fx-centered fx-start-h">
                      <div
                        className="fx-centered  box-pad-h-m"
                        style={{ borderLeft: "1px solid var(--dim-gray)" }}
                      >
                        <div
                          className="fx-centered fx-col fx-start-v"
                          style={{ gap: "0px" }}
                        >
                          <p
                            className="gray-c p-medium p-one-line"
                            style={{ minWidth: "max-content" }}
                          >
                            {t("A0qEczF")}
                          </p>
                          <div className="fx-centered" style={{ gap: "3px" }}>
                            <RelayImage url={singleRelayToPublish} size={16} />
                            <span className="p-one-line">
                              {singleRelayToPublish.substring(0, 25)}
                              {singleRelayToPublish.length > 25 ? "..." : ""}
                            </span>
                          </div>
                        </div>
                        <Toggle
                          status={isProtected}
                          setStatus={setIsProtected}
                          small={true}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {selectedTab === 0 && (
                  <div
                    className="fit-container box-pad-h-s box-pad-v-s"
                    style={{
                      position: "relative",
                      height: "auto",
                      maxHeight: "100%",
                      minHeight: "45px",
                    }}
                  >
                    <textarea
                      type="text"
                      style={{
                        padding: 0,
                        maxHeight: "100%",
                        minHeight: "100%",
                        borderRadius: 0,
                        fontSize: "1.2rem",
                      }}
                      value={note}
                      className="ifs-full if if-no-border"
                      placeholder={highlight ? t("Am6cULd") : t("AGAXMQ3")}
                      ref={textareaRef}
                      onChange={handleChange}
                      onKeyDown={handleKeyDown}
                      autoFocus
                      dir="auto"
                    />
                    {showMentionSuggestions && (
                      <MentionSuggestions
                        mention={mention}
                        setSelectedMention={handleSelectingMention}
                      />
                    )}
                  </div>
                )}
                {selectedTab === 1 && !highlight && (
                  <NotePreview
                    content={note}
                    linkedEvent={linkedEvent}
                    viewPort={true}
                  />
                )}
                {selectedTab === 1 && highlight && (
                  <div
                    className="fit-container box-pad-h-m box-pad-v-m sc-s-18 bg-sp fx-centered fx-col fx-start-h fx-start-v"
                    style={{ maxHeight: "100%", overflow: "scroll" }}
                  >
                    <h5 className="gray-c">{t("Ao1TlO5")}</h5>
                    {note?.trim() && (
                      <div className="fit-container" dir="auto">
                        {getNoteTree(note, false, false, undefined, userKeys?.pub, false, null, emojiMap)}
                      </div>
                    )}
                    <HighlightCard highlight={{ ...highlight.preview, comment: note?.trim() || "" }} />
                  </div>
                )}
              </div>
              {linkedEvent && selectedTab === 0 && (
                <div className="fit-container">
                  <LinkRepEventPreview event={linkedEvent} />
                </div>
              )}
              {highlight && selectedTab === 0 && (
                <ScrollFade className="fit-container" maxHeight="170px">
                  <HighlightCard highlight={highlight.preview} />
                </ScrollFade>
              )}
            </div>
          </div>
        </div>
        {selectedScheduleDate && (
          <div
            className="fit-container fx-centered fx-start-h btn-text box-pad-h-m pointer"
            onClick={() => setShowDatePicker(true)}
          >
            <Icon name="calendar" />
            <p>
              {t("Al2pbNK")}{" "}
              {new Intl.DateTimeFormat("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
                hour12: true,
              }).format(selectedScheduleDate * 1000)}
            </p>
          </div>
        )}
        <div
          className="fit-container fx-centered fx-col box-pad-h box-pad-v-m"

        >
          <div className="fit-container fx-scattered fx-wrap">
            <div className="fx-centered" style={{ gap: "12px" }}>
              <UploadFile
                setImageURL={handleAddImage}
                setIsUploadsLoading={() => null}
                setImetas={(data) => setImetas((prev) => [...prev, ...data])}
              />
              <Emojis
                custom={true}
                setEmoji={(data) => handleInsertTextInPosition(data)}
              />
              <div style={{ position: "relative" }}>
                <div
                  className="p-small box-pad-v-s box-pad-h-s pointer fx-centered"
                  style={{
                    padding: ".09rem .125rem",
                    border: "2px solid var(--black)",
                    borderRadius: "6px",
                    backgroundColor: showGIFs ? "var(--black)" : "transparent",
                    color: showGIFs ? "var(--white)" : "",
                    opacity: ".5"
                  }}
                  onClick={() => {
                    setShowGIFs(!showGIFs);
                    setShowMentionSuggestions(false);
                  }}
                >
                  {t("A9IJuyo")}
                </div>
                {showGIFs && (
                  <Gifs
                    setGif={handleAddImage}
                    exit={() => setShowGIFs(false)}
                  />
                )}
              </div>
              <ActionTools
                setData={(data) => handleInsertTextInPosition(data)}
              />
              <div onClick={() => setShowDatePicker(true)}>
                <Icon v={2} opacity=".5" name={iconsNames.calendar} size={24} />
              </div>
              {!highlight && (
                <div className="fx-centered sc-s-18 bg-sp box-pad-h-s ">
                  <p
                    className="gray-c p-medium"
                    style={{ minWidth: "max-content" }}
                  >
                    {t("AfkY3WI")}
                  </p>
                  <Toggle status={isPaid} setStatus={setIsPaid} small={true} />
                </div>
              )}
            </div>
            <div className="fx-centered fx-wrap" style={{ gap: "8px" }}>
              <button
                className="btn btn-normal btn-small"
                onClick={() => publishNote()}
                disabled={isLoading}
              >
                {isLoading ? (
                  <Spinner />
                ) : isPaid ? (
                  paidNoteAmount ? t("A559jVY", { amount: paidNoteAmount }) : t("A559jVZ")
                ) : (
                  t("AT4tygn")
                )}
              </button>
              {isPaid && !!paidNoteAmount && !isPremiumPlan && isPointsEligible && (
                <button
                  className="btn btn-normal btn-small"
                  onClick={() => publishNote("points")}
                  disabled={isLoading}
                >
                  {isLoading ? <Spinner /> : t("Apts013", { amount: pointsCost })}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
