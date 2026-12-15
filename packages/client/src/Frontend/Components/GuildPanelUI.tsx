import { GuildRole } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useState } from "react";
import styled from "styled-components";

import { copyText } from "../../Backend/GameLogic/moveOrder";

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
    const copied = await copyText(order);
    setNotice(
      copied ? t("已复制。请粘贴给 Agent 执行。") : t("复制失败，请重试。"),
    );
  };
  return { notice, setNotice, copy };
}
