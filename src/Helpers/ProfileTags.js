import { relaysOnPlatform } from "@/Content/Relays";
import { store } from "@/Store/Store";
import { fetchEvents } from "@/Helpers/utils/fetchEvents";

/**
 * Tags of the newest profile event. Publishing a profile without them breaks
 * custom emojis in the name and linked identities.
 */
export const getProfileTags = async (pubkey) => {
  if (!pubkey) return [];
  const events = await fetchEvents([{ kinds: [0], authors: [pubkey] }], {
    relays: [
      ...new Set([...(store.getState().userRelays || []), ...relaysOnPlatform]),
    ],
    cacheUsage: "PARALLEL",
    timeout: 4000,
    settle: 800,
  });
  const latest = events
    .filter((event) => event.pubkey === pubkey)
    .sort((a, b) => b.created_at - a.created_at)[0];
  return latest ? latest.tags.map((tag) => [...tag]) : [];
};
