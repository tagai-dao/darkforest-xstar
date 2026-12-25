import { OrderSpinner } from "./OrderSpinner";
import {
  batchOrder,
  minimumWithdrawal,
  withdrawalAmount,
  type BatchAmount,
} from "@backend/GameLogic/batchWithdrawal";
import { submitBrowserOrder } from "@backend/BrowserWallet/orders";
import { CONTRACT_PRECISION } from "@df/constants";
import type { Planet } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useState, useEffect } from "react";
import { confirmedExchange } from "@backend/BrowserWallet/exchange";
import styled from "styled-components";
import { PlanetPanel } from "../Styles/mapPanel";
import { formatUnits } from "viem";
import { ScoreStakeNotice } from "./ScoreStakeNotice";
import { useUIManager } from "../Utils/AppHooks";
import {
  copyText,
  formatWithdrawSilverOrder,
} from "@backend/GameLogic/moveOrder";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";
import { materialNames } from "../Utils/materialColor";
import { useBrowserMode, useBrowserPending } from "../Utils/useBrowserMode";

const Panel = styled(PlanetPanel)`
  header,
  footer {
    display: flex;
    gap: 4px;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
  }
  b {
    color: #77f4dc;
    font-size: 14px;
  }
  small {
    display: block;
    color: #a4bfcb;
    font-size: 11px;
  }
  small[role="alert"] {
    color: #ffab94;
  }
  .resources {
    max-height: 165px;
    overflow-y: auto;
    scrollbar-width: thin;
  }
  .resource {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 32%;
    gap: 4px;
    align-items: center;
    min-height: 33px;
    border-top: 1px solid #264450;
    padding: 0 3px;
  }
  .resource:first-child {
    border: none;
    min-height: 22px;
  }
  .resource > span {
    text-align: right;
    overflow-wrap: anywhere;
  }
  .resource[data-checked="true"] {
    background: #154341;
  }
  label {
    display: flex;
    align-items: center;
    gap: 5px;
    min-height: 32px;
    cursor: pointer;
    overflow-wrap: anywhere;
  }
  input[type="checkbox"] {
    appearance: auto;
    width: 16px;
    height: 16px;
    margin: 0;
    flex: none;
    accent-color: #59edd8;
    cursor: pointer;
  }
  input[type="number"] {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    text-align: right;
    background: #09142a;
    color: inherit;
    border: 1px solid #466583;
    border-radius: 4px;
    padding: 3px;
    appearance: textfield;
  }
  input::-webkit-inner-spin-button {
    appearance: none;
  }
  input[aria-invalid="true"] {
    border-color: #ff9b86;
  }
  button {
    background: #1c3952;
    color: #89f8e8;
    border: 1px solid #47827f;
    border-radius: 5px;
    padding: 4px 7px;
    cursor: pointer;
  }
  button:disabled,
  input:disabled {
    opacity: 0.45;
    cursor: default;
  }
  footer {
    margin-top: 3px;
    border-top: 1px solid #315c70;
    padding-top: 6px;
    flex-wrap: wrap;
  }
  strong {
    color: #77f4dc;
  }
`;
const raw = (n: number) => BigInt(Math.round(Number(n) * CONTRACT_PRECISION));
const show = (v: bigint) => formatUnits(v, 3);

