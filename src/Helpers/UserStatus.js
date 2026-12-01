import { InitEvent } from "@/Helpers/Controlers";
import { assignClientTag } from "@/Helpers/Helpers";
import { getEmojiMap } from "@/Helpers/EmojiTags";
import { fetchEverywhere, getEmojiTagsToPublish } from "@/Helpers/CustomEmojis";
import { setToPublish } from "@/Store/Slides/Publishers";
import { store } from "@/Store/Store";

export const STATUS_KIND = 30315;
export const MAX_STATUS_LENGTH = 100;

const HEX_64 = /^[0-9a-f]{64}$/;
// Lookups wait this long so that a feed sends one request for many authors.
const BATCH_DELAY = 150;
const AUTHORS_PER_FILTER = 250;
const MAX_STALE = 5 * 60 * 1000;
// Widely mirrored, so other apps find the statuses published here.
const EXTRA_RELAYS = ["wss://relay.primal.net"];

const isHttpUrl = (url) => {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

/** What a kind 30315 "general" status shows, or null when there is none. */
export const parseStatus = (event) => {
  if (event?.kind !== STATUS_KIND) return null;
  const find = (name) => event.tags.find((tag) => tag[0] === name)?.[1];
  if (find("d") !== "general") return null;
  const content = (event.content || "").trim();
  if (!content) return null;
  const expiration = parseInt(find("expiration"), 10);
  const url = find("r");
  return {
    pubkey: event.pubkey,
    created_at: event.created_at,
    content,
    url: isHttpUrl(url) ? url : "",
    expiresAt: Number.isFinite(expiration) && expiration > 0 ? expiration : 0,
    emojis: getEmojiMap(event.tags),
  };
};

export const isExpired = (status, now = Date.now() / 1000) =>
  !!status?.expiresAt && status.expiresAt <= now;

/** Longer statuses from other apps are shortened, on display only. */
export const shortenStatus = (content) => {
  const chars = Array.from(content);
  return chars.length > MAX_STATUS_LENGTH
    ? `${chars.slice(0, MAX_STATUS_LENGTH).join("").trimEnd()}…`
    : content;
};

// ---- store

// pubkey -> { event, loadedAt }
const entries = new Map();
const listeners = new Set();
let queue = new Set();
let timer = null;

const notify = () => listeners.forEach((listener) => listener());

export const subscribeToStatuses = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The newest status event known for an author, expired or not. */
export const getStatusEvent = (pubkey) => entries.get(pubkey)?.event || null;

const keep = (event) => {
  const known = entries.get(event.pubkey);
  if (known?.event && known.event.created_at >= event.created_at) return false;
  entries.set(event.pubkey, {
    event,
    loadedAt: known?.loadedAt || Date.now(),
  });
  return true;
};

const flush = async () => {
  timer = null;
  const pubkeys = [...queue];
  queue = new Set();
  if (pubkeys.length === 0) return;
  const filters = [];
  for (let i = 0; i < pubkeys.length; i += AUTHORS_PER_FILTER)
    filters.push({
      kinds: [STATUS_KIND],
      authors: pubkeys.slice(i, i + AUTHORS_PER_FILTER),
      "#d": ["general"],
    });
  let events = [];
  try {
    // The app's relays and the archive relays, which keep statuses that were
    // published from other apps.
    events = await fetchEverywhere(filters);
  } catch (err) {
    console.log(err);
  }
  const wanted = new Set(pubkeys);
  const now = Date.now();
  for (const pubkey of pubkeys) {
    const known = entries.get(pubkey);
    entries.set(pubkey, { event: known?.event || null, loadedAt: now });
  }
  for (const event of events)
    if (wanted.has(event.pubkey) && parseStatus({ ...event, content: "x" }))
      keep(event);
  notify();
};

/**
 * Asks for the status of an author. Requests made within a short time are
 * sent together, and an author is asked again only once it is stale.
 */
export const requestStatus = (pubkey, maxStale = MAX_STALE) => {
  if (!HEX_64.test(pubkey || "")) return;
  const known = entries.get(pubkey);
  if (known && Date.now() - known.loadedAt < maxStale) return;
  if (!known) entries.set(pubkey, { event: null, loadedAt: Date.now() });
  else known.loadedAt = Date.now();
  queue.add(pubkey);
  if (!timer) timer = setTimeout(flush, BATCH_DELAY);
};

// ---- publishing

export const EXPIRY_CHOICES = [
  { key: "never", seconds: 0 },
  { key: "hour", seconds: 60 * 60 },
  { key: "hours4", seconds: 4 * 60 * 60 },
  { key: "day", seconds: 24 * 60 * 60 },
  { key: "week", seconds: 7 * 24 * 60 * 60 },
];

/**
 * Publishes the status of the connected account. An empty `content` clears it.
 * `expiresAt` is in unix seconds, 0 for never.
 */
export const publishStatus = async ({ content, url = "", expiresAt = 0 }) => {
  const { userKeys, userRelays } = store.getState();
  if (!userKeys?.pub) return null;
  const text = (content || "").trim();
  const tags = [["d", "general"]];
  if (text) {
    if (url && isHttpUrl(url)) tags.push(["r", url]);
    if (expiresAt) tags.push(["expiration", String(expiresAt)]);
    tags.push(...(await getEmojiTagsToPublish(text)));
  }
  const previous = getStatusEvent(userKeys.pub);
  const event = await InitEvent(
    STATUS_KIND,
    text,
    assignClientTag(tags),
    Math.max(Math.floor(Date.now() / 1000), (previous?.created_at || 0) + 1),
  );
  if (!event) return null;
  entries.set(userKeys.pub, { event, loadedAt: Date.now() });
  notify();
  store.dispatch(
    setToPublish({
      eventInitEx: event,
      allRelays: [...new Set([...(userRelays || []), ...EXTRA_RELAYS])],
    }),
  );
  return event;
};
