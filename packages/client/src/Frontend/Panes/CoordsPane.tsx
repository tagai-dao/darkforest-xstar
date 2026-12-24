import type { CanvasCoords } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useEffect, useRef } from "react";
import styled from "styled-components";

import { mapPanel } from "../Styles/mapPanel";
import { useUIManager } from "../Utils/AppHooks";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";

const Readout = styled.div`
  ${mapPanel}
  pointer-events: auto;
  padding: 5px 12px;
  border-radius: 9px;
  font-size: 12px;
  color: #aec3dd;
  white-space: nowrap;

  span {
    margin-left: 8px;
    font: 600 13px/18px ui-monospace, monospace;
    color: #80fce1;
  }
`;

export function CoordsPane() {
  const ui = useUIManager();
  const value = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const events = UIEmitter.getInstance();
    let frame = 0;
    let pointer: CanvasCoords | undefined;
    const render = () => {
      frame = 0;
      if (!pointer || !value.current) return;
      const { x, y } = ui.getViewport().canvasToWorldCoords(pointer);
      const next = `(${Math.round(x)}, ${Math.round(y)})`;
      if (value.current.textContent !== next) value.current.textContent = next;
    };
    const move = (coords: CanvasCoords) => {
      pointer = coords;
      if (!frame) frame = requestAnimationFrame(render);
    };
    const clear = () => {
      pointer = undefined;
      if (value.current) value.current.textContent = "(—, —)";
    };
    events.on(UIEmitterEvent.CanvasMouseMove, move);
    events.on(UIEmitterEvent.CanvasMouseOut, clear);
    return () => {
      cancelAnimationFrame(frame);
      events.removeListener(UIEmitterEvent.CanvasMouseMove, move);
      events.removeListener(UIEmitterEvent.CanvasMouseOut, clear);
    };
  }, [ui]);

  return (
    <Readout>
      {t("坐标")}
      <span ref={value}>(—, —)</span>
    </Readout>
  );
}