export function BatchWithdrawal({ planet }: { planet: Planet }) {
  const ui = useUIManager(),
    direct = useBrowserMode(),
    pending = useBrowserPending();
  const [values, set] = useState<Record<number, string>>({});
  const account = ui.getAccount();
  const own = !!account && planet.owner.toLowerCase() === account.toLowerCase();
  useEffect(() => {
    const sub = confirmedExchange.subscribe((event) => {
      if (
        event.planet === planet.locationId &&
        event.player.toLowerCase() === account?.toLowerCase() &&
        event.world.toLowerCase() === ui.getContractAddress().toLowerCase()
      )
        set({});
    });
    return () => sub.unsubscribe();
  }, [planet.locationId, account, ui]);
  if (
    !account ||
    !ui.canLaunchFrom(planet) ||
    planet.junkOwner?.toLowerCase() !== planet.owner.toLowerCase() ||
    planet.destroyed ||
    planet.frozen
  )
    return null;
  const options = [
    { id: 0, available: raw(planet.silver), cap: raw(planet.silverCap) },
    // 公会代管只能提取银，材料提取仍只允许星球主人。
    ...(own ? (planet.materials ?? []) : [])
      .filter(
        (m) =>
          m &&
          m.materialId >= 1 &&
          m.materialId <= 11 &&
          Number(m.materialAmount) > 0,
      )
      .map((m) => ({
        id: Number(m.materialId),
        available: raw(m.materialAmount),
        cap: raw(m.cap),
      })),
  ].filter((r) => r.available > 0n && r.cap > 0n);
  const eligible = options.filter(
    (r) => r.available >= minimumWithdrawal(r.cap),
  );
  const selected: BatchAmount[] = [];
  const invalid = new Set<number>();
  for (const r of options) {
    const amount = withdrawalAmount(values[r.id]);
    if (amount === undefined) continue;
    if (!amount || amount < minimumWithdrawal(r.cap) || amount > r.available)
      invalid.add(r.id);
    else selected.push({ ...r, amount });
  }
  const fee = ui.getGameManager().getTransactionFee();
  const silver = selected.find((item) => item.id === 0);
  const order =
    selected.length && !invalid.size
      ? own
        ? batchOrder(planet.locationId, selected, fee)
        : silver
          ? {
              score: silver.amount,
              text: formatWithdrawSilverOrder({
                planetId: planet.locationId,
                displayAmount: Number(
                  silver.amount / BigInt(CONTRACT_PRECISION),
                ),
                entryFeeWei: fee,
              }),
            }
          : undefined
      : undefined;
  const action = "batch:" + planet.locationId;
  const submit = () => {
    if (!order) return;
    if (submitBrowserOrder(ui, order.text, action)) return;
    void copyText(order.text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        copied,
        text: copied ? "" : order.text,
        kind: "convert-score",
        label: t("批量换分单已复制，请交给 Agent 执行"),
      });
    });
  };
  const all =
    eligible.length > 0 &&
    eligible.every((r) => values[r.id] === show(r.available));
  return (
    <Panel>
      <header>
        <b>{t("批量换分")}</b>
        <button
          type="button"
          disabled={!eligible.length}
          onClick={() =>
            set(
              all
                ? {}
                : Object.fromEntries(
                    eligible.map((r) => [r.id, show(r.available)]),
                  ),
            )
          }
        >
          {all ? t("清空选择") : t("全部提取")}
        </button>
      </header>
      <ScoreStakeNotice />
      <small>{t("每项最低 10%，整笔只收一次操作费。")}</small>
      <div className="resources">
        {options.length > 0 && (
          <small className="resource">
            <bdi>{t("银和材料")}</bdi>
            <span>{t("库存 / 最低")}</span>
            <span>{t("提取数量")}</span>
          </small>
        )}
        {options.length === 0 && <small>{t("请先运入银或材料。")}</small>}
        {options.map((r) => {
          const checked = values[r.id] !== undefined;
          const min = show(minimumWithdrawal(r.cap));
          const disabled = r.available < minimumWithdrawal(r.cap);
          const name = r.id === 0 ? t("银") : materialNames[r.id];
          return (
            <div key={r.id} className="resource" data-checked={checked}>
              <label>
                <input
                  type="checkbox"
                  aria-label={name}
                  checked={checked}
                  disabled={!checked && disabled}
                  onChange={() => {
                    const next = { ...values };
                    if (checked) delete next[r.id];
                    else next[r.id] = show(r.available);
                    set(next);
                  }}
                />
                {name}
              </label>
              <span>
                {show(r.available)} / {min}
              </span>
              <input
                type="number"
                aria-label={name + " " + t("提取数量")}
                disabled={!checked || disabled}
                min="0"
                step="0.001"
                max={show(r.available)}
                value={values[r.id] ?? ""}
                aria-invalid={invalid.has(r.id)}
                onChange={(e) =>
                  set({
                    ...values,
                    [r.id]: e.target.value,
                  })
                }
                onBlur={() => {
                  if (withdrawalAmount(values[r.id]) !== undefined) return;
                  const next = { ...values };
                  delete next[r.id];
                  set(next);
                }}
              />
            </div>
          );
        })}
      </div>
      {invalid.size > 0 && (
        <small role="alert">{t("请检查最低数量、库存和小数位数。")}</small>
      )}
      <footer>
        <strong>
          {t("预计新增")} +
          {order
            ? show(order.score).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
            : "0"}{" "}
          {t("分")}
        </strong>
        <button
          type="button"
          data-guide-target="convert-score"
          onClick={submit}
          disabled={!order}
          aria-busy={pending === action}
        >
          {pending === action ? (
            <OrderSpinner />
          ) : direct ? (
            t("确认换分")
          ) : (
            t("复制批量换分单")
          )}
        </button>
      </footer>
    </Panel>
  );
}
