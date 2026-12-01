import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Spinner from "@/Components/Spinner";
import Button from "@/Components/UI/Button";
import {
  fetchFollowingPacks,
  fetchNewPacks,
  hasFollowings,
  searchEmojiPacks,
} from "@/Helpers/EmojiPacksBrowser";
import EmojiPackCard from "./EmojiPackCard";

const SOURCES = { following: fetchFollowingPacks, new: fetchNewPacks };
const SEARCH_DELAY = 500;
// Pages without anything to show are skipped, but not forever.
const MAX_EMPTY_PAGES = 5;

export default function BrowseEmojiPacks({ source, onShowNew }) {
  const { t } = useTranslation();
  const [packs, setPacks] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const cursor = useRef(undefined);
  const isBusy = useRef(false);
  const isMounted = useRef(true);
  const sentinel = useRef(null);
  const loaded = useRef([]);
  loaded.current = packs;

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const loadMore = useCallback(async () => {
    if (isBusy.current || cursor.current === null) return;
    isBusy.current = true;
    setIsLoading(true);
    try {
      for (let i = 0; i < MAX_EMPTY_PAGES; i++) {
        const page = await SOURCES[source](cursor.current);
        if (!isMounted.current) return;
        const known = new Set(loaded.current.map(({ address }) => address));
        const fresh = page.packs.filter(({ address }) => !known.has(address));
        cursor.current = page.cursor;
        setPacks((prev) => [...prev, ...fresh]);
        if (fresh.length > 0 || page.cursor === null) break;
      }
    } catch (err) {
      console.log(err);
      cursor.current = null;
    }
    isBusy.current = false;
    if (!isMounted.current) return;
    setHasMore(cursor.current !== null);
    setIsLoading(false);
  }, [source]);

  const isSearching = query.trim().length > 1;

  useEffect(() => {
    if (isSearching || !sentinel.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && loadMore(),
      { rootMargin: "600px" },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
    // A page can be too short to push the end out of view.
  }, [loadMore, isSearching, packs.length, hasMore]);

  useEffect(() => {
    setResults(null);
    if (!isSearching) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const found = await searchEmojiPacks(query, loaded.current).catch((err) => {
        console.log(err);
        return [];
      });
      if (!cancelled) setResults(found);
    }, SEARCH_DELAY);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isSearching]);

  const shown = isSearching ? results || [] : packs;
  const isWaiting = isSearching ? results === null : isLoading || hasMore;

  return (
    <div className="article-publish-section">
      <input
        type="search"
        className="if ifs-full"
        placeholder={t("AEmGSeP")}
        aria-label={t("AEmGSeP")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {isSearching && <p className="gray-c">{t("AEm1SeH")}</p>}
      {shown.map((pack) => (
        <EmojiPackCard key={pack.address} pack={pack} hideBroken={true} />
      ))}
      {!isWaiting && shown.length === 0 && (isSearching || source !== "following") && (
        <p className="gray-c p-centered">{t("AEmHNoP")}</p>
      )}
      {!isWaiting && shown.length === 0 && !isSearching && source === "following" && (
        <div className="fit-container fx-centered fx-col box-pad-v-m" style={{ gap: "16px" }}>
          <p className="gray-c p-centered">
            {t(hasFollowings() ? "AEm2NoF" : "AEm3FoP")}
          </p>
          <Button label={t("AEm4SeN")} onClick={onShowNew} />
        </div>
      )}
      {isWaiting && (
        <div className="fit-container fx-centered box-pad-v-m">
          <Spinner size={32} />
        </div>
      )}
      {!isSearching && hasMore && <div ref={sentinel} style={{ height: "1px" }} />}
    </div>
  );
}
