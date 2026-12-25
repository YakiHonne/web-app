import { defaultSchema } from "rehype-sanitize";

/**
 * Allow-list for HTML that comes from article content (any author can publish
 * an article, so this content is untrusted).
 *
 * Starts from the GitHub-style default of rehype-sanitize, which already drops
 * script, style, iframe, object, embed, form, every on* handler, srcdoc and
 * javascript:/data: URLs, then adds only what articles written on YakiHonne use:
 * underline, highlight (mark), video/audio players, nostr: links and the two data attributes that
 * remarkNostrEntities puts on embeds.
 */
const MEDIA_URL_PROTOCOLS = ["http", "https"];

export const articleSanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames || []), "u", "mark", "video", "audio"],
  attributes: {
    ...defaultSchema.attributes,
    div: [...(defaultSchema.attributes?.div || []), "dataNostrAddr"],
    span: [...(defaultSchema.attributes?.span || []), "dataNostrInline"],
    video: [
      "src",
      "poster",
      "controls",
      "muted",
      "loop",
      "playsInline",
      "preload",
      "width",
      "height",
    ],
    audio: ["src", "controls", "loop", "preload"],
    source: [...(defaultSchema.attributes?.source || []), "src", "type"],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: [...(defaultSchema.protocols?.href || []), "nostr"],
    src: MEDIA_URL_PROTOCOLS,
    poster: MEDIA_URL_PROTOCOLS,
  },
};
