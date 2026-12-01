import React, { useEffect, useMemo, useRef, useState } from "react";
import HighlightCard, { HighlightTag } from "@/Components/HighlightCard";
import HighlightSelectionPopup from "@/Components/HighlightSelectionPopup";
import ArrowUp from "@/Components/ArrowUp";
import UserProfilePic from "@/Components/UserProfilePic";
import Date_ from "@/Components/Date_";
import StatusCloud from "@/Components/UserStatus/StatusCloud";
import Spinner from "@/Components/Spinner";
import { useDispatch, useSelector } from "react-redux";
import { setToast } from "@/Store/Slides/Publishers";
import { getSubData, translate } from "@/Helpers/Controlers";
import useNoteStats from "@/Hooks/useNoteStats";
import CommentsSection from "@/Components/CommentsSection";
import HistorySection from "@/Components/HistorySection";
import { useTranslation } from "react-i18next";
import {
  getNoteTree,
  getParsedNote,
} from "@/Helpers/ClientHelpers";
import PagePlaceholder from "@/Components/PagePlaceholder";
import PremiumContentGate from "@/Components/PremiumContentGate";
import { isLockedPremiumEvent } from "@/Helpers/ClientHelpers";
import { useIsSubscribedToCreator } from "@/Hooks/useSubscriberSubscriptions";
import ZapAd from "@/Components/ZapAd";
import EventOptions from "@/Components/ElementOptions/EventOptions";
import Link from "next/link";
import useIsMute from "@/Hooks/useIsMute";
import useUserProfile from "@/Hooks/useUsersProfile";
import PostReaction from "@/Components/PostReaction";
import Backbar from "@/Components/Backbar";
import { getContentTranslationConfig, straightUp } from "@/Helpers/Helpers";
import ShowUsersList from "@/Components/ShowUsersList";
import { customHistory } from "@/Helpers/History";
import { getEmojiMap } from "@/Helpers/EmojiTags";
import { nip19 } from "nostr-tools";
import { saveUsers } from "@/Helpers/DB";
import Icon from "@/Components/Icon";
import Badge from "@/Helpers/Badge";
import EventStats from "@/Components/EventStats";
import PaidNoteInfoOverlay from "@/Components/PaidNoteInfoOverlay";
import useQuotaGuard from "@/Hooks/useQuotaGuard";

