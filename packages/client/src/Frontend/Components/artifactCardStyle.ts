import { css } from "styled-components";

export const cardWidth = 202;
export const cardGap = 12;

export const artifactCardStyle = css`
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 0;
  gap: 8px;
  padding: 10px;
  border: 1px solid #384466;
  border-radius: 12px;
  background: #17213d;
  color: #eef3fc;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;

  img {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: 8px;
  }

  small {
    color: #b8bfdf;
    font-size: 12px;
  }

  b {
    color: #78f8df;
    font-size: 14px;
  }
`;
