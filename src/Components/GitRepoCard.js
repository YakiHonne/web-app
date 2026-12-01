import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useDispatch } from "react-redux";
import { useTranslation } from "react-i18next";
import { nip19 } from "nostr-tools";
import Icon from "@/Components/Icon";
import UserProfilePic from "@/Components/UserProfilePic";
import useUserProfile from "@/Hooks/useUsersProfile";
import { setToast } from "@/Store/Slides/Publishers";
import {
  fetchGitRepo,
  getCachedGitRepo,
  shortenGitURL,
} from "@/Helpers/GitRepos";

const VISIBLE_TAGS = 4;

const stop = (e) => e.stopPropagation();

const useCopyURL = (url) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  return (e) => {
    e.stopPropagation();
    try {
      navigator.clipboard.writeText(url);
      dispatch(setToast({ type: 1, desc: t("AxBmdge") }));
    } catch {}
  };
};

export function GitRepoChip({ gitRef }) {
  const copyURL = useCopyURL(gitRef.url);
  return (
    <span className="git-repo-chip" title={gitRef.url} onClick={copyURL}>
      <Icon name="git-repo" size={16} isBoldThemeColor />
      <span>{shortenGitURL(gitRef.url)}</span>
    </span>
  );
}

const CloneLine = ({ url }) => {
  const copyURL = useCopyURL(url);
  return (
    <div className="git-repo-clone fx-centered fx-start-h" title={url} onClick={copyURL}>
      <span className="git-repo-mono" style={{ flex: 1 }}>
        {shortenGitURL(url)}
      </span>
      <Icon name="copy" size={18} />
    </div>
  );
};

const RepoSkeleton = ({ url }) => (
  <div className="sc-s-18 bg-sp fit-container skeleton-container">
    <div className="fx-centered fx-start-h fx-start-v box-pad-h-m box-pad-v-m" style={{ gap: "12px" }}>
      <div className="git-repo-tile"></div>
      <div className="fx-centered fx-col fx-start-v" style={{ gap: "8px", flex: 1, paddingTop: "4px" }}>
        <div className="git-repo-bar" style={{ width: "38%", height: "14px" }}></div>
        <div className="git-repo-bar" style={{ width: "85%" }}></div>
        <div className="git-repo-bar" style={{ width: "60%" }}></div>
      </div>
    </div>
    <div className="git-repo-foot fx-scattered box-pad-h-m">
      <CloneLine url={url} />
    </div>
  </div>
);

const RepoFallback = ({ url }) => {
  const copyURL = useCopyURL(url);
  return (
    <div className="git-repo-fallback fx-centered fx-start-h fit-container" title={url} onClick={copyURL}>
      <Icon name="git-repo" size={18} />
      <span className="git-repo-mono" style={{ flex: 1 }}>
        {shortenGitURL(url)}
      </span>
      <Icon name="copy" size={18} />
    </div>
  );
};

const RepoOwner = ({ pubkey }) => {
  const { userProfile, isNip05Verified } = useUserProfile(pubkey);
  return (
    <Link
      href={`/profile/${nip19.nprofileEncode({ pubkey })}`}
      className="fx-centered"
      style={{ gap: "6px" }}
      onClick={stop}
    >
      <UserProfilePic size={20} mainAccountUser={false} user_id={pubkey} img={userProfile.picture} allowClick={false} />
      <p className="p-one-line">{userProfile.display_name || userProfile.name}</p>
      {isNip05Verified && <Icon name="checkmark-c1" isColored />}
    </Link>
  );
};

