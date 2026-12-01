const listeners = new Set();

export const onOpenEmojiPacks = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Opens the emoji packs window on "mine", "following" or "new". */
export const openEmojiPacks = (tab = "mine") =>
  listeners.forEach((listener) => listener(tab));
