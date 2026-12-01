import { NDKEvent, NDKRelaySet } from "@nostr-dev-kit/ndk";
import { verifyEvent } from "nostr-tools";
import axios from "axios";
import { ndkInstance } from "@/Helpers/NDKInstance";
import { fetchEvents, getArchiveNdk } from "@/Helpers/utils/fetchEvents";
import { relaysOnPlatform } from "@/Content/Relays";
import {
  checkForLUDS,
  decodeBolt11,
  decodeUrlOrAddress,
  getBolt11,
  getParsedAuthor,
} from "@/Helpers/Encryptions";
import { InitEvent } from "@/Helpers/Controlers";

export const ZAP_GOAL_KIND = 9041;
export const FREE_ZAP_GOAL_LIMIT = 1_000_000;
const MAX_SATS = 2_100_000_000_000_000;
const MAX_GOAL_RELAYS = 8;
const RECEIPTS_PER_PAGE = 500;
const MAX_RECEIPT_PAGES = 10;
const HEX_64 = /^[0-9a-f]{64}$/;

const normalizeRelay = (url) => {
  try {
    const parsed = new URL(url);
    if (!["wss:", "ws:"].includes(parsed.protocol)) return "";
    return parsed.href.replace(/\/$/, "");
  } catch {
    return "";
  }
};

export const uniqueRelays = (relays) => [
  ...new Set((relays || []).map(normalizeRelay).filter(Boolean)),
];

export const getGoalTag = (event) => {
  const tag = event?.tags?.find(
    (tag_) => tag_[0] === "goal" && HEX_64.test(tag_[1] || ""),
  );
  return tag || null;
};

export const parseZapGoal = (event) => {
  if (!event || event.kind !== ZAP_GOAL_KIND || !Array.isArray(event.tags))
    return null;
  const find = (name) => event.tags.find((tag) => tag[0] === name);
  const millisats = Number(find("amount")?.[1]);
  if (!Number.isFinite(millisats) || millisats <= 0) return null;
  const closedAt = parseInt(find("closed_at")?.[1]);
  const beneficiaries = [
    ...new Set(
      event.tags
        .filter((tag) => tag[0] === "zap" && HEX_64.test(tag[1] || ""))
        .map((tag) => tag[1]),
    ),
  ];
  return {
    id: event.id,
    pubkey: event.pubkey,
    created_at: event.created_at,
    description: event.content || find("summary")?.[1] || "",
    target: Math.floor(millisats / 1000),
    relays: uniqueRelays((find("relays") || []).slice(1)).slice(
      0,
      MAX_GOAL_RELAYS,
    ),
    closedAt: Number.isFinite(closedAt) ? closedAt : null,
    aTag: find("a")?.[1] || "",
    isStandalone: !find("a") && !find("r"),
    beneficiaries: beneficiaries.length > 0 ? beneficiaries : [event.pubkey],
  };
};

export const isGoalEnded = (goal, now = Math.floor(Date.now() / 1000)) =>
  Boolean(goal?.closedAt && goal.closedAt <= now);

export const sanitizeGoalAmount = (value) =>
  String(value || "")
    .replace(/\D/g, "")
    .replace(/^0+/, "")
    .slice(0, 16);

export const isAboveFreeLimit = (amount, isPaid) =>
  !isPaid && Number(sanitizeGoalAmount(amount)) > FREE_ZAP_GOAL_LIMIT;

/** Returns "" when the goal can be published, otherwise the reason. */
export const getGoalError = (
  { amount, description, closedAt },
  { isPaid, now = Math.floor(Date.now() / 1000) },
) => {
  const sats = Number(sanitizeGoalAmount(amount));
  if (!sats || sats > MAX_SATS) return "amount";
  if (isAboveFreeLimit(amount, isPaid)) return "limit";
  if (!description?.trim()) return "description";
  if (closedAt && closedAt <= now) return "closedAt";
  return "";
};

