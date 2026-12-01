const SHORTCODE = /:([a-zA-Z0-9_+-]+):/g;

const isHttpUrl = (url) => {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

/** The custom emojis of an event, as { shortcode: image url }. */
export const getEmojiMap = (tags) => {
  let map = null;
  for (const tag of tags || []) {
    if (tag[0] !== "emoji" || !tag[1] || !isHttpUrl(tag[2])) continue;
    if (!map) map = {};
    map[tag[1]] = tag[2];
  }
  return map;
};

/**
 * Splits a text into strings and { shortcode, url } parts. A shortcode that is
 * not in the map stays in the text, and its last colon can open the next one.
 */
export const splitByEmojis = (text, map) => {
  if (!map || !text || !text.includes(":")) return [text];
  const regex = new RegExp(SHORTCODE);
  const parts = [];
  let last = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const shortcode = match[1];
    if (!Object.hasOwn(map, shortcode)) {
      regex.lastIndex -= 1;
      continue;
    }
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push({ shortcode, url: map[shortcode] });
    last = regex.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
};

export const hasShortcode = (text) => new RegExp(SHORTCODE).test(text || "");

/** A list of emojis as { shortcode: image url }. */
export const getEmojiMapOf = (emojis) =>
  Object.fromEntries(emojis.map(({ shortcode, url }) => [shortcode, url]));

/** One emoji tag per custom emoji used in the text. */
export const getEmojiTagsOfText = (text, emojis) => {
  const known = new Map(emojis.map((emoji) => [emoji.shortcode, emoji]));
  const map = getEmojiMapOf(emojis);
  const used = new Set(
    (text || "")
      .split(/\s+/)
      // Same as the renderer: links are never searched for emojis.
      .filter((word) => !word.includes("://"))
      .flatMap((word) => splitByEmojis(word, map))
      .filter((part) => typeof part === "object")
      .map((part) => part.shortcode),
  );
  return [...used].map((shortcode) => getEmojiTag(known.get(shortcode)));
};

export const getEmojiTag = ({ shortcode, url, pack }) => [
  "emoji",
  shortcode,
  url,
  ...(pack ? [pack] : []),
];

/** What a kind 7 shows: an image url for a custom emoji, text otherwise. */
export const getReactionContent = (event) => {
  const content = event?.content || "";
  if (!content.includes(":")) return content;
  return getEmojiMap(event.tags)?.[content.slice(1, -1)] || "+";
};
