import { css } from "styled-components";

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
