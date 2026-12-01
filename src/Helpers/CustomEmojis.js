import { NDKEvent, NDKRelaySet } from "@nostr-dev-kit/ndk";
import { nanoid } from "nanoid";
import { nip19 } from "nostr-tools";
import { t } from "i18next";
import { relaysOnPlatform } from "@/Content/Relays";
import { InitEvent } from "@/Helpers/Controlers";
import { getEmojiTagsOfText, hasShortcode } from "@/Helpers/EmojiTags";
import { assignClientTag } from "@/Helpers/Helpers";
import { ndkInstance } from "@/Helpers/NDKInstance";
import { fetchEvents, getArchiveNdk } from "@/Helpers/utils/fetchEvents";
import { setToast, setToPublish } from "@/Store/Slides/Publishers";
import { store } from "@/Store/Store";

export const EMOJI_LIST_KIND = 10030;
export const EMOJI_PACK_KIND = 30030;

const HEX_64 = /^[0-9a-f]{64}$/;
const MAX_EMOJIS = 5000;
const PACKS_PER_FILTER = 40;
const MAX_STALE = 10 * 60 * 1000;
const RETRY_EMPTY = 30 * 1000;
const MAX_CACHE_SIZE = 300000;
const CACHE_PREFIX = "yaki-emojis-";

const isHttpUrl = (url) => {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

// ---- addresses

/** "30030:pubkey:d" from an address, an naddr or a nostr: link, "" otherwise. */
export const parsePackAddress = (value) => {
  const text = (value || "").trim();
  const naddr = text.match(/naddr1[0-9a-z]+/i)?.[0];
  if (naddr) {
    try {
      const { data } = nip19.decode(naddr.toLowerCase());
      if (data.kind !== EMOJI_PACK_KIND) return { address: "", relays: [] };
      return {
        address: `${data.kind}:${data.pubkey}:${data.identifier}`,
        relays: data.relays || [],
      };
    } catch {
      return { address: "", relays: [] };
    }
  }
  const [kind, pubkey, ...d] = text.split(":");
  const isValid =
    Number(kind) === EMOJI_PACK_KIND && HEX_64.test(pubkey || "") && d.length > 0;
  return { address: isValid ? text : "", relays: [] };
};

// ---- parsing

const getEmojis = (event) =>
  event.tags
    .filter((tag) => tag[0] === "emoji" && tag[1] && isHttpUrl(tag[2]))
    .map((tag) => ({ shortcode: tag[1], url: tag[2] }));

export const parseEmojiPack = (event) => {
  if (event?.kind !== EMOJI_PACK_KIND || !Array.isArray(event.tags)) return null;
  const find = (name) => event.tags.find((tag) => tag[0] === name)?.[1] || "";
  const d = find("d");
  const image = find("image") || find("picture");
  return {
    address: `${event.kind}:${event.pubkey}:${d}`,
    pubkey: event.pubkey,
    created_at: event.created_at,
    title: find("title") || find("name") || d,
    image: isHttpUrl(image) ? image : "",
    emojis: getEmojis(event),
    isSensitive: event.tags.some(
      ([name, value]) =>
        name === "content-warning" || (name === "t" && /nsfw/i.test(value)),
    ),
  };
};

const getPackTags = (list) =>
  (list?.tags || []).filter(
    (tag) => tag[0] === "a" && parsePackAddress(tag[1]).address,
  );

/**
 * The emojis of the user by pack, each with a shortcode that is unique among
 * all of them, as only the shortcode ends up in a text.
 */
const groupEmojis = (singles, packs) => {
  const byShortcode = new Map();
  let total = 0;
  const add = (emojis, pack) => {
    const group = [];
    for (const emoji of emojis) {
      if (total >= MAX_EMOJIS) break;
      const base = emoji.shortcode
        .replace(/^:+|:+$/g, "")
        .replace(/[^a-zA-Z0-9_-]/g, "_");
      let shortcode = base;
      for (let i = 2; byShortcode.has(shortcode); i++) {
        if (byShortcode.get(shortcode) === emoji.url) break;
        shortcode = `${base}_${i}`;
      }
      byShortcode.set(shortcode, emoji.url);
      total += 1;
      group.push({
        shortcode,
        url: emoji.url,
        // The pack only knows the emoji under its own shortcode.
        pack: shortcode === emoji.shortcode ? pack : "",
      });
    }
    return group;
  };
  // Single emojis take the names they want, but are shown last.
  const single = add(singles, "");
  const groups = packs.map(({ address, title, image, emojis }) => ({
    key: address,
    title,
    image,
    emojis: add(emojis, address),
  }));
  groups.push({ key: "single", title: "", image: "", emojis: single });
  return groups.filter(({ emojis }) => emojis.length > 0);
};

// ---- store

export const EMPTY_EMOJIS = {
  isLoaded: false,
  singles: [],
  packs: [],
  missing: [],
  groups: [],
  emojis: [],
};

const accounts = new Map();
const listeners = new Set();

const getAccount = (pubkey) => {
  if (!accounts.has(pubkey)) {
    const account = {
      list: null,
      packs: new Map(),
      state: EMPTY_EMOJIS,
      loadedAt: 0,
      loading: null,
    };
    accounts.set(pubkey, account);
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_PREFIX + pubkey));
      if (cached?.list?.kind === EMOJI_LIST_KIND) {
        account.list = cached.list;
        cached.packs.forEach((pack) => account.packs.set(pack.address, pack));
        rebuild(pubkey, false, false);
      }
    } catch (err) {
      console.log(err);
    }
  }
  return accounts.get(pubkey);
};

