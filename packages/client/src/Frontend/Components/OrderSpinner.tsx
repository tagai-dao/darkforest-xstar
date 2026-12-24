import type { ButtonHTMLAttributes, ElementType } from "react";
import styled, { keyframes } from "styled-components";

import { t } from "../i18n/locale";
import { usePendingOrder } from "../Utils/useBrowserMode";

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

const ButtonContent = styled.span`
  display: inline-grid;
  place-items: center;

  > span {
    grid-area: 1 / 1;
  }

  > [aria-hidden="true"] {
    visibility: hidden;
  }
`;

type OrderButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  button?: ElementType;
  action?: string;
  /** 高频游戏操作可以在上一笔确认前继续点，进入队列。 */
  queueable?: boolean;
  /** 加载时替换按钮文字；不传则保留原文并叠转圈。 */
  pendingLabel?: string;
};

export function OrderButton({
  button: Button = "button",
  action,
  disabled,
  queueable,
  pendingLabel,
  children,
  ...props
}: OrderButtonProps) {
  const pending = usePendingOrder();
  const loading = !!action && pending === action;
  return (
    <Button
      {...props}
      disabled={disabled || (!queueable && !!action && !!pending)}
      aria-busy={loading}
    >
      {loading
        ? (pendingLabel ?? (
            <ButtonContent>
              <span aria-hidden="true">{children}</span>
              <OrderSpinner />
            </ButtonContent>
          ))
        : children}
    </Button>
  );
}
