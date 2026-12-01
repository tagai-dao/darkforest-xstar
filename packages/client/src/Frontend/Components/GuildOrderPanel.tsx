import { GuildRole, GuildStatus } from "@df/types";
import { useComponentValue, useEntityQuery } from "@latticexyz/react";
import { type Entity, getComponentValue, HasValue } from "@latticexyz/recs";
import {
  decodeEntity,
  encodeEntity,
  singletonEntity,
} from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useState } from "react";
import styled from "styled-components";
import {
  type Address,
  formatUnits,
  getAddress,
  isAddress,
  isAddressEqual,
  zeroAddress,
} from "viem";

import {
  copyText,
  formatGuildCreateOrder,
  formatGuildInviteOrder,
} from "../../Backend/GameLogic/moveOrder";
import { readGuildCreateFee } from "./guildCreateFee";
import { WalletActionDialog } from "./WalletActionDialog";

const Sections = styled.div`
  display: grid;
  gap: 16px;

  h3 {
    margin: 0 0 6px;
    font-size: 15px;
    color: #e4f3ff;
  }

  p {
    margin: 0;
    color: #b7cce0;
  }
`;

const List = styled.ul`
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

  code {
    font-size: 12px;
  }

  small {
    flex: none;
    color: #a6d8f3;
  }
`;

const Form = styled.form`
  display: grid;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid #304960;

  label {
    display: grid;
    gap: 4px;
    color: #c7dbee;
  }

  input {
    min-width: 0;
    padding: 7px 9px;
    color: #e6f4ff;
    background: #0b1625;
    border: 1px solid #3e5e79;
    border-radius: 4px;
    font: inherit;
  }

  strong {
    color: #a4e8fb;
    overflow-wrap: anywhere;
  }
`;

const ActionButton = styled.button`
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

function roleName(role: number | undefined) {
  switch (role) {
    case GuildRole.LEADER:
      return "会长";
    case GuildRole.OFFICER:
      return "官员";
    case GuildRole.MEMBER:
      return "成员";
    default:
      return "待同步";
  }
}

export function useCurrentGuild(account: Address | undefined) {
  const {
    components: { GuildHistory, GuildMember, GuildName, Player, SyncProgress },
  } = useMUD();
  const player = account && account !== zeroAddress ? account : undefined;
  const playerEntity =
    player && encodeEntity(Player.metadata.keySchema, { owner: player });
  const historyEntity =
    player && encodeEntity(GuildHistory.metadata.keySchema, { player });
  const ready =
    useComponentValue(SyncProgress, singletonEntity)?.step === "live";
  const registered = Boolean(useComponentValue(Player, playerEntity)?.index);
  const memberId =
    useComponentValue(GuildHistory, historyEntity)?.curMemberId ?? 0;
  const guildId = memberId >> 16;
  const guildEntity = guildId
    ? encodeEntity(GuildName.metadata.keySchema, { id: guildId })
    : undefined;
  const name = useComponentValue(GuildName, guildEntity)?.name;
  const memberEntity = memberId
    ? encodeEntity(GuildMember.metadata.keySchema, { memberId })
    : undefined;
  const role = useComponentValue(GuildMember, memberEntity)?.role;

  return { ready, registered, guildId, name: name || `公会 #${guildId}`, role };
}

function GuildListEntry({ entity }: { entity: Entity }) {
  const {
    components: { Guild, GuildName },
  } = useMUD();
  const guild = useComponentValue(Guild, entity);
  const name = useComponentValue(GuildName, entity)?.name;
  if (!guild) return null;
  const id = decodeEntity(Guild.metadata.keySchema, entity).id;

  return (
    <li>
      <span>{name || `公会 #${id}`}</span>
      <small>
        #{id} · {guild.number} 人
      </small>
    </li>
  );
}

function GuildDirectory() {
  const {
    components: { Guild },
  } = useMUD();
  const guildEntities = useEntityQuery([
    HasValue(Guild, { status: GuildStatus.ACTIVE }),
  ]);

  return (
    <section>
      <h3>公会列表</h3>
      {guildEntities.length ? (
        <List>
          {[...guildEntities].sort().map((entity) => (
            <GuildListEntry key={entity} entity={entity} />
          ))}
        </List>
      ) : (
        <p>当前没有活跃的公会。</p>
      )}
    </section>
  );
}

function GuildMembers({
  guildId,
  role,
  account,
}: {
  guildId: number;
  role: number | undefined;
  account: Address;
}) {
  const {
    components: { GuildMember },
  } = useMUD();
  const activeMembers = useEntityQuery([HasValue(GuildMember, { leftAt: 0n })]);
  const members = activeMembers
    .flatMap((entity) => {
      const { memberId } = decodeEntity(GuildMember.metadata.keySchema, entity);
      if (memberId >> 16 !== guildId) return [];
      const member = getComponentValue(GuildMember, entity);
      return member ? [member] : [];
    })
    .sort((a, b) => b.role - a.role || a.addr.localeCompare(b.addr));

  return (
    <section>
      <h3>公会成员 · {members.length} 人</h3>
      <p>我的身份：{roleName(role)}</p>
      {members.length ? (
        <List>
          {members.map(({ addr, role }) => (
            <li key={addr}>
              <code>{addr}</code>
              <small>
                {roleName(role)}
                {addr.toLowerCase() === account.toLowerCase() ? " · 我" : ""}
              </small>
            </li>
          ))}
        </List>
      ) : (
        <p>成员资料同步中。</p>
      )}
    </section>
  );
}