const rebuild = (pubkey, isLoaded, notify = true) => {
  const account = accounts.get(pubkey);
  const addresses = [
    ...new Set(getPackTags(account.list).map((tag) => tag[1])),
  ];
  const packs = addresses
    .map((address) => account.packs.get(address))
    .filter(Boolean);
  const singles = account.list ? getEmojis(account.list) : [];
  const groups = groupEmojis(singles, packs);
  account.state = {
    isLoaded: isLoaded || account.state.isLoaded,
    singles,
    packs,
    missing: addresses.filter((address) => !account.packs.has(address)),
    groups,
    emojis: groups.flatMap(({ emojis }) => emojis),
  };
  if (notify) listeners.forEach((listener) => listener());
  if (!isLoaded) return;
  try {
    const { id, kind, pubkey: author, created_at, content, tags } =
      account.list || {};
    const cache = JSON.stringify({
      list: account.list
        ? { id, kind, pubkey: author, created_at, content, tags }
        : null,
      packs,
    });
    if (account.list && cache.length < MAX_CACHE_SIZE)
      localStorage.setItem(CACHE_PREFIX + pubkey, cache);
    else localStorage.removeItem(CACHE_PREFIX + pubkey);
  } catch (err) {
    console.log(err);
  }
};

export const subscribeToEmojis = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getEmojisState = (pubkey) =>
  pubkey ? getAccount(pubkey).state : EMPTY_EMOJIS;

// ---- loading

export const getReadRelays = () => [
  ...new Set([
    ...(store.getState().userRelays || []),
    ...relaysOnPlatform.filter((url) => !url.includes("nsec.app")),
  ]),
];

