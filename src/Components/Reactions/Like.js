import React, { useEffect, useRef, useState } from "react";
import { setToPublish } from "@/Store/Slides/Publishers";
import { useDispatch, useSelector } from "react-redux";
import { getEventStatAfterEOSE, InitEvent } from "@/Helpers/Controlers";
import { saveEventStats } from "@/Helpers/DB";
import { ndkInstance } from "@/Helpers/NDKInstance";
import LoginSignup from "@/Components/LoginSignup";
import dynamic from "next/dynamic";
import EmojiImg from "@/Components/EmojiImg";

const EmojiPicker = dynamic(
  () => import("@/Components/EmojiPickerWithCustom"),
  { ssr: false },
);
import { useTheme } from "next-themes";
import { getCustomSettings } from "@/Helpers/ClientHelpers";
import { getEmojiTag } from "@/Helpers/EmojiTags";
import Icon from "@/Components/Icon";
import { iconsNames } from "@/Content/IconV2URL";
import NumberShrink from "../NumberShrink";
import Spinner from "../Spinner";
import useFlipPosition from "@/Hooks/useFlipPosition";

export default function Like({ isLiked, event, actions, tagKind = "e", total }) {
  const dispatch = useDispatch();
  const userKeys = useSelector((state) => state.userKeys);
  const [isLoading, setIsLoading] = useState(false);
  const [eventID, setEventID] = useState(false);
  const [isLogin, setIsLogin] = useState(false);

  // const isDarkMode = useSelector((state) => state.isDarkMode);
  const { resolvedTheme } = useTheme();
  const isDarkMode = ["dark", "gray", "system"].includes(resolvedTheme);
  const [showEmoji, setShowEmoji] = useState(false);
  const optionsRef = useRef(null);
  const pickerRef = useRef(null);
  // Flip below the trigger when there is no room above (issue #127).
  const { flip, shiftX, shiftY } = useFlipPosition(pickerRef, showEmoji, 350);

  useEffect(() => {
    const handleOffClick = (e) => {
      e.stopPropagation();
      if (optionsRef.current && !optionsRef.current.contains(e.target))
        setShowEmoji(false);
    };
    document.addEventListener("mousedown", handleOffClick);
    return () => {
      document.removeEventListener("mousedown", handleOffClick);
    };
  }, [optionsRef]);

  useEffect(() => {
    const updateDb = async () => {
      let subscription = ndkInstance.subscribe([{ ids: [eventID] }], {
        groupable: false,
        // skipVerification: true,
        // skipValidation: true,
      });
      subscription.on("event", (event_) => {
        let stats = getEventStatAfterEOSE(event_, "likes", actions, undefined);
        saveEventStats(event.aTag || event.id, stats);
        subscription.stop();
        setEventID(false);
      });
    };
    if (eventID) updateDb();
  }, [eventID]);

  const reactToNote = async (emoji, customEmoji = null) => {
    // e.stopPropagation();
    setShowEmoji(false);
    if (isLoading) return;
    try {
      if (!userKeys) {
        setIsLogin(true);
        return false;
      }
      if (isLiked) {
        setIsLoading(true);
        let content = "This reaction will be deleted!";
        let tags = [["e", isLiked.id]];
        let eventInitEx = await InitEvent(5, content, tags);
        if (!eventInitEx) {
          setIsLoading(false);
          return;
        }
        dispatch(
          setToPublish({
            eventInitEx,
            allRelays: [],
            toRemoveFromCache: {
              kind: "likes",
              eventId: event.aTag || event.id,
            },
          }),
        );
        setEventID(false);
        setIsLoading(false);
        return false;
      }

      setIsLoading(true);
      let content = emoji;
      let tags = [
        [tagKind, event.aTag || event.id],
        ["p", event.pubkey],
        ...(customEmoji ? [getEmojiTag(customEmoji)] : []),
      ];
      let eventInitEx = await InitEvent(7, content, tags);
      if (!eventInitEx) {
        setIsLoading(false);
        return;
      }
      dispatch(
        setToPublish({
          eventInitEx,
          allRelays: [],
        }),
      );

      setIsLoading(false);
      setEventID(eventInitEx.id);
    } catch (err) {
      console.log(err);
      setIsLoading(false);
    }
  };

  const handleDefault = (action = "one") => {
    const settings = getCustomSettings();
    const defaultReaction = settings.defaultReaction || "+";
    const oneTapReaction = settings.oneTapReaction || false;
    if (action === "one") {
      if (oneTapReaction) {
        reactToNote(defaultReaction);
      }
      if (!oneTapReaction) {
        setShowEmoji(!showEmoji);
      }
      return;
    }
    if (action === "double") {
      if (oneTapReaction) {
        setShowEmoji(!showEmoji);
      }
      if (!oneTapReaction) {
        reactToNote(defaultReaction);
      }
      return;
    }
  };

  const clickTimeout = useRef(null);

  const handleClick = () => {
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
    }
    clickTimeout.current = setTimeout(() => {
      if (!isLiked) {
        handleDefault("one");
      } else {
        reactToNote(undefined);
      }
      clickTimeout.current = null;
    }, 0); // wait to see if double click occurs
  };

  const handleDoubleClick = () => {
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current); // cancel single click
      clickTimeout.current = null;
    }
    if (!isLiked) {
      handleDefault("double");
    } else {
      reactToNote(undefined);
    }
  };

  return (
    <>
      {isLogin && <LoginSignup exit={() => setIsLogin(false)} />}
      <div
        style={{ position: "relative" }}
        className="pointer"
        ref={optionsRef}
      >
        <div
          className="fx-centered pointer"
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
        >
          {isLoading &&
            <Spinner />
          }
          {!isLoading &&
            <>
              {!isLiked && <Icon name={iconsNames.heart_01} size={20} opacity={0.4} v={2} />}
              {isLiked && <EmojiImg content={isLiked?.content} />}
            </>
          }
          <span className={`p-medium ${isLiked ? "orange-c" : "opacity-4"}`}>
            <NumberShrink value={total} />
          </span>
        </div>
        {showEmoji && (
          <div
            ref={pickerRef}
            className={"drop-down-r"}
            style={{
              position: "absolute",
              ...(flip
                ? { top: "calc(100% + 5px)", bottom: "auto" }
                : { bottom: "calc(100% + 5px)" }),
              ...(shiftX || shiftY
                ? { transform: `translate(${shiftX}px, ${shiftY}px)` }
                : {}),
              zIndex: 102,
            }}
          >
            <EmojiPicker
              theme={isDarkMode ? "dark" : "light"}
              suggestedEmojisMode="recent"
              height={350}
              onSelect={reactToNote}
            />
          </div>
        )}
      </div>
    </>
  );
}
