import type { MaterialType } from "@df/types";
import { TooltipName } from "@df/types";
import React, { useLayoutEffect, useRef, useState } from "react";
import ReactDOM from "react-dom";
import styled from "styled-components";

import { mapPanel } from "../Styles/mapPanel";
import { White } from "../Components/Text";
import { useOverlayContainer } from "../Utils/AppHooks";
import { DFZIndex } from "../Utils/constants";
import { TooltipContent } from "./TooltipPanes";

/**
 * Each {@link TooltipName} has a corresponding tooltip element.
 */
export interface TooltipTriggerProps {
  /**
   * The name of the tooltip element to display. You can see all the concrete tooltip contents in
   * the file called {@link TooltipPanes}. Set to `undefined` to not render the tooltip.
   */
  name: TooltipName | undefined;

  /**
   * A {@link TooltipTrigger} wraps this child, and causes a tooltip to appear when the user hovers
   * over it.
   */
  children: React.ReactNode;

  /**
   * You can append some dynamic content to the given tooltip by setting this field to a React node.
   */
  extraContent?: React.ReactNode;

  /**
   * You can optionally style the tooltip trigger element, not the tooltip itself.
   */
  style?: React.CSSProperties;
}

export interface TooltipProps extends TooltipTriggerProps {
  top: number;
  left: number;
}

/**
 * When the player hovers over this element, triggers the tooltip with the given name to be
 * displayed on top of everything.
 */
export function TooltipTrigger(props: TooltipTriggerProps) {
  const overlayContainer = useOverlayContainer();
  const [mouseCoords, setMouseCoords] = useState<{ x: number; y: number }>();
  const track = (event: React.MouseEvent) => {
    if (props.name !== undefined)
      setMouseCoords({ x: event.clientX, y: event.clientY });
  };

  return (
    <>
      <StyledTooltipTrigger
        style={{ ...props.style }}
        onMouseEnter={track}
        onMouseMove={track}
        onMouseLeave={() => setMouseCoords(undefined)}
      >
        {props.children}
      </StyledTooltipTrigger>

      {overlayContainer &&
        mouseCoords &&
        ReactDOM.createPortal(
          <Tooltip {...props} top={mouseCoords.y} left={mouseCoords.x} />,
          overlayContainer,
        )}
    </>
  );
}

/**
 * At any given moment, there can only be one tooltip visible in the game. This is true because a
 * player only has one mouse cursor on the screen, and therefore can only be hovering over a single
 * {@link TooltipTrigger} element at any given time. This component is responsible for keeping track
 * of which tooltip has been hovered over, and rendering the corresponding content.
 */
export function Tooltip(props: TooltipProps) {
  const elRef = useRef<HTMLDivElement>(null);
  const cursor = useRef({ left: props.left, top: props.top });
  cursor.current = { left: props.left, top: props.top };
  // Use the available side of the cursor, then keep long descriptions inside the viewport.
  const place = React.useCallback(() => {
    const el = elRef.current;
    if (!el) return;
    const { left, top } = cursor.current;
    const fit = (pos: number, size: number, limit: number) => {
      const near = pos < limit / 2 ? pos + 14 : pos - size - 14;
      return Math.max(8, Math.min(near, limit - size - 8));
    };
    el.style.left = fit(left, el.offsetWidth, window.innerWidth) + "px";
    el.style.top = fit(top, el.offsetHeight, window.innerHeight) + "px";
  }, []);
  useLayoutEffect(() => {
    place();
  }, [props.left, props.top, place]);
  useLayoutEffect(() => {
    if (!elRef.current) return;
    const observer = new ResizeObserver(place);
    observer.observe(elRef.current);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [place, props.name]);

  if (props.name !== undefined) {
    return (
      <StyledTooltip ref={elRef} role="tooltip">
        <TooltipContent name={props.name} />
        {props.extraContent}
      </StyledTooltip>
    );
  }

  return null;
}

const StyledTooltipTrigger = styled.span`
  border-radius: 2px;
  display: ${(props) => props?.style?.display || "inline"};
`;

const StyledTooltip = styled.div`
  ${mapPanel}
  position:fixed;
  pointer-events: none;
  box-sizing: border-box;
  width: max-content;
  max-width: min(356px, calc(100vw - 16px));
  max-height: calc(100dvh - 16px);
  overflow: auto;
  overflow-wrap: anywhere;
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.6;
  color: #c5d5ec;
  background-color: #0c1028;
  ${White} {
    color: #83f9e1;
    font-weight: 600;
  }
  @media (max-height: 460px) {
    max-width: min(490px, calc(100vw - 16px));
    font-size: 12px;
    line-height: 1.4;
    padding: 8px 10px;
  }
  z-index: ${DFZIndex.TooltipPopup};
`;

export function getMaterialTooltipName(
  materialId: MaterialType,
): TooltipName | undefined {
  switch (materialId) {
    case 1:
      return TooltipName.MaterialWaterCrystals;
    case 2:
      return TooltipName.MaterialLivingWood;
    case 3:
      return TooltipName.MaterialWindsteel;
    case 4:
      return TooltipName.MaterialAurorium;
    case 5:
      return TooltipName.MaterialMycelium;
    case 6:
      return TooltipName.MaterialSandglass;
    case 7:
      return TooltipName.MaterialCryostone;
    case 8:
      return TooltipName.MaterialScrapium;
    case 9:
      return TooltipName.MaterialPyrosteel;
    case 10:
      return TooltipName.MaterialBlackalloy;
    case 11:
      return TooltipName.MaterialCorruptedCrystal;
    default:
      return undefined;
  }
}
