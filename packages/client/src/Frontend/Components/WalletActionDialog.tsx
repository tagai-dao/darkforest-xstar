import { t } from "@frontend/i18n/locale";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
} from "react";
import styled from "styled-components";

const Dialog = styled.dialog<{ $wide?: boolean }>`
  position: fixed;
  inset: 0;
  width: min(${({ $wide }) => ($wide ? 680 : 420)}px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  margin: auto;
  padding: 20px;
  overflow: auto;
  border: 1px solid #42617a;
  border-radius: 8px;
  color: var(--lobby-text, #eef5ff);
  background: var(--lobby-panel, #101c2d);
  box-shadow: 0 18px 54px rgb(2 9 19 / 55%);
  font: inherit;
  font-size: 14px;
  line-height: 1.6;
  text-align: left;

  &::backdrop {
    background: rgb(3 7 13 / 75%);
  }

  & :focus-visible {
    outline: 2px solid var(--lobby-accent, #8ce7f5);
    outline-offset: 3px;
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;

  h2 {
    min-width: 0;
    margin: 0;
    color: inherit;
    font-size: 20px;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
`;

const Close = styled.button`
  flex: none;
  padding: 4px 10px;
  border: 1px solid #42617a;
  border-radius: 4px;
  color: inherit;
  background: #182c41;
  font: inherit;
  cursor: pointer;
`;

export function WalletActionDialog({
  title,
  className,
  initialFocus,
  onClose,
  children,
  wide,
  busy = false,
}: {
  title: string;
  className?: string;
  initialFocus?: RefObject<HTMLElement>;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const modal = dialog.current;
    if (modal && !modal.open) {
      modal.showModal();
      initialFocus?.current?.focus();
    }
  }, [initialFocus]);

  return (
    <Dialog
      ref={dialog}
      className={className}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      $wide={wide}
    >
      <Header>
        <h2 id={titleId}>{title}</h2>
        <Close
          type="button"
          disabled={busy}
          onClick={() => dialog.current?.close()}
        >
          {t("关闭")}
        </Close>
      </Header>
      {children}
    </Dialog>
  );
}