export const buildZapGoal = ({
  amount,
  description,
  closedAt,
  aTag,
  userRelays = [],
}) => {
  // relay.nsec.app only carries remote signer traffic.
  const platform = relaysOnPlatform.filter((url) => !url.includes("nsec.app"));
  const relays = uniqueRelays([
    ...platform.slice(0, 2),
    ...userRelays.filter((relay) => typeof relay === "string"),
    ...platform,
  ]).slice(0, MAX_GOAL_RELAYS);
  return {
    kind: ZAP_GOAL_KIND,
    content: description.trim(),
    tags: [
      // Millisats as text: large targets do not fit a JS integer.
      ["amount", `${sanitizeGoalAmount(amount)}000`],
      ["relays", ...relays],
      ...(closedAt ? [["closed_at", String(closedAt)]] : []),
      ...(aTag ? [["a", aTag]] : []),
      [
        "client",
        "Yakihonne",
        "31990:20986fb83e775d96d188ca5c9df10ce6d613e0eb7e5768a0f0b12b37cdac21b3:1700732875747",
      ],
    ],
  };
};

const goalsCache = new Map();

/** Signs and publishes a goal. Resolves only once a relay accepted it. */
export const publishZapGoal = async (goal, userKeys) => {
  const { kind, content, tags } = buildZapGoal(goal);
  const event = await InitEvent(kind, content, tags, undefined, userKeys);
  if (!event) return null;
  const relays = tags.find((tag) => tag[0] === "relays").slice(1);
  try {
    const acceptedBy = await new NDKEvent(ndkInstance, event).publish(
      NDKRelaySet.fromRelayUrls(relays, ndkInstance),
      8000,
    );
    if (acceptedBy.size === 0) return null;
    const parsed = parseZapGoal(event);
    goalsCache.set(event.id, parsed);
    return {
      goal: parsed,
      relay: normalizeRelay([...acceptedBy][0].url) || relays[0],
    };
  } catch (err) {
    console.log(err);
    return null;
  }
};

export const fetchZapGoal = async (id, relayHint = "") => {
  if (!HEX_64.test(id || "")) return null;
  if (goalsCache.has(id)) return goalsCache.get(id);
  const events = await fetchEvents([{ ids: [id], kinds: [ZAP_GOAL_KIND] }], {
    relays: uniqueRelays([relayHint, ...relaysOnPlatform]),
    timeout: 5000,
    settle: 1,
  });
  const goal = parseZapGoal(events.find((event) => event.id === id));
  if (goal) goalsCache.set(id, goal);
  return goal;
};

/**
 * The goal tag of the newest version of a post. Pages are cached for days and
 * the local store can be stale, so a known copy may miss a goal change.
 */
export const fetchLatestGoalTag = async (post) => {
  const known = getGoalTag(post);
  const d = post?.d ?? post?.tags?.find((tag) => tag[0] === "d")?.[1];
  if (!d || !HEX_64.test(post?.pubkey || "")) return known;
  const events = await fetchEvents(
    [{ kinds: [post.kind], authors: [post.pubkey], "#d": [d] }],
    { relays: relaysOnPlatform, timeout: 4000, cacheUsage: "ONLY_RELAY", settle: 1500 },
  );
  const latest = events
    .filter((event) => event.pubkey === post.pubkey)
    .sort((a, b) => b.created_at - a.created_at)[0];
  if (!latest || latest.created_at < post.created_at) return known;
  return getGoalTag(latest);
};

/** The newest open goal of a profile that is not tied to a post or a link. */
export const pickProfileGoal = (goalEvents, deletionEvents = [], now) => {
  const deleted = new Set(
    deletionEvents.flatMap((event) =>
      event.tags
        .filter((tag) => tag[0] === "e")
        .map((tag) => `${event.pubkey}:${tag[1]}`),
    ),
  );
  return (
    goalEvents
      .map(parseZapGoal)
      .filter(
        (goal) =>
          goal &&
          goal.isStandalone &&
          !isGoalEnded(goal, now) &&
          !deleted.has(`${goal.pubkey}:${goal.id}`),
      )
      .sort((a, b) => b.created_at - a.created_at)[0] || null
  );
};