const RepoDetails = ({ repo, url }) => {
  const { t } = useTranslation();
  const [showAllTags, setShowAllTags] = useState(false);
  const tags = showAllTags ? repo.tags : repo.tags.slice(0, VISIBLE_TAGS);
  const hiddenTags = repo.tags.length - VISIBLE_TAGS;
  const openRepo = (e) => {
    e.stopPropagation();
    window.open(repo.repoURL, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="sc-s-18 bg-sp fit-container git-repo-card pointer" onClick={openRepo}>
      <div className="fx-centered fx-start-h fx-start-v box-pad-h-m box-pad-v-m" style={{ gap: "12px" }}>
        <div className="git-repo-tile fx-centered">
          <Icon name="git-repo" size={22} isBoldThemeColor />
        </div>
        <div className="fx-centered fx-col fx-start-v fx-start-h" style={{ gap: "4px", flex: 1, minWidth: 0 }}>
          <div className="fx-scattered fit-container" style={{ gap: "8px" }}>
            <a
              className="p-bold p-one-line git-repo-name"
              href={repo.repoURL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={stop}
            >
              {repo.name}
            </a>
            <span className="sticker sticker-orange-side git-repo-tag" style={{ flexShrink: 0, cursor: "default" }}>
              {t("AG1jVmt")}
            </span>
          </div>
          {repo.description && (
            <p className="gray-c p-two-lines" style={{ wordBreak: "break-word" }}>
              {repo.description}
            </p>
          )}
          <div className="fx-centered fx-start-h" style={{ gap: "6px", marginTop: "4px", flexWrap: "wrap" }}>
            <RepoOwner pubkey={repo.pubkey} />
            {repo.branch && (
              <>
                <p className="gray-c">&#8226;</p>
                <div className="gray-c fx-centered" style={{ gap: "4px" }}>
                  <Icon name="git-branch" size={16} opacity={0.6} />
                  <span style={{ maxWidth: "180px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{repo.branch}</span>
                </div>
              </>
            )}
            {repo.servers > 0 && (
              <>
                <p className="gray-c">&#8226;</p>
                <div className="gray-c fx-centered" style={{ gap: "4px" }}>
                  <Icon name="server" size={16} opacity={0.6} />
                  {t("Av3mstN", { count: repo.servers })}
                </div>
              </>
            )}
          </div>
          {repo.tags.length > 0 && (
            <div className="fx-centered fx-start-h" style={{ gap: "6px", marginTop: "6px", flexWrap: "wrap" }}>
              {tags.map((tag) => (
                <Link
                  key={tag}
                  className="sticker sticker-gray-gray git-repo-tag"
                  href={{ pathname: "/search", query: { tab: "notes", keyword: tag } }}
                  onClick={stop}
                >
                  #{tag}
                </Link>
              ))}
              {hiddenTags > 0 && (
                <button
                  className="sticker sticker-gray-gray git-repo-tag"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllTags(!showAllTags);
                  }}
                >
                  {showAllTags ? t("ASeeLess") : `+${hiddenTags}`}
                </button>
              )}
            </div>
          )}
          {(repo.codeHostURL || repo.website) && (
            <div className="fx-centered fx-start-h" style={{ gap: "8px", marginTop: "8px", flexWrap: "wrap" }}>
              {repo.codeHostURL && (
                <a
                  className="git-repo-link fx-centered"
                  href={repo.codeHostURL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={stop}
                >
                  <Icon name={repo.codeHost === "github.com" ? "github-logo" : "globe"} size={19} />
                  <span className="p-one-line">{repo.codeHostURL.replace("https://", "")}</span>
                  <Icon name="share-icon" size={17} />
                </a>
              )}
              {repo.website && (
                <a
                  className="git-repo-link fx-centered"
                  href={repo.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={stop}
                >
                  <Icon name="globe" size={19} />
                  <span className="p-one-line">{t("Ab3i56m")}</span>
                  <Icon name="share-icon" size={17} />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="git-repo-foot fx-scattered box-pad-h-m">
        <CloneLine url={url} />
        <a
          className="btn btn-normal fx-centered"
          href={repo.repoURL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={stop}
          style={{ gap: "6px", flexShrink: 0 }}
        >
          {t("AkbN9W0")}
          <Icon name="share-icon" size={17} isColored />
        </a>
      </div>
    </div>
  );
};

function GitRepoCard({ gitRef }) {
  const containerRef = useRef(null);
  const [repo, setRepo] = useState(() => getCachedGitRepo(gitRef));

  useEffect(() => {
    if (repo !== undefined) return;
    let isMounted = true;
    let element = containerRef.current;
    const load = () =>
      fetchGitRepo(gitRef).then((data) => {
        if (isMounted) setRepo(data);
      });
    if (!element || typeof IntersectionObserver === "undefined") {
      load();
      return () => {
        isMounted = false;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        load();
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(element);
    return () => {
      isMounted = false;
      observer.disconnect();
    };
  }, [gitRef.url]);

  return (
    <div ref={containerRef} className="fit-container" style={{ margin: ".5rem 0" }}>
      {repo === undefined && <RepoSkeleton url={gitRef.url} />}
      {repo === null && <RepoFallback url={gitRef.url} />}
      {repo && <RepoDetails repo={repo} url={gitRef.url} />}
    </div>
  );
}

const areEqual = (prevProps, nextProps) => prevProps.gitRef.url === nextProps.gitRef.url;

export default React.memo(GitRepoCard, areEqual);
