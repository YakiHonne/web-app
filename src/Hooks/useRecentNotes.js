import { getEmbeddedRepost, getParsedNote } from "@/Helpers/ClientHelpers";
import { getSubData } from "@/Helpers/Controlers";
import { saveUsers } from "@/Helpers/DB";
import { filterContent } from "@/Helpers/Encryptions";
import { ndkInstance } from "@/Helpers/NDKInstance";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";

export default function useRecentNotes(
  filter,
  contentFrom,
  since,
  selectedFilter,
  kind = "notes"
) {
  const { userMutedList } = useSelector((state) => state.userMutedList);
  const [recentNotes, setRecentNotes] = useState([]);

  const getPubkey = (event) => {
    if (event.kind === 6 || event.kind === 16) {
      let parsedNote = getEmbeddedRepost(event);
      if (parsedNote) return [...new Set([parsedNote.pubkey, event.pubkey])];
      let pTag = event.tags.find((tag) => tag[0] === "p" && tag[1]);
      return pTag ? [...new Set([pTag[1], event.pubkey])] : false;
    }
    return event.pubkey;
  };

  useEffect(() => {
    let notes = [];
    let pubkeys = [];
    let subscription;
    let isEose = false;
    let fetchData = () => {
      let ndk = filter.ndk || ndkInstance;
      subscription = ndk.subscribe(
        [{ ...filter.filter[0], since }],
        {
          groupable: false,
          skipValidation: true,
          skipVerification: true,
          relayUrls: filter.relays,
        },
        {
          onEvent(event) {
            if (
              [1, 6, 16, 1111, 9802].includes(event.kind) &&
              (event.content || event.kind === 9802) &&
              !userMutedList.includes(event.pubkey)
            ) {
              let parsedNote = getParsedNote(event);
              if (!parsedNote) return;
              pubkeys.push(getPubkey(event));
              if (contentFrom !== "recent_with_replies") {
                if (!parsedNote.isComment) {
                  if (isEose) {
                    setRecentNotes((prev) => [
                      ...prev,
                      ...filterContent(selectedFilter, [parsedNote]),
                    ]);
                    if (pubkeys.length <= 3) {
                      saveUsers(pubkeys.slice(0, 3));
                    }
                  } else notes.push(parsedNote);
                }
              } else {
                if (isEose) {
                  setRecentNotes((prev) => [
                    ...prev,
                    ...filterContent(selectedFilter, [parsedNote]),
                  ]);
                } else notes.push(parsedNote);
              }
            }
          },
          onEose() {
            isEose = true;
            saveUsers(pubkeys.slice(0, 3));
            setRecentNotes((prev) => [
              ...prev,
              ...filterContent(selectedFilter, notes),
            ]);
          },
        }
      );
    };

    setRecentNotes([]);
    if (
      filter.filter.length > 0 &&
      typeof since !== "undefined" &&
      ["all", "notes"].includes(kind)
    ) {
      fetchData();
    }
    return () => {
      subscription && subscription.stop();
    };
  }, [since, contentFrom]);

  return { recentNotes };
}