export default function Note({ event, nevent }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { handleTranslateError } = useQuotaGuard();
  const userKeys = useSelector((state) => state.userKeys);
  const [showHistory, setShowHistory] = useState(false);
  const [isLoading, setIsLoading] = useState(event ? false : true);
  const [usersList, setUsersList] = useState(false);
  const [isNoteTranslating, setIsNoteTranslating] = useState("");
  const [translatedNote, setTranslatedNote] = useState("");
  const [showTranslation, setShowTranslation] = useState(false);
  const [openComment, setOpenComment] = useState(false);
  const [note, setNote] = useState(getParsedNote(event));
  const [lockedPremiumPubkey, setLockedPremiumPubkey] = useState(() =>
    isLockedPremiumEvent(event) ? event.pubkey : null,
  );
  const { isMuted: isMutedPubkey, muteUnmute: muteUnmutePubkey } = useIsMute(
    note?.pubkey,
  );
  const customService = getContentTranslationConfig();
  const isSubscribedToAuthor = useIsSubscribedToCreator(lockedPremiumPubkey);
  const [showPaidNoteInfo, setShowPaidNoteInfo] = useState(false);
  const { userProfile, isNip05Verified, proUser } = useUserProfile(note?.pubkey);
  const { postActions } = useNoteStats(note?.id, note?.pubkey);
  const noteBodyRef = useRef(null);
  const relayHints = useMemo(() => {
    try {
      const decoded = nip19.decode(nevent);
      return Array.isArray(decoded?.data?.relays) ? decoded.data.relays : [];
    } catch (err) {
      return [];
    }
  }, [nevent]);
  const unsupportedKind = useMemo(() => {
    return ![1, 1111, 9802].includes(note?.kind);
  }, [note]);
  useEffect(() => {
    const fetchNote = async () => {
      setIsLoading(true);
      let id = nip19.decode(nevent)?.data.id || nip19.decode(nevent)?.data;
      let relays = nip19.decode(nevent)?.data.relays || [];
      const res = await getSubData([{ ids: [id] }], 2000, relays, undefined, 1, undefined, "ONLY_RELAY");
      if (res.data.length === 0) {
        setIsLoading(false);
        return;
      }
      let rawNote = res.data[0];
      let parsedNote = getParsedNote(rawNote);
      if (!parsedNote) {
        if (isLockedPremiumEvent(rawNote)) {
          setLockedPremiumPubkey(rawNote.pubkey);
          saveUsers([rawNote.pubkey]);
        }
        setIsLoading(false);
        return;
      }
      setNote(parsedNote);
      saveUsers([parsedNote.pubkey]);
      setIsLoading(false);
    };
    if (!event) fetchNote();
    if (event && customService?.autoTranslate) {
      translateNote();
    }
    straightUp();
    if (event?.pubkey) {
      saveUsers([event?.pubkey]);
    }
  }, [event]);

  const translateNote = async () => {
    if (!userKeys) {
      dispatch(
        setToast({
          type: 3,
          desc: t("ALtr4nL"),
        }),
      );
      return;
    }
    setIsNoteTranslating(true);
    if (translatedNote) {
      setShowTranslation(true);
      setIsNoteTranslating(false);
      return;
    }
    try {
      let res = await translate(
        note.kind === 9802 ? note.highlight?.comment : note.content,
      );
      if (res.status !== 200) {
        handleTranslateError(res);
      }
      if (res.status === 200) {
        let noteTree = getNoteTree(
          res.res,
          undefined,
          undefined,
          undefined,
          note.pubkey,
          undefined,
          undefined,
          getEmojiMap(note.tags),
        );
        setTranslatedNote(noteTree);
        setShowTranslation(true);
      }
      setIsNoteTranslating(false);
    } catch (err) {
      setShowTranslation(false);
      setIsNoteTranslating(false);
      dispatch(
        setToast({
          type: 2,
          desc: t("AZ5VQXL"),
        }),
      );
    }
  };
  if ([21, 22].includes(event?.kind)) {
    return customHistory("/video/" + nevent);
  }
  if ([20].includes(event?.kind)) {
    return customHistory("/image/" + nevent);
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

  if (
    !note &&
    !isLoading &&
    lockedPremiumPubkey &&
    userKeys?.pub !== lockedPremiumPubkey &&
    !isSubscribedToAuthor
  )
    return <PremiumContentGate pubkey={lockedPremiumPubkey} />;

  if (!note && !isLoading)
    return (
      <div
        className="fit-container fx-centered fx-col"
        style={{ height: "100vh" }}
      >
        <h4>{t("AAbA1Xn")}</h4>
        <p className="gray-c p-centered">{t("Agge1Vg")}</p>
        <Link href="/">
          <button className="btn btn-normal btn-small">{t("AWroZQj")}</button>
        </Link>
      </div>
    );
  if (![1, 1111, 9802].includes(note?.kind))
    return customHistory(
      "/unsupported/" + nip19.neventEncode({ id: event?.id }),
    );
  return (
    <div>
      <ArrowUp />
      {usersList && (
        <ShowUsersList
          exit={() => setUsersList(false)}
          title={usersList.title}
          list={usersList.list}
          extras={usersList.extras}
          extrasType={usersList.extrasType}
        />
      )}
      {!isMutedPubkey && (
        <div
          className="fx-centered fit-container fx-col fx-start-h"
          style={{ gap: 0 }}
        >
          {note && (
            <div className="main-middle">
              <Backbar />
              {note && !note.isRoot && (
                <>
                  <div
                    className="bg-dropdown box-marg-s fx-centered pointer sticky"
                    style={{ top: "calc(var(--nav-offset, 84px) + 10px)", width: "max-content" }}
                    onClick={() => setShowHistory(!showHistory)}
                  >
                    <div className="fx-centered box-pad-h-m" style={{ maxHeight: "0px" }}>
                      <p className="gray-c">
                        {showHistory && t("ApSnq9V")}
                        {!showHistory && t("AUScjxu")}
                      </p>
                      <Icon name="arrow" size={12} transform={showHistory ? "rotate(180deg)" : ""} />
                    </div>
                  </div>
                  <HistorySection
                    id={note.rootData[1]}
                    tagKind={note.rootData[0]}
                    isRoot={!note.isReply}
                    targetedEventID={note.id}
                    showHistory={showHistory}
                  />
                </>
              )}
              <div
                className="fit-container fx-centered fx-col fx-start-v"
                style={{ paddingBottom: "3rem", gap: 0 }}
              >
                <div className="fit-container fx-scattered fx-start-v">
                  <div className="fx-centered fit-container fx-start-h box-pad-h-m box-marg-s status-cloud-host">
                    <span className="status-cloud-anchor">
                      <UserProfilePic
                        img={userProfile.picture}
                        size={64}
                        mainAccountUser={false}
                        user_id={note.pubkey}
                        metadata={userProfile}
                      />
                      <StatusCloud pubkey={note.pubkey} />
                    </span>
                    <div className="box-pad-h-m fx-centered fx-col fx-start-v">
                      <div className="fx-centered">
                        <h4>{userProfile.display_name || userProfile.name}</h4>
                        {isNip05Verified && (
                          <Icon name="checkmark-c1" size={24} isColored />
                        )}
                        {proUser.isProUser && <Badge data={proUser} size={24} />}
                      </div>
                      <div className="fx-centered">
                        {note.isPremium &&
                          <div className="fx-centered" style={{ fontSize: "12px", lineHeight: 0, backgroundColor: "#ffed4b5c", borderRadius: "10px", height: "20px", padding: "0 8px", minWidth: "max-content" }}>
                            {t("AW299l2")}
                          </div>
                        }
                        <p className="gray-c">
                          <Date_
                            toConvert={new Date(note.created_at * 1000)}
                            time={true}
                          />
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="fx-centered">
                    {note.kind === 9802 && <HighlightTag />}
                    {note.isPaidNote && (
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
                    {!isNoteTranslating && (note.kind !== 9802 || note.highlight?.comment) && <Icon name="translate" onClick={translateNote} opacity={!isNoteTranslating && !showTranslation ? ".5" : "1"} size={20} />}
                    {isNoteTranslating && <Spinner />}
                    <EventOptions
                      event={note}
                      component={"notes"}
                      refreshAfterDeletion={() =>
                        customHistory(
                          `/profile/${nip19.nprofileEncode({ pubkey: event.pubkey })}`,
                        )
                      }
                    />
                  </div>
                </div>
                {(note.kind !== 9802 || note.highlight?.comment) && (
                  <div className="fit-container box-pad-h-m" dir="auto" ref={noteBodyRef}>
                    {showTranslation ? translatedNote : note.note_tree}
                  </div>
                )}
                {note.kind !== 9802 && (
                  <HighlightSelectionPopup
                    containerRef={noteBodyRef}
                    sourceEvent={note}
                  />
                )}
                {note.kind === 9802 && note.highlight && (
                  <div className="fit-container box-pad-h-m">
                    <HighlightCard highlight={note.highlight} />
                  </div>
                )}
                {postActions?.zaps?.zaps?.length > 0 && (
                  <div className="fit-container box-pad-h-m">
                    <ZapAd
                      zappers={postActions.zaps.zaps}
                      onClick={() =>
                        setUsersList({
                          title: t("AVDZ5cJ"),
                          list: postActions.zaps.zaps.map(
                            (item) => item.pubkey,
                          ),
                          extras: postActions.zaps.zaps,
                        })
                      }
                    />
                  </div>
                )}
                <div className="fit-container fx-scattered box-pad-h-m box-pad-v-m">
                  <PostReaction
                    event={note}
                    setOpenComment={setOpenComment}
                    openComment={openComment}
                    postActions={postActions}
                    userProfile={userProfile}
                  />
                  <div className="fx-centered">
                    <EventStats postActions={postActions} seenOn={note.seenOn?.length ? note.seenOn : relayHints} />
                  </div>
                </div>
                <MutedThreadWarning event={note} />
                <CommentsSection
                  tagKind={note.rootData ? note.rootData[0] : "e"}
                  noteTags={note.tags}
                  id={note.id}
                  eventPubkey={note.pubkey}
                  nEvent={note.nEvent}
                  postActions={postActions}
                  author={userProfile}
                  rootData={note.rootData}
                  parentKind={note.kind}
                  relays={relayHints}
                  leaveComment={openComment}
                />
              </div>
            </div>
          )}
          {!note && !unsupportedKind && (
            <div
              className="fit-container fx-centered fx-col"
              style={{ height: "100vh" }}
            >
              <h4>{t("AAbA1Xn")}</h4>
              <p className="gray-c p-centered">{t("Agge1Vg")}</p>
              <Link href="/">
                <button className="btn btn-normal btn-small">
                  {t("AWroZQj")}
                </button>
              </Link>
            </div>
          )}
          {unsupportedKind && <PagePlaceholder page={"unsupported"} />}
        </div>
      )}
      {isMutedPubkey && (
        <PagePlaceholder page={"muted-user"} onClick={muteUnmutePubkey} />
      )}
    </div>
  );
}

const MutedThreadWarning = ({ event }) => {
  const { t } = useTranslation();
  const { isMuted: isMutedId } = useIsMute(event?.id, "e");
  const { isMuted: isMutedComment } = useIsMute(event?.isComment, "e");
  const { isMuted: isMutedRoot } = useIsMute(
    event.rootData ? event.rootData[1] : false,
    "e",
  );
  if (!(isMutedId || isMutedComment || isMutedRoot)) return null;
  return (
    <div
      className="fit-container fx-scattered box-pad-h box-pad-v-m box-marg-s"
      style={{
        borderBottom: "1px solid var(--very-dim-gray)",
        borderTop: "1px solid var(--very-dim-gray)",
      }}
    >
      <div className="fx-centered">
        <Icon name="mute" size={24} isColored />
        {isMutedId && <p className="red-c">{t("AYDVAzA")}</p>}
        {!isMutedId && (isMutedComment || isMutedRoot) && (
          <p className="red-c">{t("AjbaFuf")}</p>
        )}
      </div>
    </div>
  );
};