export const fetchEverywhere = async (filters, hints = []) => {
  const options = { timeout: 5000, settle: 700, cacheUsage: "PARALLEL" };
  const hinted = hints.filter((url) => /^wss:\/\//.test(url || "")).slice(0, 6);
  const results = await Promise.all([
    fetchEvents(filters, {
      ...options,
      relays: [...new Set([...getReadRelays(), ...hinted])],
    }),
    fetchEvents(filters, {
      ...options,
      cacheUsage: "ONLY_RELAY",
      ndk: getArchiveNdk(),
    }),
  ]);
  return results.flat();
};

const isNewer = (event, than) => !than || event.created_at > than.created_at;

/** Newest versions of the packs, by address. */
export const fetchEmojiPacks = async (addresses, hints = []) => {
  const packs = new Map();
  if (addresses.length === 0) return packs;
  // Some lists hold over a hundred packs and relays accept few filters, so one
  // filter asks for many of them. It also matches packs that were not asked.
  const filters = [];
  for (let i = 0; i < addresses.length; i += PACKS_PER_FILTER) {
    const parts = addresses
      .slice(i, i + PACKS_PER_FILTER)
      .map((address) => address.split(":"));
    filters.push({
      kinds: [EMOJI_PACK_KIND],
      authors: [...new Set(parts.map(([, pubkey]) => pubkey))],
      "#d": [...new Set(parts.map(([, , ...d]) => d.join(":")))],
    });
  }
  const events = await fetchEverywhere(filters, hints);
  for (const event of events) {
    const pack = parseEmojiPack(event);
    if (!pack || !addresses.includes(pack.address)) continue;
    if (isNewer(pack, packs.get(pack.address))) packs.set(pack.address, pack);
  }
  return packs;
};

const loadPacks = async (account) => {
  const tags = getPackTags(account.list);
  const packs = await fetchEmojiPacks(
    [...new Set(tags.map((tag) => tag[1]))],
    tags.map((tag) => tag[2]),
  );
  for (const [address, pack] of packs)
    if (!isNewer(account.packs.get(address) || { created_at: -1 }, pack))
      account.packs.set(address, pack);
};

/** Loads the emojis of an account. Nothing is requested while they are fresh. */
export const loadCustomEmojis = (pubkey) => {
  if (!pubkey) return Promise.resolve(EMPTY_EMOJIS);
  const account = getAccount(pubkey);
  if (Date.now() - account.loadedAt < MAX_STALE)
    return Promise.resolve(account.state);
  if (!account.loading)
    account.loading = (async () => {
      try {
        const events = await fetchEverywhere([
          { kinds: [EMOJI_LIST_KIND], authors: [pubkey] },
        ]);
        for (const event of events)
          if (event.pubkey === pubkey && isNewer(event, account.list))
            account.list = event;
        rebuild(pubkey, false);
        await loadPacks(account);
        // An empty answer may only mean that the relays were not reached.
        account.loadedAt = account.list
          ? Date.now()
          : Date.now() - MAX_STALE + RETRY_EMPTY;
        rebuild(pubkey, true);
      } catch (err) {
        console.log(err);
      }
      account.loading = null;
      return account.state;
    })();
  return account.loading;
};

/** Emoji tags for a text that is about to be published. */
export const getEmojiTagsToPublish = async (text) => {
  const pubkey = store.getState().userKeys?.pub;
  if (!pubkey || !hasShortcode(text)) return [];
  const known = getEmojisState(pubkey);
  const { emojis } = known.isLoaded ? known : await loadCustomEmojis(pubkey);
  return getEmojiTagsOfText(text, emojis);
};

// ---- updating the list

const ANSWER_TIMEOUT = 7000;
const MIN_WAIT = 1500;

const trimSlash = (url) => url.replace(/\/+$/, "");

const getConnected = (relays) => {
  const wanted = new Set(relays.map(trimSlash));
  return [...ndkInstance.pool.relays.values()].filter(
    (relay) => relay.connected && wanted.has(trimSlash(relay.url)),
  ).length;
};

/**
 * The newest list on relays. `answered` says whether enough of them answered
 * to conclude that there is none: NDK reports EOSE as soon as a few did.
 */
const fetchLatestList = (pubkey, relays) =>
  new Promise((resolve) => {
    const startedAt = Date.now();
    let latest = null;
    const filter = { kinds: [EMOJI_LIST_KIND], authors: [pubkey] };
    const options = {
      groupable: false,
      closeOnEose: false,
      cacheUsage: "ONLY_RELAY",
    };
    const handlers = {
      onEvent: (event) => {
        if (event.pubkey === pubkey && isNewer(event, latest))
          latest = event.rawEvent();
      },
    };
    const sub = ndkInstance.subscribe(
      [filter],
      { ...options, relayUrls: relays },
      handlers,
    );
    const archiveSub = getArchiveNdk().subscribe([filter], options, handlers);
    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_WAIT) return;
      const connected = getConnected(relays);
      const answers = sub.eosesSeen?.size || 0;
      const isComplete = connected > 0 && answers >= connected;
      if (!isComplete && elapsed < ANSWER_TIMEOUT) return;
      clearInterval(timer);
      sub.stop();
      archiveSub.stop();
      resolve({
        latest,
        answered: answers > 0 && answers >= Math.min(2, connected),
      });
    }, 200);
  });

const updateList = async ({ add, hint = "", remove }) => {
  const { userKeys } = store.getState();
  const pubkey = userKeys?.pub;
  if (!pubkey) return { error: "no-account" };
  const account = getAccount(pubkey);
  const relays = getReadRelays();
  const { latest, answered } = await fetchLatestList(pubkey, relays);
  let base = latest;
  if (account.list && isNewer(account.list, base)) base = account.list;
  if (!base && !answered) return { error: "unavailable" };

  const tags = (base?.tags || []).map((tag) => [...tag]);
  const has = (address) =>
    tags.some((tag) => tag[0] === "a" && tag[1] === address);
  let next = tags;
  if (add && !has(add)) next = [...tags, ["a", add, ...(hint ? [hint] : [])]];
  if (remove)
    next = tags.filter((tag) => !(tag[0] === "a" && tag[1] === remove));
  if (next.length === tags.length) {
    if (base) account.list = base;
    rebuild(pubkey, true);
    return { unchanged: true };
  }

  const event = await InitEvent(
    EMOJI_LIST_KIND,
    base?.content || "",
    next.some((tag) => tag[0] === "client") ? next : assignClientTag(next),
    Math.max(Math.floor(Date.now() / 1000), (base?.created_at || 0) + 1),
  );
  if (!event) return { error: "signing" };
  account.list = event;
  rebuild(pubkey, true);
  return { event, relays };
};

