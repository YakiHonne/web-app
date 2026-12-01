import NDK from "@nostr-dev-kit/ndk";
import { ndkInstance } from "@/Helpers/NDKInstance";

// Read only. Old events are often gone from the relays they were sent to.
const ARCHIVE_RELAYS = [
  "wss://relay.ditto.pub",
  "wss://yabu.me",
  "wss://relay.primal.net",
];

let archiveNdk = null;
let archiveReady = Promise.resolve();
// How long a first request waits for the archive relays to connect.
const ARCHIVE_CONNECT_WAIT = 2500;

/**
 * Archive relays have their own NDK. ndkInstance hands every event to all
 * matching subscriptions and to its cache, where other counters would pick up
 * receipts they do not verify.
 */
export const getArchiveNdk = () => {
  if (!archiveNdk) {
    archiveNdk = new NDK({
      explicitRelayUrls: ARCHIVE_RELAYS,
      enableOutboxModel: false,
    });
    // A request sent before the relays connect is closed as soon as the first
    // one answers, so the others would never be asked.
    archiveReady = archiveNdk.connect(ARCHIVE_CONNECT_WAIT).catch(() => {});
  }
  return archiveNdk;
};

const EOSE_GRACE = 1500;

/**
 * NDK reports EOSE before slow or new relays answered. With `settle` the
 * result waits for them: it resolves that long after the last event, or a
 * moment after EOSE when nothing came.
 */
export const fetchEvents = async (filters, options = {}) => {
  if (options.ndk && options.ndk === archiveNdk) await archiveReady;
  return collectEvents(filters, options);
};

const collectEvents = (
  filters,
  {
    relays = [],
    timeout = 6000,
    cacheUsage = "CACHE_FIRST",
    settle = 0,
    onEvent = () => null,
    ndk = ndkInstance,
  } = {},
) =>
  new Promise((resolve) => {
    const events = new Map();
    let timer = null;
    let settleTimer = null;
    let done = false;
    let sub = null;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(settleTimer);
      try {
        sub?.stop();
      } catch (err) {
        console.log(err);
      }
      resolve([...events.values()]);
    };
    timer = setTimeout(finish, timeout);
    sub = ndk.subscribe(
      filters,
      {
        groupable: false,
        closeOnEose: true,
        cacheUsage,
        ...(relays.length > 0 ? { relayUrls: relays } : {}),
      },
      {
        onEvent: (event) => {
          const raw = event.rawEvent ? event.rawEvent() : event;
          events.set(raw.id, raw);
          onEvent(raw);
          if (!settle) return;
          clearTimeout(settleTimer);
          settleTimer = setTimeout(finish, settle);
        },
        onEose: () => {
          if (!settle) setTimeout(finish, 0);
          else if (!settleTimer) settleTimer = setTimeout(finish, EOSE_GRACE);
        },
      },
    );
    if (done) sub.stop();
  });
