import type { ButtonHTMLAttributes } from "react";
import { OrderButton } from "./OrderSpinner";
import {
  guildActionKey,
  guildWithMainWallet,
} from "@backend/BrowserWallet/assetWalletActions";
import { describeOrderError } from "@backend/BrowserWallet/orderFailure";
import { localGame } from "@backend/BrowserWallet/tagai";
import { GuildRole } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useState } from "react";
import styled from "styled-components";

import { copyWithNotice } from "@frontend/Utils/copyNotice";

export const List = styled.ul`
  display: grid;
  max-height: 190px;
  margin: 0;
  padding: 0;
  overflow: auto;
  list-style: none;
  border: 1px solid #304960;
  border-radius: 5px;

  li {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    padding: 6px 9px;
    color: #e4f3ff;
    overflow-wrap: anywhere;
  }

  li + li {
    border-top: 1px solid #263c52;
  }

  button {
    flex: none;
  }

  code {
    font-size: 12px;
  }

  small {
    flex: none;
    color: #a6d8f3;
  }
`;

export const ActionButton = styled.button`
  justify-self: start;
  padding: 5px 11px;
  border: 1px solid #466f8c;
  border-radius: 4px;
  color: #e6f4ff;
  background: #193751;
  font: inherit;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

export function GuildTransactionButton({
  call,
  target,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  call: string;
  target?: string | number;
}) {
  return (
    <OrderButton
      {...props}
      button={ActionButton}
      action={localGame ? guildActionKey(call, target) : undefined}
    />
  );
}

export function roleName(role: number | undefined) {
  switch (role) {
    case GuildRole.LEADER:
      return t("会长");
    case GuildRole.OFFICER:
      return t("官员");
    case GuildRole.MEMBER:
      return t("成员");
    default:
      return t("待同步");
  }
}

export function useGuildOrderCopy() {
  const [notice, setNotice] = useState("");
  const copy = async (order: string) => {
    setNotice("");
    if (localGame) {
      try {
        await guildWithMainWallet(order);
        setNotice(t("链上已确认"));
      } catch (error) {
        setNotice(
          describeOrderError(
            error instanceof Error ? error : Error(String(error)),
          ),
        );
      }
      return;
    }
    await copyWithNotice(order, t("已复制。请粘贴给 Agent 执行。"));
  };
  return { notice, setNotice, copy };
}
