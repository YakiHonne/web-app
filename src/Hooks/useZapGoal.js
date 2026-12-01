import { useEffect, useMemo, useState } from "react";
import { ndkInstance } from "@/Helpers/NDKInstance";
import {
  fetchOlderReceipts,
  fetchLatestGoalTag,
  fetchZapGoal,
  getGoalTag,
  getGoalQueryRelays,
  getReceiptFilters,
  getReceiptSigners,
  isGoalEnded,
  sumReceipts,
} from "@/Helpers/ZapGoals";
import { getArchiveNdk } from "@/Helpers/utils/fetchEvents";

/** The post carrying the goal tag of its newest version. */
export function usePostWithLatestGoal(post) {
  const [latest, setLatest] = useState({ id: "", tag: null });

  useEffect(() => {
    if (!post?.id) return;
    let cancelled = false;
    fetchLatestGoalTag(post).then((tag) => {
      if (!cancelled) setLatest({ id: post.id, tag });
    });
    return () => {
      cancelled = true;
    };
  }, [post?.id]);

  return useMemo(() => {
    if (!post?.id || latest.id !== post.id) return post;
    const known = getGoalTag(post);
    if (known?.[1] === latest.tag?.[1]) return post;
    return {
      ...post,
      tags: [
        ...(post.tags || []).filter((tag) => tag[0] !== "goal"),
        ...(latest.tag ? [latest.tag] : []),
      ],
    };
  }, [post, latest]);
}

/** Loads a goal by id. */
export function useGoalById(id, relayHint) {
  const [goal, setGoal] = useState(null);
  useEffect(() => {
    let cancelled = false;
    setGoal(null);
    if (!id) return;
    fetchZapGoal(id, relayHint).then((data) => {
      if (!cancelled) setGoal(data);
    });
    return () => {
      cancelled = true;
    };
  }, [id, relayHint]);
  return goal;
}

const EMPTY_PROGRESS = { raised: 0, zappers: [], status: "loading" };
const NO_SIGNERS = new Map();
// Some relays answer very late: the bar starts without them and grows later.
const MAX_WAIT = 4000;
const NEWEST_WAIT = 6000;

/**
 * Progress of a goal, updated live.
 * status: "loading" | "ready" | "unverified" (receipts cannot be checked)
 */
export default function useZapGoalProgress(goal) {
  const [progress, setProgress] = useState(EMPTY_PROGRESS);
  const [recipients, setRecipients] = useState(NO_SIGNERS);
  const [isEnded, setIsEnded] = useState(isGoalEnded(goal));

  useEffect(() => {
    setIsEnded(isGoalEnded(goal));
    if (!goal?.closedAt || isGoalEnded(goal)) return;
    const interval = setInterval(() => {
      if (!isGoalEnded(goal)) return;
      setIsEnded(true);
      clearInterval(interval);
    }, 15000);
    return () => clearInterval(interval);
  }, [goal]);

  useEffect(() => {
    if (!goal) return;
    let cancelled = false;
    let subs = [];
    let signers = null;
    let canShowEmpty = false;
    let updateTimer = null;
    const receipts = new Map();
    const checked = new Map();
    setProgress(EMPTY_PROGRESS);
    setRecipients(NO_SIGNERS);

    const update = () => {
      updateTimer = null;
      if (cancelled || !signers) return;
      const sum = sumReceipts([...receipts.values()], goal, signers, checked);
      if (sum.raised > 0 || canShowEmpty)
        setProgress({ ...sum, status: "ready" });
    };
    const onReceipt = (receipt) => {
      if (cancelled || receipts.has(receipt.id)) return;
      receipts.set(receipt.id, receipt);
      if (!updateTimer) updateTimer = setTimeout(update, 100);
    };

    const load = async () => {
      const startedAt = Date.now();
      const options = {
        groupable: false,
        closeOnEose: false,
        cacheUsage: "ONLY_RELAY",
      };
      const handlers = { onEvent: (event) => onReceipt(event.rawEvent()) };
      subs = [
        ndkInstance.subscribe(
          getReceiptFilters(goal),
          { ...options, relayUrls: getGoalQueryRelays(goal) },
          handlers,
        ),
        getArchiveNdk().subscribe(getReceiptFilters(goal), options, handlers),
      ];
      const waitUntil = (delay) =>
        new Promise((resolve) =>
          setTimeout(resolve, Math.max(startedAt + delay - Date.now(), 0)),
        );
      signers = await getReceiptSigners(goal);
      if (cancelled) return;
      if (!signers) {
        subs.forEach((sub) => sub.stop());
        setProgress({ ...EMPTY_PROGRESS, status: "unverified" });
        return;
      }
      setRecipients(signers);
      update();
      await waitUntil(MAX_WAIT);
      canShowEmpty = true;
      update();
      await waitUntil(NEWEST_WAIT);
      if (!cancelled)
        await fetchOlderReceipts(goal, [...receipts.values()], onReceipt);
    };
    load();

    return () => {
      cancelled = true;
      clearTimeout(updateTimer);
      subs.forEach((sub) => sub.stop());
    };
  }, [goal]);

  return { ...progress, recipients, isEnded };
}
