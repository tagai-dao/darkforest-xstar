import { t } from "@frontend/i18n/locale";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import UIEmitter, {
  type OrderCopyResult,
  UIEmitterEvent,
} from "../Utils/UIEmitter";

export function MoveOrderNotice() {
  const [notice, setNotice] = useState<OrderCopyResult>();

  useEffect(() => {
    const emitter = UIEmitter.getInstance();
    const show = (next: OrderCopyResult) => setNotice(next);
    emitter.on(UIEmitterEvent.MoveOrderCopied, show);
    return () => {
      emitter.off(UIEmitterEvent.MoveOrderCopied, show);
    };
  }, []);

  useEffect(() => {
    if (!notice || (!notice.copied && notice.text)) return;
    const timer = window.setTimeout(
      () => setNotice(undefined),
      notice.copied ? 2500 : 4000,
    );
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;
  const manual = !notice.copied && !!notice.text;
  // A modal dialog sits above every z-index in the document.
  const host = document.querySelector("dialog[open]") ?? document.body;
  return createPortal(
    <Toast $manual={manual} $success={notice.copied}>
      <Line role={notice.copied ? "status" : "alert"}>
        <span aria-hidden="true">{notice.copied ? "✓" : "!"}</span>
        {notice.copied
          ? (notice.label ?? t("已复制出兵单，直接粘贴给 agent"))
          : manual
            ? t("复制失败，请手动复制下面这段")
            : t("复制失败，请检查浏览器的剪贴板权限后重试。")}
        {manual && (
          <button
            type="button"
            aria-label={t("关闭")}
            onClick={() => setNotice(undefined)}
          >
            ×
          </button>
        )}
      </Line>
      {manual && (
        <Order
          aria-label={t("待复制的命令")}
          value={notice.text}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </Toast>,
    host,
  );
}

const Toast = styled.div<{ $manual: boolean; $success: boolean }>`
  position: fixed;
  top: calc(env(safe-area-inset-top, 0px) + 10px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483647;
  box-sizing: border-box;
  width: ${({ $manual }) =>
    $manual ? "min(520px, calc(100vw - 32px))" : "max-content"};
  max-width: min(620px, calc(100vw - 32px));
  pointer-events: ${({ $manual }) => ($manual ? "auto" : "none")};
  padding: 8px 14px;
  background: #091629f7;
  color: #e8f2ff;
  --accent: ${({ $success }) => ($success ? "#7cf5d7" : "#ffbc8c")};
  border: 1px solid ${({ $success }) => ($success ? "#3e897d" : "#b17754")};
  border-radius: 10px;
  box-shadow: 0 5px 22px #0007;
  font:
    500 13px/1.5 system-ui,
    "PingFang SC",
    sans-serif;
  text-align: center;
  overflow-wrap: anywhere;
`;
const Line = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  span {
    color: var(--accent);
    font-weight: 700;
  }
  button {
    margin-left: auto;
    color: inherit;
    font-size: 20px;
    line-height: 1;
    background: none;
    border: 0;
    cursor: pointer;
  }
`;
const Order = styled.textarea`
  display: block;
  width: 100%;
  height: min(120px, 35dvh);
  margin-top: 8px;
  box-sizing: border-box;
  color: inherit;
  background: #030917;
  border: 1px solid #3d4d63;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  user-select: text;
`;
