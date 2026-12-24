import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";
import type { CanvasCoords, Chunk } from "@df/types";
import { t } from "@frontend/i18n/locale";
import {
  type ChangeEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import styled from "styled-components";

import type { GameManager } from "../../Backend/GameLogic/GameManager";
import {
  areaExploration,
  explorationAreaKey,
  explorationChunkSize,
} from "@backend/Save/ExplorationArea";
import type { GameId } from "../../Backend/Save/GameSave";
import {
  type MapBounds,
  maxSharedMapBytes,
  MIN_CHUNK_SIZE,
  parseSharedMap,
  serializeSharedMap,
  sharedChunksInBounds,
  sharedMapBounds,
} from "../../Backend/Save/SharedMap";
import {
  GameToolbarButton,
  GameToolbarLink,
} from "../Components/GameToolbarButton";
import Viewport from "./Viewport";

const Tools = styled.div`
  position: absolute;
  top: 12px;
  left: 16px;
  z-index: 6;
  display: flex;
  align-items: flex-start;
  flex-direction: column;
  gap: 6px;
  max-width: calc(100% - 32px);
  pointer-events: none;
`;

const Buttons = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;

  & > * {
    pointer-events: auto;
  }
`;

const ExportButton = styled(GameToolbarButton)`
  border-color: #59a7cf;
  background: #194767;

  &:hover:not(:disabled) {
    background: #235a7d;
  }
`;

const Notice = styled.div`
  max-width: 340px;
  border: 1px solid #385470;
  border-radius: 5px;
  padding: 6px 9px;
  background: rgb(10 20 35 / 96%);
  color: #cadff3;
  font:
    13px/1.5 system-ui,
    "PingFang SC",
    sans-serif;
`;

const DragSurface = styled.div`
  position: absolute;
  inset: 0;
  z-index: 5;
  cursor: crosshair;
  touch-action: none;
`;

const SelectionBox = styled.div`
  position: absolute;
  pointer-events: none;
  box-sizing: border-box;
  border: 1px solid #8ce0ff;
  background: rgb(70 175 236 / 13%);
  box-shadow: inset 0 0 0 1px rgb(38 113 163 / 55%);
`;

type Drag = { pointerId: number; start: CanvasCoords; end: CanvasCoords };
type Selection = {
  bounds: MapBounds;
  start: CanvasCoords;
  end: CanvasCoords;
  chunks: Chunk[];
};

function canvasPoint(event: PointerEvent<HTMLDivElement>): CanvasCoords {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
    y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
  };
}

export function MapShareTools({
  children,
  game,
  player,
  manager,
  mapReady,
  onReturnHome,
  onSelectionChange,
}: {
  children: ReactNode;
  game: GameId;
  player?: string;
  manager: Pick<GameManager, "chunksNear" | "importSharedChunks">;
  mapReady: boolean;
  onReturnHome?: () => void;
  onSelectionChange: (selecting: boolean) => void;
}) {
  const [selecting, setSelecting] = useState<"share" | "explore">();
  const [selection, setSelection] = useState<Selection>();
  const [dragBox, setDragBox] = useState<Drag>();
  const [notice, setNotice] = useState("");
  const [importing, setImporting] = useState(false);
  const drag = useRef<Drag>();
  const input = useRef<HTMLInputElement>(null);

  const clearDrag = () => {
    drag.current = undefined;
    setDragBox(undefined);
  };

  useEffect(() => {
    onSelectionChange(!!selecting);
    if (!selecting) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setSelecting(undefined);
      setSelection(undefined);
      setNotice("");
      drag.current = undefined;
      setDragBox(undefined);
    };
    window.addEventListener("keydown", cancel);
    return () => {
      window.removeEventListener("keydown", cancel);
      onSelectionChange(false);
    };
  }, [onSelectionChange, selecting]);

  const beginDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    const point = canvasPoint(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, start: point, end: point };
    setDragBox(drag.current);
    setNotice("");
    setSelection(undefined);
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = { ...drag.current, end: canvasPoint(event) };
    setDragBox(drag.current);
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    const start = drag.current.start;
    const end = canvasPoint(event);
    clearDrag();
    if (Math.abs(start.x - end.x) < 4 || Math.abs(start.y - end.y) < 4) return;
    const viewport = Viewport.getInstance();
    const chunkSize =
      selecting === "explore" ? explorationChunkSize : MIN_CHUNK_SIZE;
    const bounds = sharedMapBounds(
      viewport.canvasToWorldCoords(start),
      viewport.canvasToWorldCoords(end),
      chunkSize,
    );
    if (bounds.left >= bounds.right || bounds.bottom >= bounds.top) {
      setNotice(
        t(
          "选区需要至少包含一个完整的 {0} × {1} 地图区块。",
          chunkSize,
          chunkSize,
        ),
      );
      return;
    }
    if (selecting === "explore" && player) {
      try {
        const settings = JSON.parse(
          localStorage.getItem("df.exploration") || "{}",
        );
        localStorage.setItem(
          explorationAreaKey(game, player),
          JSON.stringify(bounds),
        );
        localStorage.setItem(
          "df.exploration",
          JSON.stringify({
            ...settings,
            pattern: areaExploration,
            paused: false,
          }),
        );
      } catch {
        setNotice(t("无法保存探索选区，请重试。"));
        return;
      }
      setSelecting(undefined);
      setNotice(t("已开始从选区中心探索。"));
      window.dispatchEvent(new Event("df-explore"));
      return;
    }
    const { left, bottom, right, top } = bounds;
    const chunks = sharedChunksInBounds(
      manager.chunksNear(left, bottom, right, top),
      bounds,
    );
    setSelection({
      bounds,
      chunks,
      start: viewport.worldToCanvasCoords({ x: left, y: top }),
      end: viewport.worldToCanvasCoords({ x: right, y: bottom }),
    });
    setNotice(
      chunks.length
        ? t("选中 {0} 个已探索区块，可直接导出。", chunks.length)
        : t("选区内没有已探索的区块。"),
    );
  };

  const exportMap = () => {
    if (!selection?.chunks.length) return;
    const file = new Blob([serializeSharedMap(game, selection.chunks)], {
      type: "application/json",
    });
    if (file.size > maxSharedMapBytes) {
      setNotice(t("地图文件太大，请缩小选区后重试。"));
      return;
    }
    const { left, bottom } = selection.bounds;
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `darkforest-map-${left}-${bottom}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSelecting(undefined);
    setSelection(undefined);
    setNotice(t("已导出地图文件。"));
  };

  const importMap = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > maxSharedMapBytes) {
      setNotice(t("地图文件太大，请让对方缩小选区后重新导出。"));
      return;
    }

    setImporting(true);
    setNotice(t("正在读取地图…"));
    try {
      const chunks = parseSharedMap(await file.text(), game);
      const added = await manager.importSharedChunks(chunks);
      setNotice(
        added.chunks
          ? t(
              "已补充 {0} 个区块，包含 {1} 个星球位置。",
              added.chunks,
              added.planets,
            )
          : t("文件中的区域已经探索过了。"),
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : t("无法导入这份地图。"),
      );
    } finally {
      setImporting(false);
    }
  };

  const box = dragBox ?? selection;
  useEffect(() => {
    if (!mapReady || selecting || importing) return;
    const emitter = UIEmitter.getInstance();
    const share = () => {
      setNotice("");
      setSelecting("share");
    };
    const selectArea = () => {
      if (!player) return;
      setNotice("");
      setSelecting("explore");
    };
    const pickFile = () => input.current?.click();
    emitter.on(UIEmitterEvent.ShareMap, share);
    emitter.on(UIEmitterEvent.SelectExplorationArea, selectArea);
    emitter.on(UIEmitterEvent.ImportMap, pickFile);
    return () => {
      emitter.off(UIEmitterEvent.ShareMap, share);
      emitter.off(UIEmitterEvent.SelectExplorationArea, selectArea);
      emitter.off(UIEmitterEvent.ImportMap, pickFile);
    };
  }, [mapReady, player, selecting, importing]);
  useEffect(() => {
    const emitter = UIEmitter.getInstance();
    const complete = () => setNotice(t("指定区域探索已完成。"));
    emitter.on(UIEmitterEvent.ExplorationAreaComplete, complete);
    return () => {
      emitter.off(UIEmitterEvent.ExplorationAreaComplete, complete);
    };
  }, []);
  return (
    <>
      {selecting && (
        <DragSurface
          aria-label={t(
            selecting === "explore" ? "地图探索选区" : "地图分享选区",
          )}
          onPointerDown={beginDrag}
          onPointerMove={moveDrag}
          onPointerUp={finishDrag}
          onPointerCancel={clearDrag}
          onLostPointerCapture={clearDrag}
          onContextMenu={(event) => event.preventDefault()}
        >
          {box && (
            <SelectionBox
              style={{
                left: Math.min(box.start.x, box.end.x),
                top: Math.min(box.start.y, box.end.y),
                width: Math.abs(box.start.x - box.end.x),
                height: Math.abs(box.start.y - box.end.y),
              }}
            />
          )}
        </DragSurface>
      )}
      <Tools role="group" aria-label={t("游戏导航与地图工具")}>
        <Buttons>
          {onReturnHome && (
            <GameToolbarButton type="button" onClick={onReturnHome}>
              {t("返回首页")}
            </GameToolbarButton>
          )}
          <GameToolbarLink to="/docs/overview">{t("文档")}</GameToolbarLink>
          {selecting && (
            <>
              {selecting === "share" && (
                <ExportButton
                  type="button"
                  disabled={!selection?.chunks.length}
                  onClick={exportMap}
                >
                  {t("导出地图")}
                </ExportButton>
              )}
              <GameToolbarButton
                type="button"
                onClick={() => {
                  clearDrag();
                  setSelecting(undefined);
                  setSelection(undefined);
                  setNotice("");
                }}
              >
                {t("取消")}
              </GameToolbarButton>
            </>
          )}
        </Buttons>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          aria-label={t("选择地图文件")}
          hidden
          onChange={(event) => void importMap(event)}
        />
        {(notice || selecting) && (
          <Notice role="status" aria-live="polite">
            {notice ||
              (selecting === "explore"
                ? t(
                    "拖动鼠标框选探索区域，松开后开始探索。边缘按 {0} 单位区块向内对齐。",
                    explorationChunkSize,
                  )
                : t(
                    "拖动鼠标框选地图，边缘按 {0} 单位区块向内对齐。",
                    MIN_CHUNK_SIZE,
                  ))}
          </Notice>
        )}
        <div hidden={selecting}>{children}</div>
      </Tools>
    </>
  );
}
