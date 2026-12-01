import { useEffect, useMemo, useState } from "react";
import {
  getReceiptSigners,
  getValidReceiptZap,
} from "@/Helpers/ZapGoals";
import { getArchiveNdk } from "@/Helpers/utils/fetchEvents";

const LISTEN_FOR = 20000;

/**
 * Adds an article's older zaps to its stats. Old receipts are often gone from
 * our relays, so they are read from archive relays and checked like goal zaps.
 */
export default function useArchivedZaps(aTag, pubkey, postActions) {
  const [archived, setArchived] = useState([]);

  useEffect(() => {
    setArchived([]);
    if (!aTag || aTag.split(":")[1] !== pubkey) return;
    let cancelled = false;
    let signers = null;
    let timer = null;
    const article = {
      id: "",
      pubkey,
      aTag,
      relays: [],
      beneficiaries: [pubkey],
      closedAt: null,
    };
    const receipts = new Map();
    const zaps = new Map();

    const update = () => {
      timer = null;
      if (cancelled || !signers) return;
      const before = zaps.size;
      for (const [id, receipt] of receipts) {
        receipts.delete(id);
        const zap = getValidReceiptZap(receipt, article, signers);
        if (!zap?.id || !zap.pubkey || zaps.has(zap.invoice)) continue;
        zaps.set(zap.invoice, {
          id: zap.id,
          pubkey: zap.pubkey,
          content: zap.content,
          amount: zap.sats,
          created_at: receipt.created_at,
        });
      }
      if (zaps.size > before) setArchived([...zaps.values()]);
    };

    const sub = getArchiveNdk().subscribe(
      [{ kinds: [9735], "#a": [aTag], limit: 500 }],
      {
        groupable: false,
        closeOnEose: false,
        cacheUsage: "ONLY_RELAY",
      },
      {
        onEvent: (event) => {
          const raw = event.rawEvent();
          receipts.set(raw.id, raw);
          if (!timer) timer = setTimeout(update, 100);
        },
      },
    );
    // NDK reports EOSE before slow relays answer, so the time decides.
    const stopTimer = setTimeout(() => sub.stop(), LISTEN_FOR);
    getReceiptSigners(article).then((data) => {
      if (cancelled) return;
      if (!data) return sub.stop();
      signers = data;
      update();
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(stopTimer);
      sub.stop();
    };
  }, [aTag, pubkey]);

  return useMemo(() => {
    const known = new Set(postActions.zaps.zaps.map((zap) => zap.id));
    const missing = archived.filter((zap) => !known.has(zap.id));
    if (missing.length === 0) return postActions;
    return {
      ...postActions,
      zaps: {
        ...postActions.zaps,
        total:
          postActions.zaps.total +
          missing.reduce((total, zap) => total + zap.amount, 0),
        zaps: [...postActions.zaps.zaps, ...missing],
      },
    };
  }, [postActions, archived]);
}
