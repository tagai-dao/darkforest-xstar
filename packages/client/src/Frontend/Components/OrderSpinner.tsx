import { t } from "../i18n/locale";
import styled, { keyframes } from "styled-components";

const spin = keyframes`to {transform: rotate(360deg);}`;
const Ring = styled.span`
  && {
    box-sizing: border-box;
    display: inline-block;
    width: 14px;
    height: 14px;
    vertical-align: middle;
    border: 2px solid #70ecd653;
    border-top-color: #9affe9;
    border-right-color: #9affe9;
    border-radius: 50%;
    animation: ${spin} 0.75s linear infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    && {
      animation: none;
    }
  }
`;
export function OrderSpinner() {
  return <Ring role="status" aria-label={t("处理中…")} title={t("处理中…")} />;
}
