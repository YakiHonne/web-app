import React, {
  useEffect,
  useState,
  useReducer,
  Fragment,
  useMemo,
  useRef,
} from "react";
import { useSelector } from "react-redux";
import { filterContent, getBackupWOTList } from "@/Helpers/Encryptions";
import { getParsedNote, getRepostedId } from "@/Helpers/ClientHelpers";
import ArrowUp from "@/Components/ArrowUp";
import KindSix from "@/Components/KindSix";
import { saveUsers } from "@/Helpers/DB";
import { getDefaultFilter, getSubData } from "@/Helpers/Controlers";
import HomeCarouselContentSuggestions from "@/Components/HomeCarouselContentSuggestions";
import InterestSuggestionsCards from "@/Components/SuggestionsCards/InterestSuggestionsCards";
import { straightUp } from "@/Helpers/Helpers";
import Spinner from "@/Components/Spinner";
import KindOne from "@/Components/KindOne";
import { useTranslation } from "react-i18next";
import bannedList from "@/Content/BannedList";
import { getKeys } from "@/Helpers/ClientHelpers";
import SuggestionsCards from "@/Components/SuggestionsCards/SuggestionsCards";
import ContentSourceAndFilter from "@/Components/ContentSourceAndFilter";
import RecentPosts from "@/Components/RecentPosts";
import { getNDKInstance } from "@/Helpers/utils/ndkInstancesCache";
import PostNotePortal from "@/Components/PostNotePortal";
import { Virtuoso } from "react-virtuoso";
import Icon from "@/Components/Icon";
import usePaidNotes from "@/Hooks/usePaidNotes";
import usePaidNoteCost from "@/Hooks/usePaidNoteCost";
import PaidNoteAd from "@/Components/PaidNoteAd";

const SUGGESTED_TAGS_VALUE = "_sggtedtags_";

const getContentFromValue = (contentSource) => {
  if (contentSource.group === "cf") return contentSource.value;
  if (contentSource.group === "pf") return contentSource.value;
  if (contentSource.group === "mf") return "dvms";
  if (["af", "rsf"].includes(contentSource.group)) return "algo";
};

const REPOST_KINDS = [6, 16];
const FOLLOWINGS_FEEDS = ["recent", "recent_with_replies", "highlights"];

const notesReducer = (notes, action) => {
  switch (action.type) {
    case "empty-recent": {
      return [];
    }
    case "remove-events": {
      return [];
    }
    default: {
      let tempArr = [...notes, ...action.note];
      let sortedNotes = tempArr
        .sort((note_1, note_2) => note_2.created_at - note_1.created_at)
        .filter((note, index, tempArr) => {
          if (
            tempArr.findIndex(
              (_) =>
                _.id === note.id ||
                (REPOST_KINDS.includes(note.kind) &&
                  getRepostedId(note) &&
                  (getRepostedId(note) === _.id ||
                    getRepostedId(note) === getRepostedId(_))) ||
                (REPOST_KINDS.includes(_.kind) &&
                  getRepostedId(_) &&
                  (getRepostedId(_) === note.id ||
                    getRepostedId(_) === getRepostedId(note))),
            ) === index
          )
            return note;
        });

      return sortedNotes;
    }
  }
};

