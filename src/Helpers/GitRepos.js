import { nip19 } from "nostr-tools";
import { ndkInstance } from "@/Helpers/NDKInstance";
import { getAuthPubkeyFromNip05 } from "@/Helpers/Helpers";
import { relaysOnPlatform } from "@/Content/Relays";

export const GIT_REPO_KIND = 30617;
export const GIT_STATE_KIND = 30618;

const GIT_RELAYS = ["wss://relay.ngit.dev", "wss://gitnostr.com"];
const NOSTR_GIT_REGEX = /nostr:\/\/([^\s`'"<>()[\]{}]+)/i;
const NIP05_REGEX = /^([a-z0-9._-]+@)?[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const CODE_HOSTS = ["github.com", "gitlab.com", "codeberg.org"];
const MAX_PARSED = 300;
const MAX_REPOS = 100;
const MISS_TTL = 5 * 60 * 1000;
const FETCH_DEADLINE = 5000;
const STATE_GRACE = 800;
const FULL_GRACE = 200;

const parsedRefs = new Map();
const repoCache = new Map();
const inflight = new Map();

const remember = (map, key, value, max) => {
  map.delete(key);
  map.set(key, value);
  if (map.size > max) map.delete(map.keys().next().value);
  return value;
};

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const getRelayFromHint = (hint) => {
  if (!hint) return "";
  let relay = /^wss?:\/\//i.test(hint) ? hint : `wss://${hint}`;
  try {
    let url = new URL(relay);
    return url.hostname.includes(".") ? relay : "";
  } catch {
    return "";
  }
};

const getOwner = (owner) => {
  if (owner.startsWith("npub1") || owner.startsWith("nprofile1")) {
    try {
      let decoded = nip19.decode(owner);
      if (decoded.type === "npub") return { pubkey: decoded.data };
      if (decoded.type === "nprofile")
        return { pubkey: decoded.data.pubkey, relays: decoded.data.relays || [] };
    } catch {
      return null;
    }
    return null;
  }
  if (NIP05_REGEX.test(owner)) return { nip05: owner.toLowerCase() };
  return null;
};

const getRefFromNaddr = (naddr, url) => {
  try {
    let decoded = nip19.decode(naddr);
    if (decoded.type !== "naddr" || decoded.data.kind !== GIT_REPO_KIND) return null;
    if (!decoded.data.identifier) return null;
    return {
      url,
      pubkey: decoded.data.pubkey,
      nip05: "",
      d: decoded.data.identifier,
      relays: decoded.data.relays || [],
    };
  } catch {
    return null;
  }
};

const computeGitRef = (token) => {
  let match = token.match(NOSTR_GIT_REGEX);
  if (!match) return null;
  let path = match[1].replace(/[.,;:!?]+$/, "");
  let url = `nostr://${path}`;
  let parts = path.split("/").filter(Boolean);
  let ref = null;
  if (parts.length === 1 && parts[0].startsWith("naddr1"))
    ref = getRefFromNaddr(parts[0], url);
  if (parts.length === 2 || parts.length === 3) {
    let owner = getOwner(parts[0]);
    let d = safeDecode(parts[parts.length - 1]);
    let relay = parts.length === 3 ? getRelayFromHint(safeDecode(parts[1])) : "";
    if (owner && d && !/^\.+$/.test(d) && (parts.length === 2 || relay))
      ref = {
        url,
        pubkey: owner.pubkey || "",
        nip05: owner.nip05 || "",
        d,
        relays: [...(relay ? [relay] : []), ...(owner.relays || [])],
      };
  }
  if (!ref) return null;
  let start = token.indexOf(match[0]);
  return {
    ...ref,
    prefix: token.slice(0, start),
    suffix: token.slice(start + url.length),
  };
};

export const parseNostrGitURL = (token) => {
  if (!token || !token.includes("nostr://")) return null;
  if (parsedRefs.has(token)) return parsedRefs.get(token);
  return remember(parsedRefs, token, computeGitRef(token), MAX_PARSED);
};

export const getGitRefFromNaddr = (addr) => {
  if (!addr || !addr.startsWith("naddr1")) return null;
  let key = `naddr:${addr}`;
  if (parsedRefs.has(key)) return parsedRefs.get(key);
  return remember(parsedRefs, key, getRefFromNaddr(addr, `nostr://${addr}`), MAX_PARSED);
};

export const getGitRefKey = (ref) => `${ref.pubkey || ref.nip05}:${ref.d}`;

export const shortenGitURL = (url) =>
  url.replace(/(npub1|naddr1|nprofile1)([a-z0-9]+)/i, (_, prefix, rest) =>
    rest.length > 14 ? `${prefix}${rest.slice(0, 4)}…${rest.slice(-7)}` : `${prefix}${rest}`,
  );

const normalizeRelay = (url) => url.replace(/\/+$/, "").toLowerCase();

const getTag = (event, name) => event?.tags.find((tag) => tag[0] === name);

const getTagValues = (event, name) =>
  (event?.tags || [])
    .filter((tag) => tag[0] === name)
    .flatMap((tag) => tag.slice(1))
    .filter(Boolean);

const toCodeHostURL = (value) => {
  if (!value) return "";
  let url = value.trim();
  let ssh = url.match(/^git@([^:]+):(.+)$/);
  if (ssh) url = `https://${ssh[1]}/${ssh[2]}`;
  try {
    let parsed = new URL(url);
    let host = parsed.hostname.replace(/^www\./, "");
    if (!CODE_HOSTS.includes(host)) return "";
    let path = parsed.pathname.replace(/\.git$/, "").replace(/\/+$/, "");
    if (path.split("/").filter(Boolean).length < 2) return "";
    return `https://${host}${path}`;
  } catch {
    return "";
  }
};

const isHttpURL = (value) => /^https?:\/\/[^\s]+$/i.test(value || "");

const getParsedRepo = (repoEvent, stateEvent, pubkey, d) => {
  let clone = getTagValues(repoEvent, "clone");
  let web = getTagValues(repoEvent, "web").filter(isHttpURL);
  let codeHostURL = [
    ...getTagValues(repoEvent, "source"),
    ...web,
    ...clone,
  ]
    .map(toCodeHostURL)
    .find(Boolean) || "";
  let website = web.find(
    (url) => !toCodeHostURL(url) && !url.includes("gitworkshop.dev"),
  ) || "";
  let head = getTag(stateEvent, "HEAD")?.[1] || "";
  let npub = nip19.npubEncode(pubkey);
  return {
    pubkey,
    d,
    name: getTag(repoEvent, "name")?.[1] || d,
    description: getTag(repoEvent, "description")?.[1] || "",
    tags: [...new Set(getTagValues(repoEvent, "t"))],
    branch: head.startsWith("ref: refs/heads/") ? head.replace("ref: refs/heads/", "") : "",
    servers: clone.length,
    codeHostURL,
    codeHost: codeHostURL ? new URL(codeHostURL).hostname : "",
    website,
    repoURL: `https://gitworkshop.dev/${npub}/${encodeURIComponent(d)}`,
  };
};

const queryRepoEvents = (pubkey, d, hints) =>
  new Promise((resolve) => {
    let latest = {};
    let sub = null;
    let done = false;
    let grace = null;
    let deadline = null;
    const stopSub = () => {
      if (!sub) return;
      try {
        sub.start = () => null;
      } catch {}
      try {
        sub.stop();
      } catch {}
    };
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(grace);
      clearTimeout(deadline);
      stopSub();
      resolve(latest);
    };
    const onEvent = (event) => {
      let raw = event.rawEvent ? event.rawEvent() : event;
      if (raw.pubkey !== pubkey || getTag(raw, "d")?.[1] !== d) return;
      if (!latest[raw.kind] || latest[raw.kind].created_at < raw.created_at)
        latest[raw.kind] = raw;
      if (!latest[GIT_REPO_KIND]) return;
      clearTimeout(grace);
      grace = setTimeout(finish, latest[GIT_STATE_KIND] ? FULL_GRACE : STATE_GRACE);
    };
    let gitRelays = [...new Set([...hints, ...GIT_RELAYS].map(normalizeRelay))];
    let eosedRelays = new Set();
    let platformEosed = false;
    const finishWhenAnswered = () => {
      if (latest[GIT_REPO_KIND] || !platformEosed) return;
      if (gitRelays.every((url) => eosedRelays.has(url))) finish();
    };
    try {
      sub = ndkInstance.subscribe(
        [{ kinds: [GIT_REPO_KIND, GIT_STATE_KIND], authors: [pubkey], "#d": [d] }],
        {
          groupable: false,
          closeOnEose: false,
          cacheUsage: "CACHE_FIRST",
          relayUrls: [...new Set([...gitRelays, ...relaysOnPlatform])],
        },
        {
          onEvent,
          onEose: () => {
            platformEosed = true;
            finishWhenAnswered();
          },
        },
      );
      let eoseReceived = sub.eoseReceived.bind(sub);
      sub.eoseReceived = (relay) => {
        eosedRelays.add(normalizeRelay(relay.url));
        eoseReceived(relay);
        finishWhenAnswered();
      };
    } catch {
      finish();
      return;
    }
    if (done) {
      stopSub();
      return;
    }
    deadline = setTimeout(finish, FETCH_DEADLINE);
  });

export const getCachedGitRepo = (ref) => {
  let key = getGitRefKey(ref);
  let entry = repoCache.get(key);
  if (!entry) return undefined;
  if (!entry.repo && Date.now() - entry.at > MISS_TTL) {
    repoCache.delete(key);
    return undefined;
  }
  return entry.repo;
};

export const fetchGitRepo = (ref) => {
  let key = getGitRefKey(ref);
  let cached = getCachedGitRepo(ref);
  if (cached !== undefined) return Promise.resolve(cached);
  if (inflight.has(key)) return inflight.get(key);
  let promise = (async () => {
    let repo = null;
    try {
      let pubkey = ref.pubkey || (ref.nip05 ? await getAuthPubkeyFromNip05(ref.nip05) : "");
      if (pubkey) {
        let events = await queryRepoEvents(pubkey, ref.d, ref.relays || []);
        if (events[GIT_REPO_KIND])
          repo = getParsedRepo(events[GIT_REPO_KIND], events[GIT_STATE_KIND], pubkey, ref.d);
      }
    } catch {
      repo = null;
    }
    remember(repoCache, key, { repo, at: Date.now() }, MAX_REPOS);
    inflight.delete(key);
    return repo;
  })();
  inflight.set(key, promise);
  return promise;
};
