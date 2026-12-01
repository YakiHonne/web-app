import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const COLUMNS = 8;
const CELL = 40;

/** The emoji packs of the user, one section with a title for each. */
export default function EmojiPanel({ groups, target, height, onActive, onSelect }) {
  const { t } = useTranslation();
  const scrollRef = useRef(null);
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();

  const sections = useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          title: group.title || t("AEmBSgL"),
          emojis: search
            ? group.emojis.filter(({ shortcode }) =>
                shortcode.toLowerCase().includes(search),
              )
            : group.emojis,
        }))
        .filter(({ emojis }) => emojis.length > 0),
    [groups, search, t],
  );

  const getSections = () => [...(scrollRef.current?.children || [])];

  useEffect(() => {
    setQuery("");
    const frame = requestAnimationFrame(() => {
      const section = getSections().find(
        ({ dataset }) => dataset.key === target.key,
      );
      if (section) scrollRef.current.scrollTop = section.offsetTop;
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  const handleScroll = () => {
    if (search) return;
    const top = scrollRef.current.scrollTop + 10;
    const current = getSections()
      .filter((section) => section.offsetTop <= top)
      .pop();
    if (current?.dataset.key) onActive(current.dataset.key);
  };

  return (
    <div className="emoji-panel" style={{ height }}>
      <input
        type="search"
        className="if ifs-full"
        placeholder={t("Ap6NR3x")}
        aria-label={t("Ap6NR3x")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="emoji-panel-scroll" ref={scrollRef} onScroll={handleScroll}>
        {sections.map((section) => (
          <Section
            key={section.key}
            section={section}
            root={scrollRef}
            onSelect={onSelect}
          />
        ))}
        {sections.length === 0 && (
          <p className="gray-c p-centered">{t("A5BPCrj")}</p>
        )}
      </div>
    </div>
  );
}

// Lists can hold thousands of emojis: sections out of view keep their height
// but draw nothing.
const Section = ({ section, root, onSelect }) => {
  const ref = useRef(null);
  const [isNear, setIsNear] = useState(false);
  const { key, title, emojis } = section;

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setIsNear(entry.isIntersecting),
      { root: root.current, rootMargin: "400px 0px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [root]);

  return (
    <div data-key={key} ref={ref}>
      <p className="emoji-panel-title" dir="auto">
        {title}
      </p>
      <div
        className="emoji-panel-grid"
        style={{ minHeight: Math.ceil(emojis.length / COLUMNS) * CELL }}
      >
        {isNear &&
          emojis.map((emoji, index) => (
            <button
              key={`${emoji.shortcode}-${index}`}
              type="button"
              aria-label={emoji.shortcode}
              title={`:${emoji.shortcode}:`}
              onClick={() => onSelect(`:${emoji.shortcode}:`, emoji)}
            >
              <img src={emoji.url} alt="" loading="lazy" />
            </button>
          ))}
      </div>
    </div>
  );
};
