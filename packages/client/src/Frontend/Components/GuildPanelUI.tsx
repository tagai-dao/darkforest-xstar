import {
  guildActionKey,
  guildWithMainWallet,
} from "@backend/BrowserWallet/assetWalletActions";
import { describeOrderError } from "@backend/BrowserWallet/orderFailure";
import { localGame } from "@backend/BrowserWallet/tagai";
import { GuildRole } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { copyWithNotice } from "@frontend/Utils/copyNotice";
import type { ButtonHTMLAttributes, ElementType } from "react";
import { useState } from "react";
import styled from "styled-components";

import { OrderButton } from "./OrderSpinner";

export const List = styled.ul`
  display: grid;
  max-height: 220px;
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

export const PrimaryButton = styled(ActionButton)`
  width: 100%;
  border-color: #5ee0c0;
  color: #04110c;
  background: #78f8df;
  font-weight: 650;
`;

export const TabButton = styled(ActionButton)`
  &[aria-pressed="true"] {
    border-color: #8ce7f5;
    color: #041018;
    background: #8ce7f5;
  }
`;

export const Card = styled.section`
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid #304960;
  border-radius: 6px;
  background: #132338;
`;

export const CardHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

export const CardTitle = styled.h3`
  margin: 0;
  color: #8ce7f5;
  font-size: 13px;
  font-weight: 650;
`;

export const Empty = styled.p`
  margin: 0;
  padding: 14px 10px;
  border: 1px dashed #3a5570;
  border-radius: 5px;
  color: #b7cce0;
  text-align: center;
`;

export const Hint = styled.p`
  margin: 0;
  color: #b7cce0;
  font-size: 12px;
`;

export const Badge = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  box-sizing: border-box;
  min-height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  color: #8ce7f5;
  background: #1d3b55;
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
`;

export const WaitText = styled.span`
  color: #fde68a;
  font-size: 12px;
  white-space: nowrap;
`;

export const Meta = styled.span`
  color: #b7cce0;
  font-size: 12px;
`;

export const NameButton = styled.button`
  padding: 0;
  border: 0;
  color: #eef5ff;
  background: none;
  font: inherit;
  font-weight: 650;
  text-align: left;
  cursor: pointer;

  small {
    margin-left: 4px;
    color: #b7cce0;
    font-weight: 400;
  }
`;

export const SortChip = styled.button`
  padding: 2px 8px;
  border: 1px solid #466f8c;
  border-radius: 4px;
  color: #b7cce0;
  background: #0e1b2c;
  font: inherit;
  font-size: 12px;
  cursor: pointer;

  &[aria-pressed="true"] {
    border-color: #8ce7f5;
    color: #041018;
    background: #8ce7f5;
  }
`;

export const JoinGrid = styled.div<{ $detail?: boolean }>`
  display: grid;
  grid-template-columns: ${({ $detail }) =>
    $detail ? "minmax(0, 1fr)" : "minmax(0, 1.15fr) minmax(0, 0.85fr)"};
  gap: 10px;
  align-items: start;

  @media (max-width: 620px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const Stack = styled.div`
  display: grid;
  gap: 10px;
`;

export const Split = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;

  @media (max-width: 620px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const Metrics = styled.div<{ $cols?: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $cols }) => $cols ?? 3}, minmax(0, 1fr));
  gap: 8px;

  @media (max-width: 620px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

export const Metric = styled.div`
  padding: 8px;
  border: 1px solid #304960;
  border-radius: 6px;
  background: #0e1b2c;

  span {
    display: block;
    color: #b7cce0;
    font-size: 11px;
  }

  strong {
    display: block;
    margin-top: 2px;
    overflow-wrap: anywhere;
    color: #eef5ff;
    font-weight: 650;
  }
`;

export const Field = styled.label`
  display: grid;
  gap: 4px;
  color: #b7cce0;
  font-size: 12px;

  input {
    min-width: 0;
    padding: 7px 9px;
    color: #e6f4ff;
    background: #0b1625;
    border: 1px solid #5b86a6;
    border-radius: 4px;
    font: inherit;
    font-size: 14px;
  }
`;

export const CostBar = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 8px;
  border-radius: 5px;
  color: #b7cce0;
  background: #0e1b2c;
  font-size: 12px;

  strong {
    color: #8ce7f5;
  }
`;

export const InviteBar = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 6px;

  input {
    min-width: 0;
    padding: 7px 9px;
    color: #e6f4ff;
    background: #0b1625;
    border: 1px solid #5b86a6;
    border-radius: 4px;
    font: inherit;
  }
`;

export const Fold = styled.details<{ $danger?: boolean }>`
  padding: 8px 10px;
  border: 1px solid ${({ $danger }) => ($danger ? "#b45363" : "#304960")};
  border-radius: 5px;
  background: ${({ $danger }) => ($danger ? "#2a1218" : "#0e1b2c")};

  summary {
    color: ${({ $danger }) => ($danger ? "#fecdd3" : "#b7cce0")};
    cursor: pointer;
  }

  p {
    margin: 8px 0;
    color: #b7cce0;
  }

  code {
    overflow-wrap: anywhere;
  }
`;

export const GuildTable = styled.table`
  width: 100%;
  border-collapse: collapse;

  th {
    padding: 6px 8px;
    color: #b7cce0;
    font-size: 12px;
    font-weight: 500;
    text-align: left;
    border-bottom: 1px solid #304960;
  }

  td {
    padding: 8px;
    border-bottom: 1px solid #263c52;
    vertical-align: middle;
  }

  th.num,
  td.num {
    text-align: right;
  }

  tr.mine {
    background: #163044;
  }
`;

export const Row = styled.div`
  display: grid;
  gap: 6px;
  padding: 8px 0;

  & + & {
    border-top: 1px solid #263c52;
  }
`;

export const RowLine = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

export function GuildTransactionButton({
  call,
  target,
  primary,
  pendingLabel,
  button,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  call: string;
  target?: string | number;
  primary?: boolean;
  pendingLabel?: string;
  button?: ElementType;
}) {
  return (
    <OrderButton
      {...props}
      button={button ?? (primary ? PrimaryButton : ActionButton)}
      action={localGame ? guildActionKey(call, target) : undefined}
      pendingLabel={pendingLabel}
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

export function shortAddress(addr: string) {
  return addr.length > 13 ? `${addr.slice(0, 6)}…${addr.slice(-5)}` : addr;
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