let queue = Promise.resolve();

const changeList = (change) => {
  queue = queue.then(async () => {
    try {
      const res = await updateList(change);
      if (res.error === "unavailable")
        store.dispatch(setToast({ type: 2, desc: t("AEm1LsE") }));
      if (res.event)
        store.dispatch(
          setToPublish({ eventInitEx: res.event, allRelays: res.relays }),
        );
      return !res.error;
    } catch (err) {
      console.log(err);
      store.dispatch(setToast({ type: 2, desc: t("AEm1LsE") }));
      return false;
    }
  });
  return queue;
};

/** Adds a pack to the list. Resolves to false when it was not added. */
export const addEmojiPack = async (pack, hint = "") => {
  const pubkey = store.getState().userKeys?.pub;
  if (!pubkey) return false;
  getAccount(pubkey).packs.set(pack.address, pack);
  return changeList({ add: pack.address, hint });
};

export const removeEmojiPack = (address) => changeList({ remove: address });

// ---- own packs

/** Newest versions of the packs an account made, as events. */
export const fetchOwnPacks = async (pubkey) => {
  const events = await fetchEverywhere([
    { kinds: [EMOJI_PACK_KIND], authors: [pubkey] },
    { kinds: [5], authors: [pubkey], "#k": [String(EMOJI_PACK_KIND)] },
  ]);
  const newest = new Map();
  const deletedAt = new Map();
  for (const event of events) {
    if (event.pubkey !== pubkey) continue;
    if (event.kind === 5)
      for (const [name, value] of event.tags)
        if (name === "a")
          deletedAt.set(
            value,
            Math.max(event.created_at, deletedAt.get(value) || 0),
          );
    const pack = parseEmojiPack(event);
    if (pack && isNewer(event, newest.get(pack.address)))
      newest.set(pack.address, event);
  }
  return [...newest]
    .filter(([address, event]) => event.created_at > (deletedAt.get(address) || 0))
    .map(([, event]) => event)
    .sort((a, b) => b.created_at - a.created_at);
};

const RENAMED_TAGS = ["emoji", "title", "name"];

/**
 * Publishes a new pack, or a new version of `base`, and adds it to the list.
 * Resolves to the pack once a relay accepted it, to null otherwise.
 */
export const publishEmojiPack = async ({ title, emojis, base = null }) => {
  const kept = base
    ? base.tags.filter((tag) => !RENAMED_TAGS.includes(tag[0]))
    : assignClientTag([["d", nanoid()]]);
  const event = await InitEvent(
    EMOJI_PACK_KIND,
    base?.content || "",
    [
      ...kept,
      ["title", title],
      ...emojis.map(({ shortcode, url }) => ["emoji", shortcode, url]),
    ],
    Math.max(Math.floor(Date.now() / 1000), (base?.created_at || 0) + 1),
  );
  if (!event) return null;
  const acceptedBy = await new NDKEvent(ndkInstance, event)
    .publish(NDKRelaySet.fromRelayUrls(getReadRelays(), ndkInstance), 8000)
    .catch((err) => {
      console.log(err);
      return new Set();
    });
  if (acceptedBy.size === 0) return null;
  const pack = parseEmojiPack(event);
  getAccount(event.pubkey).packs.set(pack.address, pack);
  rebuild(event.pubkey, true);
  if (!base) await addEmojiPack(pack, [...acceptedBy][0].url);
  return event;
};

export const deleteEmojiPack = async (address) => {
  const deletion = await InitEvent(5, "", [
    ["a", address],
    ["k", String(EMOJI_PACK_KIND)],
  ]);
  if (!deletion) return false;
  store.dispatch(
    setToPublish({ eventInitEx: deletion, allRelays: getReadRelays() }),
  );
  await removeEmojiPack(address);
  return true;
};