export const fetchProfileGoal = async (pubkey) => {
  if (!HEX_64.test(pubkey || "")) return null;
  const filters = [
    { kinds: [ZAP_GOAL_KIND], authors: [pubkey], limit: 50 },
    {
      kinds: [5],
      authors: [pubkey],
      "#k": [String(ZAP_GOAL_KIND)],
      limit: 100,
    },
  ];
  const events = (
    await Promise.all([
      fetchEvents(filters, {
        relays: relaysOnPlatform,
        timeout: 4000,
        settle: 1000,
      }),
      fetchEvents(filters, { timeout: 4000, settle: 1000 }),
    ])
  )
    .flat()
    .filter((event) => event.pubkey === pubkey);
  const goal = pickProfileGoal(
    events.filter((event) => event.kind === ZAP_GOAL_KIND),
    events.filter((event) => event.kind === 5),
  );
  if (goal) goalsCache.set(goal.id, goal);
  return goal;
};

const lnurlCache = new Map();

/** LNURL-pay metadata of a lightning address, or null when unreachable. */
export const getLnurlInfo = (lnurl) => {
  const url = lnurl ? decodeUrlOrAddress(lnurl) : "";
  if (!url) return Promise.resolve(null);
  if (!lnurlCache.has(url))
    lnurlCache.set(
      url,
      axios
        .get(url, { timeout: 8000 })
        .then(({ data }) => ({
          allowsNostr: !!data?.allowsNostr && HEX_64.test(data?.nostrPubkey || ""),
          nostrPubkey: data?.nostrPubkey || "",
        }))
        .catch(() => {
          lnurlCache.delete(url);
          return null;
        }),
    );
  return lnurlCache.get(url);
};

/**
 * Maps each beneficiary to its lightning address and the pubkey allowed to
 * sign its receipts. Returns null when any of them cannot be resolved, so nothing is shown as verified.
 */
export const getReceiptSigners = async (goal) => {
  const profiles = await fetchEvents(
    [{ kinds: [0], authors: goal.beneficiaries }],
    {
      relays: uniqueRelays([...goal.relays, ...relaysOnPlatform]),
      timeout: 5000,
      settle: 1000,
    },
  );
  const entries = await Promise.all(
    goal.beneficiaries.map(async (pubkey) => {
      const latest = profiles
        .filter((event) => event.pubkey === pubkey)
        .sort((a, b) => b.created_at - a.created_at)[0];
      const profile = latest ? getParsedAuthor(latest) : null;
      const lnurl = profile ? checkForLUDS(profile.lud06, profile.lud16) : "";
      const info = await getLnurlInfo(lnurl);
      return [
        pubkey,
        { lnurl, signer: info?.allowsNostr ? info.nostrPubkey : "" },
      ];
    }),
  );
  if (entries.some(([, { signer }]) => !signer)) return null;
  return new Map(entries);
};

/**
 * The article a goal belongs to. Its zaps count too, also the ones sent before
 * the goal existed. Empty when the goal points at someone else's article.
 */
export const getGoalArticle = (goal) =>
  goal.aTag.split(":")[1] === goal.pubkey ? goal.aTag : "";

const tagValues = (tags, name) =>
  tags.filter((tag) => tag[0] === name).map((tag) => tag[1]);

const isForGoal = (tags, goal) => {
  const article = getGoalArticle(goal);
  return (
    (goal.id && tagValues(tags, "e").includes(goal.id)) ||
    Boolean(article && tagValues(tags, "a").includes(article))
  );
};

/**
 * NIP-57 appendix F checks. Returns the zap of a receipt that counts towards
 * the goal, null for anything else.
 */
export const getValidReceiptZap = (receipt, goal, signers) => {
  try {
    if (receipt?.kind !== 9735) return null;
    if (!isForGoal(receipt.tags, goal)) return null;
    if (goal.closedAt && receipt.created_at > goal.closedAt) return null;

    const recipient = tagValues(receipt.tags, "p")[0];
    if (signers.get(recipient)?.signer !== receipt.pubkey) return null;

    const request = JSON.parse(tagValues(receipt.tags, "description")[0]);
    if (request.kind !== 9734) return null;
    if (!isForGoal(request.tags, goal)) return null;
    if (tagValues(request.tags, "p")[0] !== recipient) return null;

    const invoice = getBolt11(receipt);
    const sats = decodeBolt11(invoice);
    if (!Number.isFinite(sats) || sats <= 0) return null;
    const requested = tagValues(request.tags, "amount")[0];
    if (requested && Number(requested) !== Math.round(sats * 1000)) return null;

    if (!verifyEvent({ ...receipt })) return null;
    return {
      id: HEX_64.test(request.id || "") ? request.id : "",
      sats,
      invoice,
      pubkey: HEX_64.test(request.pubkey || "") ? request.pubkey : "",
      content: typeof request.content === "string" ? request.content : "",
    };
  } catch {
    return null;
  }
};

