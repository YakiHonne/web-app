import { bannedListSet } from "@/Content/BannedList";
import {
  EMOJI_LIST_KIND,
  EMOJI_PACK_KIND,
  fetchEmojiPacks,
  parseEmojiPack,
  parsePackAddress,
} from "@/Helpers/CustomEmojis";
import { fetchEvents, getArchiveNdk } from "@/Helpers/utils/fetchEvents";
import { store } from "@/Store/Store";

const PAGE_SIZE = 20;
const NEW_LIMIT = 30;
// Lists of people the user follows, per request.
const AUTHORS_PER_FILTER = 300;
const RANKING_TTL = 24 * 60 * 60 * 1000;
const RANKING_PREFIX = "yaki-emoji-ranking-";
// Browsing asks two relays that hold most of the network, not every relay.
const BROWSE_RELAYS = ["wss://relay.primal.net", "wss://relay.ditto.pub"];
// The only relay found that searches kind 30030.
const SEARCH_RELAYS = ["wss://nostr.wine"];

const browse = (filters, relays = BROWSE_RELAYS, timeout = 6000) =>
  fetchEvents(filters, {
    ndk: getArchiveNdk(),
    relays,
    cacheUsage: "ONLY_RELAY",
    timeout,
    settle: 800,
  });

const isShown = (pack) => {
  const { userMutedList } = store.getState().userMutedList || {};
  return (
    pack.emojis.length > 0 &&
    !pack.isSensitive &&
    !bannedListSet.has(pack.pubkey) &&
    !(Array.isArray(userMutedList) && userMutedList.includes(pack.pubkey))
  );
};

const keepNewest = (events) => {
  const packs = new Map();
  for (const event of events) {
    const pack = parseEmojiPack(event);
    if (!pack) continue;
    const known = packs.get(pack.address);
    if (!known || pack.created_at > known.created_at)
      packs.set(pack.address, pack);
  }
  return [...packs.values()];
};

/** Newest versions of the packs, from the browsing relays only. */
const fetchPacks = async (addresses) => {
  if (addresses.length === 0) return new Map();
  const filters = [];
  for (let i = 0; i < addresses.length; i += PAGE_SIZE) {
    const parts = addresses.slice(i, i + PAGE_SIZE).map((a) => a.split(":"));
    filters.push({
      kinds: [EMOJI_PACK_KIND],
      authors: [...new Set(parts.map(([, pubkey]) => pubkey))],
      "#d": [...new Set(parts.map(([, , ...d]) => d.join(":")))],
    });
  }
  const wanted = new Set(addresses);
  const packs = new Map();
  for (const pack of keepNewest(await browse(filters)))
    if (wanted.has(pack.address)) packs.set(pack.address, pack);
  return packs;
};

const getFollowings = () => {
  const { userKeys, userFollowings } = store.getState();
  const pubkey = userKeys?.pub || "";
  const follows = Array.isArray(userFollowings)
    ? [...new Set(userFollowings.filter((item) => /^[0-9a-f]{64}$/.test(item)))]
    : [];
  return { pubkey, follows };
};

const readRanking = (pubkey, follows) => {
  try {
    const saved = JSON.parse(localStorage.getItem(RANKING_PREFIX + pubkey));
    if (
      saved &&
      Date.now() - saved.at < RANKING_TTL &&
      saved.follows === follows.length &&
      Array.isArray(saved.ranking)
    )
      return saved.ranking;
  } catch {}
  return null;
};

const saveRanking = (pubkey, follows, ranking) => {
  try {
    localStorage.setItem(
      RANKING_PREFIX + pubkey,
      JSON.stringify({ at: Date.now(), follows: follows.length, ranking }),
    );
  } catch {}
};

let following = { key: "", promise: null };

/**
 * Packs in the lists of the people the user follows, most used first, as
 * [address, users]. Kept for a day, or until the user follows someone else.
 */