export default function Home() {
  const [selectedFilter, setSelectedFilter] = useState(getDefaultFilter(2));
  const [selectedCategory, setSelectedCategory] = useState(false);

  return (
    <>
      <div>
        <ArrowUp />
        <div className="fit-container fx-centered fx-start-h fx-start-v">
          <div
            className="fit-container fx-centered fx-start-v fx-start-h"
            style={{ gap: 0 }}
          >
            <div
              style={{ gap: 0 }}
              className={`fx-centered  fx-wrap fit-container`}
            >
              <ContentSourceAndFilter
                selectedCategory={selectedCategory}
                setSelectedCategory={setSelectedCategory}
                selectedFilter={selectedFilter}
                setSelectedFilter={setSelectedFilter}
                type={2}
              />
              <div style={{ height: "75px" }} className="fit-container"></div>
              <HomeCarouselContentSuggestions />
              <div className="main-middle box-pad-h-m">
                {/* <PostNotePortal
                  protectedRelay={
                    selectedCategory.group === "af"
                      ? selectedCategory.value
                      : false
                  }
                /> */}
                {selectedCategory !== SUGGESTED_TAGS_VALUE && (
                  <HomeFeed
                    selectedCategory={selectedCategory}
                    selectedFilter={selectedFilter}
                  />
                )}
                {selectedCategory === SUGGESTED_TAGS_VALUE && (
                  <InterestSuggestionsCards
                    list={[]}
                    update={true}
                    addItemToList={() => null}
                    expand={true}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
const HomeFeed = ({ selectedCategory, selectedFilter }) => {
  const { t } = useTranslation();
  const { userMutedList } = useSelector((state) => state.userMutedList);
  const isUserFollowingsLoaded = useSelector(
    (state) => state.isUserFollowingsLoaded,
  );
  const userFollowings = useSelector((state) => state.userFollowings);
  const userKeys = useSelector((state) => state.userKeys);
  const [notes, dispatchNotes] = useReducer(notesReducer, []);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(true);
  const [notesContentFrom, setNotesContentFrom] = useState(
    getContentFromValue(selectedCategory),
  );
  const [selectedCategoryValue, setSelectedCategoryValue] = useState(
    selectedCategory.value,
  );
  const [notesLastEventTime, setNotesLastEventTime] = useState(undefined);
  const [rerenderTimestamp, setRerenderTimestamp] = useState(undefined);
  const [subFilter, setSubfilter] = useState({ filter: [], relays: [] });
  const since = useMemo(
    () => (notes.length > 0 ? notes[0].created_at + 1 : undefined),
    [notes],
  );
  const virtuosoRef = useRef(null);
  const { paidNotes, fetchIfStale: fetchPaidNotesIfStale } = usePaidNotes();
  const { isPremiumPlan, isBasicPlan } = usePaidNoteCost();
  const paidNoteAdGap = isBasicPlan ? 15 : 7;
  const showPaidNoteAds =
    !isPremiumPlan && notesContentFrom !== "paid" && paidNotes.length > 0;
  useEffect(() => {
    fetchPaidNotesIfStale();
  }, [fetchPaidNotesIfStale]);
  useEffect(() => {
    let contentFromValue = getContentFromValue(selectedCategory);
    if (selectedCategoryValue !== selectedCategory.value) {
      straightUp();
      dispatchNotes({ type: "remove-events" });
      setNotesContentFrom(contentFromValue);
      setSelectedCategoryValue(selectedCategory.value);
      setNotesLastEventTime(undefined);
    }
  }, [selectedCategory]);

  useEffect(() => {
    straightUp();
    dispatchNotes({ type: "remove-events" });
    setNotesLastEventTime(undefined);
  }, [selectedFilter]);

  useEffect(() => {
    straightUp();
    dispatchNotes({ type: "remove-events" });
    setNotesLastEventTime(undefined);
    if (notesLastEventTime === undefined) setRerenderTimestamp(Date.now());
  }, [userKeys]);

  const getNotesFilter = async () => {
    let filter;
    let until =
      selectedFilter.to && notesLastEventTime
        ? Math.min(selectedFilter.to, notesLastEventTime)
        : selectedFilter.to
          ? selectedFilter.to
          : notesLastEventTime;
    let towDaysPeriod = (2 * 24 * 60 * 60 * 1000) / 1000;
    let twoDaysPrior = Math.floor(
      (Date.now() - 2 * 24 * 60 * 60 * 1000) / 1000,
    );
    twoDaysPrior = notesLastEventTime
      ? notesLastEventTime - towDaysPeriod
      : notesLastEventTime;
    let since =
      selectedFilter.from ||
      (["paid", "widgets"].includes(notesContentFrom)
        ? undefined
        : twoDaysPrior);

    let userKeys = getKeys();
    let tempUserFollowings = Array.isArray(userFollowings)
      ? Array.from(userFollowings)
      : [];
    if (userKeys) {
      tempUserFollowings.push(userKeys.pub);
    }
    if (FOLLOWINGS_FEEDS.includes(notesContentFrom)) {
      if (tempUserFollowings.length === 0) {
        tempUserFollowings = [
          ...tempUserFollowings,
          process.env.NEXT_PUBLIC_YAKI_PUBKEY,
        ];
      }
      let authors =
        selectedFilter.posted_by?.length > 0
          ? selectedFilter.posted_by
          : tempUserFollowings.length < 5
            ? [...tempUserFollowings, ...getBackupWOTList()]
            : tempUserFollowings;
      let recentKinds =
        notesContentFrom === "highlights"
          ? [9802]
          : notesContentFrom === "recent_with_replies"
            ? [1, 6, 16, 1111, 9802]
            : [1, 6, 16, 9802];
      filter = [{ authors, kinds: recentKinds, until, since, limit: 100 }];
      return {
        filter,
      };
    }
    if (notesContentFrom === "widgets") {
      filter = [
        {
          kinds: [1],
          "#l": ["smart-widget"],
          limit: 100,
          authors:
            selectedFilter.posted_by?.length > 0
              ? selectedFilter.posted_by
              : undefined,
          until,
          since,
        },
      ];
      return {
        filter,
      };
    }
    if (notesContentFrom === "paid") {
      filter = [
        {
          kinds: [1],
          "#l": ["FLASH NEWS"],
          limit: 100,
          authors:
            selectedFilter.posted_by?.length > 0
              ? selectedFilter.posted_by
              : undefined,
          until,
          since,
        },
      ];
      return {
        filter,
      };
    }

    let authors =
      selectedCategory.group === "pf" ? selectedCategory.pTags : undefined;
    if (selectedFilter.posted_by?.length > 0)
      authors = selectedFilter.posted_by;
    return {
      filter: [
        {
          kinds: [1, 6],
          limit: 100,
          authors,
          until,
          since,
        },
      ],
    };
  };

  useEffect(() => {
    const contentFromRelays = async () => {
      setIsLoading(true);
      setIsConnected(true);
      let eventsPubkeys = [];
      let events = [];
      let fallBackEvents = [];
      let { filter } = await getNotesFilter();
      let ndk =
        selectedCategory.group === "af"
          ? await getNDKInstance(selectedCategory.value)
          : selectedCategory.group === "rsf"
            ? await getNDKInstance(
              selectedCategory.value,
              selectedCategory.relays,
              true,
            )
            : undefined;
      if (ndk === false) {
        setIsConnected(false);
        setIsLoading(false);
        return;
      }
      let algoRelay = [];
      if (selectedCategory.group === "af")
        algoRelay.push(selectedCategory.value);
      if (selectedCategory.group === "rsf") algoRelay = selectedCategory.relays;
      if (selectedCategory.group === "cf" && notesContentFrom === "trending")
        algoRelay = [
          "wss://pyramid.fiatjaf.com/popular",
          "wss://pyramid.fiatjaf.com/uppermost",
          "wss://spatia-arcana.com/lux",
          "wss://antiprimal.net/hot",
        ];
      const data = await getSubData(filter, 250, algoRelay, ndk);
      setSubfilter({ filter, relays: algoRelay, ndk });
      events = data.data
        .splice(0, 200)
        .map((event) => {
          eventsPubkeys.push(event.pubkey);
          let event_ = getParsedNote(event, true);
          if (event_) fallBackEvents.push(event_);
          if (event_) {
            if (
              notesContentFrom !== "recent_with_replies" &&
              algoRelay.length === 0
            ) {
              if (!event_.isComment) {
                if (event_.relatedEvent?.pubkey) {
                  eventsPubkeys.push(event_.relatedEvent.pubkey);
                }
                return event_;
              }
            } else {
              if (event_.relatedEvent?.pubkey) {
                eventsPubkeys.push(event_.relatedEvent.pubkey);
              }
              return event_;
            }
          }
        })
        .filter((_) => _);

      let tempEvents =
        events.length > 0 ? Array.from(events) : Array.from(fallBackEvents);
      tempEvents = filterContent(selectedFilter, tempEvents);
      dispatchNotes({ type: notesContentFrom, note: tempEvents });
      saveUsers(eventsPubkeys);
      if (tempEvents.length === 0) setIsLoading(false);
    };
    if (
      notesContentFrom &&
      ["cf", "af", "rsf", "pf"].includes(selectedCategory?.group)
    ) {
      if (
        (FOLLOWINGS_FEEDS.includes(notesContentFrom) &&
          isUserFollowingsLoaded) ||
        !FOLLOWINGS_FEEDS.includes(notesContentFrom)
      )
        contentFromRelays();
    }
  }, [
    notesLastEventTime,
    selectedCategoryValue,
    rerenderTimestamp,
    selectedFilter,
    isUserFollowingsLoaded,
  ]);

  const handleRecentPostsClick = (notes) => {
    dispatchNotes({ type: notesContentFrom, note: notes });
    virtuosoRef.current?.scrollToIndex({
      top: 32,
      align: "start",
      behavior: "instant",
    });
  };
  return (
    <>
      {!["mf"].includes(selectedCategory?.group) && (
        <RecentPosts
          filter={subFilter}
          contentFrom={notesContentFrom}
          selectedFilter={selectedFilter}
          since={since}
          onClick={handleRecentPostsClick}
        />
      )}
      {FOLLOWINGS_FEEDS.includes(notesContentFrom) &&
        userFollowings &&
        userFollowings?.length < 5 &&
        isUserFollowingsLoaded &&
        notes?.length > 0 && (
          <div className="fit-container box-pad-h box-pad-v-m sc-s">
            <div className="fit-container fx-centered fx-start-h fx-start-v ">
              <div>
                <Icon name="eye-opened" size={24} />
              </div>
              <div>
                <p>{t("AZKoEWL")}</p>
                <p className="gray-c">{t("AstvJYT")}</p>
              </div>
            </div>
          </div>
        )}
      {!selectedFilter.default &&
        notes?.length === 0 &&
        !isLoading &&
        isConnected && (
          <div
            className="fit-container fx-centered fx-col"
            style={{ height: "40vh" }}
          >
            <Icon name="yaki-logomark" size={48} />
            <h4>{t("A5BPCrj")}</h4>
            <p className="p-centered gray-c" style={{ maxWidth: "330px" }}>
              {t("AgEkYer")}
            </p>
          </div>
        )}
      {selectedFilter.default &&
        notes?.length === 0 &&
        !isLoading &&
        isConnected && (
          <div
            className="fit-container fx-centered fx-col"
            style={{ height: "40vh" }}
          >
            <Icon name="yaki-logomark" size={48} />
            <h4>{t("A5BPCrj")}</h4>
            <p className="p-centered gray-c" style={{ maxWidth: "330px" }}>
              {t("ASpI7pT")}
            </p>
          </div>
        )}
      {notes?.length === 0 && !isLoading && !isConnected && (
        <div
          className="fit-container fx-centered fx-col"
          style={{ height: "40vh" }}
        >
          <Icon name="link" size={48} />
          <h4>{t("AZ826Ej")}</h4>
          <p className="p-centered gray-c" style={{ maxWidth: "330px" }}>
            {t("A5ebGh9")}
          </p>
        </div>
      )}

      {notesContentFrom && notes.length > 0 && (
        <Virtuoso
          ref={virtuosoRef}
          style={{ width: "100%", height: "100vh" }}
          skipAnimationFrameInResizeObserver={true}
          overscan={1000}
          useWindowScroll={true}
          totalCount={notes.length}
          increaseViewportBy={1000}
          endReached={(index) => {
            setNotesLastEventTime(notes[index].created_at - 1);
          }}
          itemContent={(index) => {
            let note = notes[index];
            if (![...userMutedList, ...bannedList].includes(note.pubkey)) {
              if (
                REPOST_KINDS.includes(note.kind) &&
                ![...userMutedList, ...bannedList].includes(
                  note.relatedEvent?.pubkey,
                )
              )
                return (
                  <Fragment key={note.id}>
                    <KindSix event={note} />
                    <SuggestionsCards index={index} />
                    {showPaidNoteAds && (
                      <PaidNoteAd index={index} gap={paidNoteAdGap} />
                    )}
                  </Fragment>
                );
              if (!REPOST_KINDS.includes(note.kind))
                return (
                  <Fragment key={note.id}>
                    <KindOne event={note} border={true} />
                    <SuggestionsCards index={index} />
                    {showPaidNoteAds && (
                      <PaidNoteAd index={index} gap={paidNoteAdGap} />
                    )}
                  </Fragment>
                );
            }
          }}
        />
      )}
      {isLoading && (
        <div
          className="fit-container box-pad-v fx-centered fx-col"
          style={{ height: "60vh" }}
        >
          <Spinner size={32} />
        </div>
      )}
    </>
  );
};