function useGuildOrderCopy() {
  const [notice, setNotice] = useState("");
  const copy = async (order: string) => {
    const copied = await copyText(order);
    setNotice(copied ? "已复制。请粘贴给 Agent 执行。" : "复制失败，请重试。");
  };
  return { notice, setNotice, copy };
}

function CreateGuildForm({
  account,
  worldAddress,
}: {
  account: Address;
  worldAddress: Address;
}) {
  const {
    network: { publicClient },
  } = useMUD();
  const [name, setName] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [quote, setQuote] = useState<bigint | "error">();
  const { notice, setNotice, copy } = useGuildOrderCopy();
  const hasName = name.trim().length > 0;
  const { id: chainId, nativeCurrency } = publicClient.chain;

  useEffect(() => {
    if (!hasName) return;
    let cancelled = false;
    void readGuildCreateFee(publicClient, worldAddress).then(
      (fee) => {
        if (!cancelled) setQuote(fee);
      },
      () => {
        if (!cancelled) setQuote("error");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [hasName, attempt, publicClient, worldAddress]);

  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        if (!hasName || typeof quote !== "bigint") return;
        void copy(
          formatGuildCreateOrder(
            { chainId, worldAddress, account },
            name.trim(),
            quote,
          ),
        );
      }}
    >
      <h3>创建公会</h3>
      <label>
        公会名称
        <input
          value={name}
          required
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value);
            if (!event.target.value.trim()) setQuote(undefined);
            setNotice("");
          }}
        />
      </label>
      {hasName &&
        (quote === "error" ? (
          <>
            <p role="status">暂时无法读取链上创建费用。</p>
            <ActionButton
              type="button"
              onClick={() => {
                setQuote(undefined);
                setAttempt((current) => current + 1);
              }}
            >
              重新读取
            </ActionButton>
          </>
        ) : (
          <p role="status">
            {typeof quote === "bigint" ? (
              <>
                链上创建费用{" "}
                <strong>
                  {formatUnits(quote, nativeCurrency.decimals)}{" "}
                  {nativeCurrency.symbol}
                </strong>
                ，另计 Gas。
              </>
            ) : (
              "正在读取链上创建费用…"
            )}
          </p>
        ))}
      <ActionButton
        type="submit"
        disabled={!hasName || typeof quote !== "bigint"}
      >
        复制创建指令
      </ActionButton>
      {notice && <p role="status">{notice}</p>}
    </Form>
  );
}

function InviteGuildForm({
  account,
  guildId,
  worldAddress,
}: {
  account: Address;
  guildId: number;
  worldAddress: Address;
}) {
  const {
    network: { publicClient },
  } = useMUD();
  const [address, setAddress] = useState("");
  const { notice, setNotice, copy } = useGuildOrderCopy();
  const invitee = address.trim();
  const valid =
    isAddress(invitee) &&
    invitee !== zeroAddress &&
    !isAddressEqual(invitee, account);

  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        const context = {
          chainId: publicClient.chain.id,
          worldAddress,
          account,
        };
        void copy(
          formatGuildInviteOrder(context, guildId, getAddress(invitee)),
        );
      }}
    >
      <h3>邀请成员</h3>
      <label>
        玩家钱包地址
        <input
          value={address}
          placeholder="0x…"
          required
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setAddress(event.target.value);
            setNotice("");
          }}
        />
      </label>
      <p>可邀请已注册且未加入公会的玩家。</p>
      {invitee && !valid && (
        <p role="status">请输入另一位玩家的有效钱包地址。</p>
      )}
      <ActionButton type="submit" disabled={!valid}>
        复制邀请指令
      </ActionButton>
      {notice && <p role="status">{notice}</p>}
    </Form>
  );
}

export function GuildOrderPanel({
  account,
  guild,
  onClose,
}: {
  account: Address | undefined;
  guild: ReturnType<typeof useCurrentGuild>;
  onClose: () => void;
}) {
  const {
    network: { worldAddress },
  } = useMUD();
  const hasWorld = isAddress(worldAddress) && worldAddress !== zeroAddress;
  const { ready, registered, guildId, name, role } = guild;
  return (
    <WalletActionDialog title={guildId ? name : "公会"} onClose={onClose}>
      <Sections>
        {!ready ? (
          <p>正在同步公会数据…</p>
        ) : guildId && account ? (
          <>
            <GuildMembers guildId={guildId} role={role} account={account} />
            {hasWorld &&
              (role === GuildRole.LEADER || role === GuildRole.OFFICER) && (
                <InviteGuildForm
                  key={guildId}
                  guildId={guildId}
                  account={account}
                  worldAddress={worldAddress}
                />
              )}
          </>
        ) : (
          <>
            <GuildDirectory />
            {!hasWorld ? (
              <p>当前游戏合约地址不可用。</p>
            ) : account && registered ? (
              <CreateGuildForm account={account} worldAddress={worldAddress} />
            ) : (
              <p>注册为玩家后即可创建公会。</p>
            )}
          </>
        )}
      </Sections>
    </WalletActionDialog>
  );
}
