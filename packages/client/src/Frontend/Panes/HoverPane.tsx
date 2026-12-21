import React, { useLayoutEffect, useRef } from "react";
import styled, { css } from "styled-components";
import { mapPanel } from "../Styles/mapPanel";

import dfstyles, { snips } from "../Styles/dfstyles";
import { DFZIndex } from "../Utils/constants";

const StyledHoverPane = styled.div<{ $planet: boolean }>`
  position: absolute;
  pointer-events: none;
  z-index: ${DFZIndex.Tooltip};
  ${snips.absoluteTopLeft}
  ${({ $planet }) =>
    $planet
      ? css`
          ${mapPanel}
          &,
          & * {
            ${dfstyles.prefabs.noselect}
          }
          &::selection,
          & *::selection {
            background: transparent;
          }
          box-sizing: border-box;
          width: min(320px, calc(100vw - 16px));
          padding: 12px;
          background-color: #0c1028;
          overflow-wrap: anywhere;
        `
      : css`
          ${snips.defaultBackground}
          ${snips.roundedBordersWithEdge}
    width: 350px;
        `}
  opacity: 0; /* Start with opacity 0 */
`;

/**
 * This is the pane that is rendered when you hover over a planet.
 */
export function HoverPane({
  planet = false,
  getFocus,
  style,
  visible,
  element,
}: {
  planet?: boolean;
  getFocus?: () =>
    | { x: number; y: number; radius: number; rows: number }
    | undefined;
  style?: React.CSSProperties;
  visible: boolean;
  element: React.ReactChild;
}) {
  const cursor = useRef<{ x: number; y: number } | null>(null);
  const paneRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!paneRef.current) {
      return;
    }

    const pane = paneRef.current;
    const position = (x: number, y: number) => {
      const width = pane.offsetWidth;
      const height = pane.offsetHeight;
      let left = x < window.innerWidth / 2 ? x + 10 : x - 10 - width;
      let top = y < window.innerHeight / 2 ? y + 10 : y - 10 - height;
      const focus = getFocus?.();
      if (focus) {
        const gap = Math.max(86, focus.radius * 1.2 + 14);
        const before = focus.x - gap - width;
        const after = focus.x + gap;
        // Keep the popup beyond the brackets and the widest numeric labels.
        if (before >= 8 || after + width <= window.innerWidth - 8) {
          left = before >= 8 ? before : after;
          top = focus.y - height / 2;
        } else {
          const below = focus.y + focus.radius * 1.2 + 60;
          const above =
            focus.y - focus.radius * 1.2 - 24 - focus.rows * 22 - height;
          top =
            below + height <= window.innerHeight - 8 ||
            (above < 8 && focus.y < window.innerHeight / 2)
              ? below
              : above;
        }
      }
      pane.style.left =
        (planet
          ? Math.max(8, Math.min(left, window.innerWidth - width - 8))
          : left) + "px";
      pane.style.top =
        (planet
          ? Math.max(8, Math.min(top, window.innerHeight - height - 8))
          : top) + "px";
      pane.style.opacity = "1";
    };
    const move = (e: MouseEvent) => {
      cursor.current = { x: e.clientX, y: e.clientY };
      if (visible) position(e.clientX, e.clientY);
    };
    if (visible && cursor.current) position(cursor.current.x, cursor.current.y);
    window.addEventListener("mousemove", move);
    return () => window.removeEventListener("mousemove", move);
  }, [planet, visible, getFocus]);

  return (
    <StyledHoverPane
      $planet={planet}
      ref={paneRef}
      style={{
        display: visible ? undefined : "none",
        zIndex: DFZIndex.Tooltip,
        ...style,
      }}
    >
      {element}
    </StyledHoverPane>
  );
}
