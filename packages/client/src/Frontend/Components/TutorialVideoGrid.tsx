import { t } from "@frontend/i18n/locale";
import { useState } from "react";
import styled from "styled-components";

import type { TutorialVideo } from "../Utils/tutorialVideos";
import { WalletActionDialog } from "./WalletActionDialog";

const VideoGallery = styled.div`
  container-type: inline-size;
`;

const VideoGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px 16px;

  @container (max-width: 640px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @container (max-width: 360px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const VideoButton = styled.button`
  display: grid;
  align-content: start;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--doc-heading, #e6f4ff);
  font-family: inherit;
  text-align: start;
  cursor: pointer;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.45;

  span {
    display: block;
    position: relative;
  }

  img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 8px;
    box-shadow: 0 0 0 1px var(--doc-border, #324c68);
  }

  svg {
    position: absolute;
    top: 50%;
    left: 50%;
    margin: 0;
    transform: translate(-50%, -50%);
    width: 28px;
    height: 28px;
    color: white;
    background: #070e25ce;
    border-radius: 50%;
  }

  &:hover,
  &:focus-visible {
    color: var(--doc-accent, #82ffe4);
    img {
      box-shadow: 0 0 0 2px currentColor;
    }
    svg {
      background: var(--doc-accent, #82ffe4);
      color: #070e25;
    }
  }
`;

const VideoTitle = styled.span`
  display: block;
  margin-block-start: 8px;
`;

const TutorialPlayer = styled.video`
  display: block;
  width: 100%;
  max-height: 70dvh;
  aspect-ratio: 16 / 9;
  object-fit: contain;
  background: #000;
  border-radius: 8px;
`;

const PlayerControls = styled.div`
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;

  button {
    padding: 4px 10px;
    border: 1px solid #42617a;
    border-radius: 4px;
    background: #182c41;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
`;

const TutorialDialog = styled(WalletActionDialog)<{ $expanded: boolean }>`
  ${({ $expanded }) =>
    $expanded &&
    `
      &[open] {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto;
        box-sizing: border-box;
        width: 100%;
        height: 100dvh;
        max-width: none;
        max-height: none;
        padding: clamp(12px, 2vw, 24px);
        border: 0;
        border-radius: 0;
      }

      ${TutorialPlayer} {
        height: 100%;
        min-height: 0;
        max-height: none;
      }
    `}
`;

function TutorialVideoDialog({
  video,
  onClose,
}: {
  video: TutorialVideo;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <TutorialDialog
      title={video.title}
      wide
      $expanded={expanded}
      onClose={onClose}
    >
      <TutorialPlayer
        src={`https://tiptag.oss-cn-shenzhen.aliyuncs.com/game/darkforest/${video.file}.mp4`}
        poster={`/tutorials/${video.file}.webp`}
        aria-label={video.title}
        controls
        autoPlay
        playsInline
      />
      <PlayerControls>
        <button type="button" onClick={() => setExpanded((value) => !value)}>
          {expanded ? t("恢复小窗") : t("页面内全屏")}
        </button>
      </PlayerControls>
    </TutorialDialog>
  );
}

export function TutorialVideoGrid({
  items,
}: {
  items: readonly TutorialVideo[];
}) {
  const [video, setVideo] = useState<TutorialVideo>();

  return (
    <VideoGallery>
      <VideoGrid>
        {items.map(({ file, title }) => (
          <VideoButton
            key={file}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setVideo({ file, title })}
          >
            <span>
              <img
                src={`/tutorials/${file}.webp`}
                alt=""
                width="800"
                height="450"
              />
              <svg viewBox="0 0 28 28" aria-hidden="true">
                <path d="M11 8v12l10-6z" fill="currentColor" />
              </svg>
            </span>
            <VideoTitle>{title}</VideoTitle>
          </VideoButton>
        ))}
      </VideoGrid>
      {video && (
        <TutorialVideoDialog
          video={video}
          onClose={() => setVideo(undefined)}
        />
      )}
    </VideoGallery>
  );
}