export const getReceiptFilters = (goal, extra = {}) => {
  const base = { kinds: [9735], limit: RECEIPTS_PER_PAGE, ...extra };
  const article = getGoalArticle(goal);
  return [
    { ...base, "#e": [goal.id] },
    ...(article ? [{ ...base, "#a": [article] }] : []),
  ];
};

/** Where zaps of the goal are sent. Receipts are read here and from archives. */
export const getGoalQueryRelays = (goal) =>
  uniqueRelays([...goal.relays, ...relaysOnPlatform]);

// Relays reach back to different dates. Every one of them covered the newest
// full page, so the next page continues from there.
const getPageEnd = (events) =>
  events.map((event) => event.created_at).sort((a, b) => b - a)[
    RECEIPTS_PER_PAGE - 1
  ];

/** Pages of receipts older than the newest ones already loaded. */
export const fetchOlderReceipts = async (goal, loaded, onReceipt) => {
  const ids = new Set(loaded.map((event) => event.id));
  let events = loaded;
  for (let page = 1; page < MAX_RECEIPT_PAGES; page++) {
    if (events.length < RECEIPTS_PER_PAGE) break;
    const filters = getReceiptFilters(goal, { until: getPageEnd(events) });
    const options = {
      cacheUsage: "ONLY_RELAY",
      settle: 1500,
      onEvent: onReceipt,
    };
    const pages = await Promise.all([
      fetchEvents(filters, { ...options, relays: getGoalQueryRelays(goal) }),
      fetchEvents(filters, { ...options, ndk: getArchiveNdk() }),
    ]);
    events = [
      ...new Map(pages.flat().map((event) => [event.id, event])).values(),
    ];
    const fresh = events.filter((event) => !ids.has(event.id));
    if (fresh.length === 0) break;
    fresh.forEach((event) => ids.add(event.id));
  }
};

/**
 * Sums receipts by id and by invoice, so one payment counts once. `checked`
 * keeps verified receipts between calls, signatures are slow to verify.
 */
export const sumReceipts = (receipts, goal, signers, checked = new Map()) => {
  const invoices = new Set();
  const zappers = new Map();
  let total = 0;
  for (const receipt of receipts) {
    if (!checked.has(receipt.id))
      checked.set(receipt.id, getValidReceiptZap(receipt, goal, signers));
    const zap = checked.get(receipt.id);
    if (!zap || invoices.has(zap.invoice)) continue;
    invoices.add(zap.invoice);
    total += zap.sats;
    if (!zap.pubkey) continue;
    const known = zappers.get(zap.pubkey);
    zappers.set(zap.pubkey, {
      pubkey: zap.pubkey,
      amount: (known?.amount || 0) + zap.sats,
      content: known?.content || zap.content,
    });
  }
  return {
    raised: Math.floor(total),
    zappers: [...zappers.values()].sort((a, b) => b.amount - a.amount),
  };
};

/** The zap request parts that make a zap count towards the goal. */
export const getGoalZapProps = (goal) => ({
  specificRelays: getGoalQueryRelays(goal),
  extraMetadataTags: [["e", goal.id]],
});

/** Resolves the goal a zap on this post should count for, if there is one. */
export const getGoalForZap = async (event) => {
  const tag = getGoalTag(event);
  if (!tag) return null;
  const goal = await fetchZapGoal(tag[1], tag[2]);
  if (!goal || goal.pubkey !== event.pubkey || isGoalEnded(goal)) return null;
  if (!goal.beneficiaries.includes(event.pubkey)) return null;
  return goal;
};
