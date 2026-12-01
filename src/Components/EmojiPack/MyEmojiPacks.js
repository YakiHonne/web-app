import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import Spinner from "@/Components/Spinner";
import Button from "@/Components/UI/Button";
import useCustomEmojis from "@/Hooks/useCustomEmojis";
import { fetchOwnPacks, parseEmojiPack } from "@/Helpers/CustomEmojis";
import EmojiGrid from "./EmojiGrid";
import EmojiPackActions from "./EmojiPackActions";
import EmojiPackCard from "./EmojiPackCard";

const getIdentifier = (address) => address.split(":").slice(2).join(":");

export default function MyEmojiPacks({ onBrowse, onEdit }) {
  const { t } = useTranslation();
  const pubkey = useSelector((state) => state.userKeys?.pub);
  const { packs, missing, singles, isLoaded } = useCustomEmojis();
  const [own, setOwn] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetchOwnPacks(pubkey).then((events) => {
      if (!cancelled) setOwn(events);
    });
    return () => {
      cancelled = true;
    };
  }, [pubkey]);

  const ownByAddress = new Map(
    own.map((event) => [parseEmojiPack(event).address, event]),
  );
  const inList = new Set(packs.map(({ address }) => address));
  const unlisted = [...ownByAddress.keys()]
    .filter((address) => !inList.has(address) && !missing.includes(address))
    .map((address) => parseEmojiPack(ownByAddress.get(address)));
  const isEmpty =
    packs.length + missing.length + singles.length + unlisted.length === 0;

  const getActions = (pack) =>
    ownByAddress.has(pack.address) && (
      <Button
        label={t("AsXohpb")}
        type="gray"
        onClick={() => onEdit(ownByAddress.get(pack.address))}
      />
    );

  return (
    <div className="article-publish-section">
      {packs.map((pack) => (
        <EmojiPackCard key={pack.address} pack={pack} actions={getActions(pack)} />
      ))}
      {missing.map((address) => (
        <div
          key={address}
          className="fit-container fx-scattered fx-wrap sc-s-18 emoji-pack"
          style={{ flexDirection: "row" }}
        >
          <div className="emoji-pack-text">
            <p dir="auto">{getIdentifier(address)}</p>
            <p className="gray-c">{t(isLoaded ? "AEm7NoT" : "AKvHyxG")}</p>
          </div>
          <EmojiPackActions pack={{ address }} />
        </div>
      ))}
      {singles.length > 0 && (
        <div className="fit-container fx-centered fx-col fx-start-v sc-s-18 emoji-pack">
          <p>{t("AEmBSgL")}</p>
          <EmojiGrid emojis={singles} max={24} />
        </div>
      )}
      {unlisted.length > 0 && (
        <>
          <p className="gray-c">{t("AEmICrB")}</p>
          {unlisted.map((pack) => (
            <EmojiPackCard
              key={pack.address}
              pack={pack}
              actions={getActions(pack)}
            />
          ))}
        </>
      )}
      {isEmpty && isLoaded && (
        <div className="fit-container fx-centered fx-col box-pad-v-m" style={{ gap: "16px" }}>
          <p className="gray-c p-centered">{t("AEmCEmP")}</p>
          <Button label={t("AEmJBrP")} onClick={onBrowse} />
        </div>
      )}
      {isEmpty && !isLoaded && (
        <div className="fit-container fx-centered box-pad-v-m">
          <Spinner size={32} />
        </div>
      )}
    </div>
  );
}
