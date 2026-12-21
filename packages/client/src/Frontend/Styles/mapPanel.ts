import styled, { css } from "styled-components";

export const mapPanel = css`
  background: linear-gradient(145deg, #1a2041f7, #0c1028f5 70%);
  border: 1px solid #838ee85c;
  border-top-color: #a4acff88;
  border-radius: 14px;
  box-shadow:
    inset 0 1px #b0b8ff19,
    0 12px 34px #03041c70;
  color: #edf0ff;
  font-family: system-ui, "PingFang SC", sans-serif;
  font-variant-numeric: tabular-nums;

  button:focus-visible {
    outline: 2px solid #78f8df;
    outline-offset: 2px;
  }
`;

export const PanelBody = styled.div`
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scrollbar-width: thin;
  scrollbar-color: #366075 transparent;
  margin-right: -8px;
  padding-right: 8px;
`;

export const PlanetPanel = styled.section`
  padding: 8px;
  flex: none;
  border: 1px solid #317675;
  border-radius: 8px;
  background: #0c232f;
  color: #dceafa;
  font: 12px/1.4 system-ui;
  font-variant-numeric: tabular-nums;
`;

export const PlanetName = styled.div`
  margin-bottom: 7px;
  color: #f0f6ff;
  font-size: 16px;
  font-weight: 700;
`;

export const PlanetCoords = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 5px 0 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  color: #78f8df;
`;

export const PlanetSectionTitle = styled.div`
  color: #77f4dc;
  font-size: 14px;
  font-weight: 700;
`;

export const PlanetSection = styled(PlanetPanel)`
  display: flex;
  flex-direction: column;
  gap: 6px;
  --planet-cell: #102e3b;
  --planet-line: #29505d;
`;
