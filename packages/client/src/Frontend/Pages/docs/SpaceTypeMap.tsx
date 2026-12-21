import { t } from "@frontend/i18n/locale";
import styled from "styled-components";

import mapUrl from "./space-type-map.png";

// Illustrative sample. Live terrain comes from the selected World’s SnarkConfig.
const NEBULA = "#00dc82";
const SPACE = "#00ade1";
const DEEP = "#9189d9";
const DEAD = "#c46500";

const Figure = styled.figure`
  margin: 0 auto 16px;
  max-width: 560px;
  padding: 14px 14px 10px;
  border: 1px solid var(--doc-border);
  border-radius: 14px;
  background: var(--doc-panel);
`;

const Map = styled.img`
  display: block;
  width: 100%;
  height: auto;
`;

const Key = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin: 10px 0 8px;
  color: var(--doc-muted);
  font-size: 13px;
  line-height: 1.6;
`;

const Swatch = styled.span.withConfig({
  shouldForwardProp: (prop) => String(prop) !== "$color",
})<{ $color: string }>`
  display: inline-block;
  width: 0.8em;
  height: 0.8em;
  margin-right: 6px;
  border-radius: 2px;
  vertical-align: -0.1em;
  background: ${(props) => props.$color};
`;

const Caption = styled.figcaption`
  margin-top: 4px;
  color: var(--doc-muted);
  font-size: 13px;
  line-height: 1.5;
`;

export function SpaceTypeMapFigure() {
  return (
    <Figure>
      <Map
        src={mapUrl}
        width={501}
        height={501}
        alt={t(
          "半径 100000 的圆盘。星云、太空、深空、死空成片分布。75000 到 87500 的一圈全部是星云。三条细圈是 37500、75000、87500。",
        )}
      />
      <Key>
        <span>
          <Swatch $color={NEBULA} />
          {t("星云")}
        </span>
        <span>
          <Swatch $color={SPACE} />
          {t("太空")}
        </span>
        <span>
          <Swatch $color={DEEP} />
          {t("深空")}
        </span>
        <span>
          <Swatch $color={DEAD} />
          {t("死空")}
        </span>
      </Key>
      <Caption>
        {t(
          "三条细圈从里到外是半径 37500、75000、87500。75000 到 87500 的实心环全部是星云。",
        )}
      </Caption>
    </Figure>
  );
}
