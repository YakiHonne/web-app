import { useEffect, useState, useSyncExternalStore } from "react";
import {
  getStatusEvent,
  isExpired,
  parseStatus,
  requestStatus,
  subscribeToStatuses,
} from "@/Helpers/UserStatus";

// setTimeout breaks above about 24 days.
const MAX_TIMER = 2 ** 31 - 1;

/**
 * The current status of an author, or null. Lookups are batched; `maxStale`
 * asks again sooner, for the profile page. An expired status disappears at
 * its expiry, also while the page stays open.
 */
export default function useUserStatus(pubkey, maxStale) {
  const event = useSyncExternalStore(
    subscribeToStatuses,
    () => getStatusEvent(pubkey),
    () => null,
  );
  const [, setTick] = useState(0);

  useEffect(() => {
    requestStatus(pubkey, maxStale);
  }, [pubkey, maxStale]);

  const status = parseStatus(event);
  const expiresAt = status?.expiresAt || 0;

  useEffect(() => {
    if (!expiresAt) return;
    const wait = expiresAt * 1000 - Date.now();
    if (wait <= 0) return;
    const timer = setTimeout(
      () => setTick((prev) => prev + 1),
      Math.min(wait + 50, MAX_TIMER),
    );
    return () => clearTimeout(timer);
  }, [expiresAt]);

  return status && !isExpired(status) ? status : null;
}
