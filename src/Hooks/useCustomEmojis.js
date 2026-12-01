import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useSelector } from "react-redux";
import {
  EMPTY_EMOJIS,
  getEmojisState,
  loadCustomEmojis,
  subscribeToEmojis,
} from "@/Helpers/CustomEmojis";

const getServerState = () => EMPTY_EMOJIS;

/** The custom emojis of the connected account. */
export default function useCustomEmojis(enabled = true) {
  const pubkey = useSelector((state) => state.userKeys?.pub) || "";
  const account = enabled ? pubkey : "";
  const getState = useCallback(() => getEmojisState(account), [account]);

  useEffect(() => {
    loadCustomEmojis(account);
  }, [account]);

  return useSyncExternalStore(subscribeToEmojis, getState, getServerState);
}
