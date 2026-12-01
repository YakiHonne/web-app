import React, { useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import Icon from "@/Components/Icon";
import Overlay from "@/Components/Overlay";
import Button from "@/Components/UI/Button";
import { setToast } from "@/Store/Slides/Publishers";
import { FileUpload } from "@/Helpers/Helpers";
import { parseEmojiPack, publishEmojiPack } from "@/Helpers/CustomEmojis";
import DeleteEmojiPack from "./DeleteEmojiPack";
import { MAX_EMOJI_SIZE, prepareEmojiImage } from "@/Helpers/EmojiImages";

const SHORTCODE = /^[a-zA-Z0-9_-]+$/;
const MAX_EMOJIS_PER_PACK = 200;
let lastId = 0;

const toRow = ({ shortcode, url }) => ({ id: ++lastId, shortcode, url });

const getNameFromFile = (file, taken) => {
  const base =
    file.name
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "emoji";
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base}_${i}`;
  taken.add(name);
  return name;
};

export default function EditEmojiPack({ base, exit, onDone }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const userKeys = useSelector((state) => state.userKeys);
  const inputRef = useRef(null);
  const [title, setTitle] = useState(base ? parseEmojiPack(base).title : "");
  const [rows, setRows] = useState(
    base ? parseEmojiPack(base).emojis.map(toRow) : [],
  );
  const [uploading, setUploading] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const warn = (key, params) =>
    dispatch(setToast({ type: 2, desc: t(key, params) }));

  const addFiles = async (e) => {
    const files = [...e.target.files]
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, Math.max(MAX_EMOJIS_PER_PACK - rows.length, 0));
    e.target.value = "";
    const taken = new Set(rows.map(({ shortcode }) => shortcode));
    setUploading(files.length);
    for (const file of files) {
      const image = await prepareEmojiImage(file);
      if (image.size > MAX_EMOJI_SIZE)
        warn("AEmMLaI", { name: file.name, max: MAX_EMOJI_SIZE / 1024 / 1024 });
      else {
        const result = await FileUpload({ file: image, userKeys });
        const url = typeof result === "string" ? result : result?.url;
        if (url)
          setRows((prev) => [
            ...prev,
            toRow({ shortcode: getNameFromFile(file, taken), url }),
          ]);
      }
      setUploading((prev) => prev - 1);
    }
  };

  const publish = async () => {
    const names = rows.map(({ shortcode }) => shortcode);
    if (!title.trim()) return warn("AEmNNaR");
    if (rows.length === 0) return warn("AEmOImR");
    if (names.some((name) => !SHORTCODE.test(name))) return warn("AEmPNaI");
    if (new Set(names).size !== names.length) return warn("AEmQNaU");
    setIsLoading(true);
    const event = await publishEmojiPack({
      title: title.trim(),
      emojis: rows,
      base,
    });
    setIsLoading(false);
    if (!event) return warn("AEmRPuF");
    dispatch(setToast({ type: 1, desc: t("AEmSPuS") }));
    onDone();
  };

  return (
    <Overlay exit={exit} width={640}>
      <div className="article-publish">
        {showDelete && (
          <DeleteEmojiPack
            pack={parseEmojiPack(base)}
            exit={() => setShowDelete(false)}
            onDeleted={onDone}
          />
        )}
        <div className="article-publish-section" style={{ gap: "16px" }}>
          <div className="fit-container fx-scattered">
            <h3>{t(base ? "AEmTEdP" : "AEmDCrP")}</h3>
            {base && (
              <Button
                label={t("Almq94P")}
                type="gst-red"
                onClick={() => setShowDelete(true)}
                disabled={isLoading}
              />
            )}
          </div>
          <input
            type="text"
            className="if ifs-full"
            placeholder={t("AEmUPaN")}
            aria-label={t("AEmUPaN")}
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isLoading}
          />
        </div>
        <div className="article-publish-section">
          {rows.map((row) => (
            <div key={row.id} className="emoji-edit-row">
              <img src={row.url} alt="" />
              <input
                type="text"
                className="if ifs-full"
                aria-label={t("AEmVEmN")}
                placeholder={t("AEmVEmN")}
                value={row.shortcode}
                maxLength={60}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((item) =>
                      item.id === row.id
                        ? { ...item, shortcode: e.target.value }
                        : item,
                    ),
                  )
                }
                disabled={isLoading}
              />
              <button
                type="button"
                className="emoji-strip-btn"
                aria-label={t("AzkTxuy")}
                title={t("AzkTxuy")}
                disabled={isLoading}
                onClick={() =>
                  setRows((prev) => prev.filter((item) => item.id !== row.id))
                }
              >
                <Icon name="trash" size={20} />
              </button>
            </div>
          ))}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: "none" }}
            onChange={addFiles}
          />
          <Button
            label={
              uploading > 0 ? t("AEmWUpL", { count: uploading }) : t("AEmXAdI")
            }
            type="gray"
            full
            onClick={() => inputRef.current?.click()}
            loading={uploading > 0}
            disabled={isLoading || rows.length >= MAX_EMOJIS_PER_PACK}
          />
        </div>
        <div className="article-publish-section">
          <div className="fit-container fx-centered fx-wrap" style={{ gap: "12px" }}>
            <Button
              label={t("AB4BSCe")}
              type="gray"
              style={{ flex: "1 1 160px" }}
              onClick={exit}
              disabled={isLoading}
            />
            <Button
              label={t("As7IjvV")}
              style={{ flex: "1 1 160px" }}
              onClick={publish}
              loading={isLoading}
              disabled={uploading > 0}
            />
          </div>
        </div>
      </div>
    </Overlay>
  );
}