const loadFollowingRanking = () => {
  const { pubkey, follows } = getFollowings();
  if (!pubkey || follows.length === 0) return Promise.resolve([]);
  const key = `${pubkey}:${follows.length}`;
  if (following.key === key && following.promise) return following.promise;
  const saved = readRanking(pubkey, follows);
  if (saved) {
    following = { key, promise: Promise.resolve(saved) };
    return following.promise;
  }
  const promise = (async () => {
    const filters = [];
    for (let i = 0; i < follows.length; i += AUTHORS_PER_FILTER)
      filters.push({
        kinds: [EMOJI_LIST_KIND],
        authors: follows.slice(i, i + AUTHORS_PER_FILTER),
      });
    const events = await browse(filters, BROWSE_RELAYS, 9000);
    const allowed = new Set(follows);
    const lists = new Map();
    for (const event of events) {
      if (!allowed.has(event.pubkey)) continue;
      const known = lists.get(event.pubkey);
      if (!known || event.created_at > known.created_at)
        lists.set(event.pubkey, event);
    }
    const counts = new Map();
    for (const list of lists.values()) {
      const addresses = new Set(
        list.tags
          .filter((tag) => tag[0] === "a" && parsePackAddress(tag[1]).address)
          .map((tag) => tag[1]),
      );
      for (const address of addresses)
        counts.set(address, (counts.get(address) || 0) + 1);
    }
    const ranking = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    // An empty answer may only mean that the relays were not reached.
    if (ranking.length > 0) saveRanking(pubkey, follows, ranking);
    else following = { key: "", promise: null };
    return ranking;
  })();
  following = { key, promise };
  return promise;
};

/** Whether the "Following" tab has anyone to look at. */
export const hasFollowings = () => getFollowings().follows.length > 0;

/** One page of the packs used by the people the user follows. */
export const fetchFollowingPacks = async (cursor = 0) => {
  const ranking = await loadFollowingRanking();
  const page = ranking.slice(cursor, cursor + PAGE_SIZE);
  const found = await fetchPacks(page.map(([address]) => address));
  const next = cursor + PAGE_SIZE;
  return {
    packs: page
      .map(([address, users]) => found.get(address) && { ...found.get(address), users })
      .filter(Boolean)
      .filter(isShown),
    cursor: next < ranking.length ? next : null,
  };
};

/** One page of the packs published last. */
export const fetchNewPacks = async (cursor) => {
  const events = (
    await browse([
      {
        kinds: [EMOJI_PACK_KIND],
        limit: NEW_LIMIT,
        ...(cursor ? { until: cursor } : {}),
      },
    ])
  )
    .filter(
      (event) =>
        event.kind === EMOJI_PACK_KIND && (!cursor || event.created_at <= cursor),
    )
    .sort((a, b) => b.created_at - a.created_at)
    .slice(0, NEW_LIMIT);
  const last = events[events.length - 1];
  return {
    packs: keepNewest(events).filter(isShown),
    cursor: events.length < NEW_LIMIT ? null : last.created_at - 1,
  };
};

const matches = (pack, query) =>
  pack.title.toLowerCase().includes(query) ||
  pack.emojis.some(({ shortcode }) => shortcode.toLowerCase().includes(query));

/** Packs whose name or emojis match, or the one behind an address. */
export const searchEmojiPacks = async (value, loaded = []) => {
  const { address, relays } = parsePackAddress(value);
  if (address) {
    const pack = (await fetchEmojiPacks([address], relays)).get(address);
    return pack ? [pack] : [];
  }
  const query = value.trim().toLowerCase();
  const [ranking, events] = await Promise.all([
    loadFollowingRanking(),
    browse(
      [{ kinds: [EMOJI_PACK_KIND], search: query, limit: 40 }],
      SEARCH_RELAYS,
      5000,
    ),
  ]);
  const users = new Map(ranking);
  const named = ranking
    .map(([item]) => item)
    .filter((item) => item.split(":").slice(2).join(":").toLowerCase().includes(query))
    .slice(0, PAGE_SIZE);
  const byName = await fetchPacks(named);
  const results = new Map();
  for (const pack of [
    ...byName.values(),
    ...loaded.filter((item) => matches(item, query)),
    ...keepNewest(events).filter((item) => matches(item, query)),
  ])
    if (!results.has(pack.address) && isShown(pack))
      results.set(pack.address, { ...pack, users: users.get(pack.address) || 0 });
  const isNamed = (pack) => pack.title.toLowerCase().includes(query);
  return [...results.values()].sort(
    (a, b) => isNamed(b) - isNamed(a) || b.users - a.users,
  );
};
