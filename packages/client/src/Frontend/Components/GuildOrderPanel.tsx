import { localGame } from "@backend/BrowserWallet/tagai";
import { GuildRole, GuildStatus } from "@df/types";
import { t } from "@frontend/i18n/locale";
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
  formatGuildAcceptInvitationOrder,
  formatGuildActionOrder,
  formatGuildCreateOrder,
  formatGuildInviteOrder,
  type GuildAction,
} from "../../Backend/GameLogic/moveOrder";
import { readGuildCreateFee } from "./guildCreateFee";
import {
  formatGuildSilver,
  GuildButtons,
  GuildCandidateLists,
  GuildDetails,
} from "./GuildPanelDetails";
import {
  GuildTransactionButton,
  ActionButton,
  List,
  useGuildOrderCopy,
} from "./GuildPanelUI";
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

const DirectoryList = styled(List)`
  li {
    display: grid;
    gap: 5px;
  }
`;

const DirectoryToolbar = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;

  select {
    padding: 4px 6px;
    border: 1px solid #466f8c;
    border-radius: 4px;
    color: inherit;
    background: #14263b;
    font: inherit;
  }
`;

const CopyStatus = styled.p`
  position: sticky;
  bottom: 0;
  margin: 8px 0 0;
  padding: 8px;
  border: 1px solid #466f8c;
  border-radius: 5px;
  color: #e4f3ff;
  background: #14263b;
`;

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

  return {
    ready,
    registered,
    guildId,
    name: name || t("公会 #{0}", guildId),
    role,
  };
}

function GuildInvitationRow({
  entity,
  onAccept,
  coolingDown,
}: {
  entity: Entity;
  onAccept: (guildId: number) => void;
  coolingDown: boolean;
}) {
  const {
    components: { Guild, GuildName },
  } = useMUD();
  const guild = useComponentValue(Guild, entity);
  const name = useComponentValue(GuildName, entity)?.name;
  const id = decodeEntity(Guild.metadata.keySchema, entity).id;
  const label = name || t("公会 #{0}", id);

  return (
    <li>
      <span>
        {label} {name && <small>#{id}</small>}
      </span>
      {guild?.status === GuildStatus.ACTIVE ? (
        <GuildTransactionButton
          call="df__acceptInvitation"
          target={id}
          type="button"
          disabled={coolingDown}
          aria-label={t("接受 {0} 的邀请", label)}
          onClick={() => onAccept(id)}
        >
          {t("接受邀请")}
        </GuildTransactionButton>
      ) : (
        <small>
          {guild?.status === GuildStatus.DISBANDED
            ? t("公会已解散")
            : t("同步中…")}
        </small>
      )}
    </li>
  );
}

function useGuildJoinCooldown(
  account: Address | undefined,
  tick: number | undefined,
) {
  const {
    components: { GuildHistory, GuildMember, GuildConfig },
  } = useMUD();
  const historyEntity =
    account &&
    encodeEntity(GuildHistory.metadata.keySchema, { player: account });
  const history = useComponentValue(GuildHistory, historyEntity);
  const memberships = history?.memberIds;
  const lastId = !history?.curMemberId && memberships?.[memberships.length - 1];
  const memberEntity = lastId
    ? encodeEntity(GuildMember.metadata.keySchema, { memberId: lastId })
    : undefined;
  const last = useComponentValue(GuildMember, memberEntity);
  const config = useComponentValue(GuildConfig, singletonEntity);
  return last?.leftAt && !last.kicked && config && tick !== undefined
    ? Math.max(0, Number(last.leftAt + config.cooldownTicks) - tick)
    : 0;
}

function GuildDirectory({
  account,
  canApply,
  cooldown,
  submit,
}: {
  account?: Address;
  canApply: boolean;
  cooldown: number;
  submit: (guildId: number, action: GuildAction) => void;
}) {
  const {
    components: { Guild, GuildName, GuildCandidate },
  } = useMUD();
  const entities = useEntityQuery([
    HasValue(Guild, { status: GuildStatus.ACTIVE }),
  ]);
  const candidateEntity =
    account &&
    encodeEntity(GuildCandidate.metadata.keySchema, { player: account });
  const candidate = useComponentValue(GuildCandidate, candidateEntity);
  const [selected, setSelected] = useState<number>();
  const [order, setOrder] = useState("silver");
  const guilds = entities
    .flatMap((entity) => {
      const guild = getComponentValue(Guild, entity);
      if (!guild) return [];
      const { id } = decodeEntity(Guild.metadata.keySchema, entity);
      const name =
        getComponentValue(GuildName, entity)?.name || t("公会 #{0}", id);
      return [{ id, name, number: guild.number, silver: guild.silver }];
    })
    .sort((a, b) => {
      if (order === "name") return a.name.localeCompare(b.name) || a.id - b.id;
      if (order === "members") return b.number - a.number || a.id - b.id;
      if (order === "silver" && a.silver !== b.silver)
        return a.silver > b.silver ? -1 : 1;
      return a.id - b.id;
    });

  const joinAction = (id: number, name: string) => {
    if (!canApply) return null;
    if (candidate?.applications?.includes(id))
      return <small>{t("已申请 · 等待审批")}</small>;
    if (candidate?.invitations?.includes(id))
      return <small>{t("已收到邀请")}</small>;
    return (
      <GuildTransactionButton
        call="df__applyToGuild"
        target={id}
        type="button"
        disabled={cooldown > 0}
        aria-label={t("申请加入 {0}", name)}
        onClick={() => submit(id, { call: "df__applyToGuild", args: [id] })}
      >
        {t("申请加入")}
      </GuildTransactionButton>
    );
  };

  const selectedGuild = guilds.find(({ id }) => id === selected);
  if (selectedGuild) {
    return (
      <section>
        <ActionButton type="button" onClick={() => setSelected(undefined)}>
          {t("返回公会列表")}
        </ActionButton>
        <GuildDetails guildId={selectedGuild.id} account={account} />
        {joinAction(selectedGuild.id, selectedGuild.name)}
      </section>
    );
  }

  return (
    <section>
      <h3>
        {t("公会列表 ·")} {guilds.length} {t("个活跃公会")}
      </h3>
      {guilds.length ? (
        <>
          <DirectoryToolbar>
            {t("排序")}
            <select
              value={order}
              onChange={(event) => setOrder(event.target.value)}
            >
              <option value="silver">{t("公会分数")}</option>
              <option value="members">{t("成员人数")}</option>
              <option value="id">{t("公会编号")}</option>
              <option value="name">{t("公会名称")}</option>
            </select>
          </DirectoryToolbar>
          <DirectoryList>
            {guilds.map(({ id, name, number, silver }) => (
              <li key={id}>
                <span>
                  {name}{" "}
                  <small>
                    #{id} · {number} {t("人 ·")} {formatGuildSilver(silver)}{" "}
                    {t("分")}
                  </small>
                </span>
                <GuildButtons>
                  <ActionButton
                    type="button"
                    aria-label={t("查看 {0} 详情", name)}
                    onClick={() => setSelected(id)}
                  >
                    {t("查看详情")}
                  </ActionButton>
                  {joinAction(id, name)}
                </GuildButtons>
              </li>
            ))}
          </DirectoryList>
        </>
      ) : (
        <p>{t("当前没有活跃的公会。")}</p>
      )}
    </section>
  );
}

function GuildInvitations({
  account,
  worldAddress,
  cooldown,
}: {
  account: Address;
  worldAddress: Address;
  cooldown: number;
}) {
  const {
    network: { publicClient },
    components: { Guild, GuildCandidate },
  } = useMUD();
  const candidateEntity = encodeEntity(GuildCandidate.metadata.keySchema, {
    player: account,
  });
  const candidate = useComponentValue(GuildCandidate, candidateEntity);
  const guildIds = [...new Set(candidate?.invitations)];
  const { notice, copy } = useGuildOrderCopy();
  const accept = (guildId: number) => {
    const context = { chainId: publicClient.chain.id, worldAddress, account };
    void copy(formatGuildAcceptInvitationOrder(context, guildId));
  };

  return (
    <section>
      <h3>{t("收到的邀请")}</h3>
      {guildIds.length ? (
        <>
          <p>
            {localGame
              ? t("点击「接受邀请」，在主钱包确认。")
              : t("点击「接受邀请」后，将指令粘贴给 Agent 执行。")}
          </p>
          <List>
            {guildIds.map((id) => (
              <GuildInvitationRow
                key={id}
                entity={encodeEntity(Guild.metadata.keySchema, { id })}
                onAccept={accept}
                coolingDown={cooldown > 0}
              />
            ))}
          </List>
          {notice && <p role="status">{notice}</p>}
        </>
      ) : (
        <p>{t("暂无公会邀请。")}</p>
      )}
    </section>
  );
}

function CreateGuildForm({
  account,
  worldAddress,
  balance,
}: {
  account: Address;
  worldAddress: Address;
  balance?: bigint;
}) {
  const {
    network: { publicClient },
  } = useMUD();
  const [name, setName] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [quote, setQuote] = useState<bigint | "error">();
  const { notice, setNotice, copy } = useGuildOrderCopy();
  const hasName = name.trim().length > 0;
  const insufficient =
    typeof quote === "bigint" && balance !== undefined && balance < quote;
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
        if (!hasName || typeof quote !== "bigint" || insufficient) return;
        void copy(
          formatGuildCreateOrder(
            { chainId, worldAddress, account },
            name.trim(),
            quote,
          ),
        );
      }}
    >
      <h3>{t("创建公会")}</h3>
      {balance !== undefined && (
        <p>
          {t("钱包余额")} {formatUnits(balance, nativeCurrency.decimals)}{" "}
          {nativeCurrency.symbol}
        </p>
      )}
      <label>
        {t("公会名称")}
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
            <p role="status">{t("暂时无法读取链上创建费用。")}</p>
            <ActionButton
              type="button"
              onClick={() => {
                setQuote(undefined);
                setAttempt((current) => current + 1);
              }}
            >
              {t("重新读取")}
            </ActionButton>
          </>
        ) : (
          <p role="status">
            {typeof quote === "bigint" ? (
              <>
                {t("链上创建费用")}{" "}
                <strong>
                  {formatUnits(quote, nativeCurrency.decimals)}{" "}
                  {nativeCurrency.symbol}
                </strong>
                {t("，另计 Gas。")}
              </>
            ) : (
              t("正在读取链上创建费用…")
            )}
          </p>
        ))}
      <GuildTransactionButton
        call="df__createGuild"
        type="submit"
        disabled={!hasName || typeof quote !== "bigint" || insufficient}
      >
        {localGame ? t("创建公会") : t("复制创建指令")}
      </GuildTransactionButton>
      {insufficient && <p role="status">{t("钱包余额低于创建费用。")}</p>}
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
      <h3>{t("邀请成员")}</h3>
      <label>
        {t("玩家钱包地址")}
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
      <p>{t("可邀请已注册且未加入公会的玩家。")}</p>
      {invitee && !valid && (
        <p role="status">{t("请输入另一位玩家的有效钱包地址。")}</p>
      )}
      <GuildTransactionButton
        call="df__inviteToGuild"
        type="submit"
        disabled={!valid}
      >
        {localGame ? t("邀请成员") : t("复制邀请指令")}
      </GuildTransactionButton>
      {notice && <p role="status">{notice}</p>}
    </Form>
  );
}

export function GuildOrderPanel({
  account,
  guild,
  tick,
  balance,
  onClose,
}: {
  account: Address | undefined;
  guild: ReturnType<typeof useCurrentGuild>;
  tick?: number;
  balance?: bigint;
  onClose: () => void;
}) {
  const {
    network: { publicClient, worldAddress },
  } = useMUD();
  const hasWorld = isAddress(worldAddress) && worldAddress !== zeroAddress;
  const { ready, registered, guildId, name, role } = guild;
  const cooldown = useGuildJoinCooldown(account, tick);
  const [showDirectory, setShowDirectory] = useState(false);
  const { notice, setNotice, copy } = useGuildOrderCopy();
  const submit = (targetGuildId: number, action: GuildAction) => {
    if (!hasWorld || !account || !registered) return;
    const context = { chainId: publicClient.chain.id, worldAddress, account };
    void copy(formatGuildActionOrder(context, targetGuildId, action));
  };
  const roleCanManage = role === GuildRole.LEADER || role === GuildRole.OFFICER;
  const canAct = hasWorld && registered && !!account;

  return (
    <WalletActionDialog
      title={guildId ? name : t("公会")}
      wide
      onClose={onClose}
    >
      <Sections>
        {!ready ? (
          <p>{t("正在同步公会数据…")}</p>
        ) : guildId && account ? (
          <>
            <GuildButtons aria-label={t("公会视图")} role="group">
              <ActionButton
                type="button"
                aria-pressed={!showDirectory}
                onClick={() => {
                  setShowDirectory(false);
                  setNotice("");
                }}
              >
                {t("我的公会")}
              </ActionButton>
              <ActionButton
                type="button"
                aria-pressed={showDirectory}
                onClick={() => {
                  setShowDirectory(true);
                  setNotice("");
                }}
              >
                {t("公会列表")}
              </ActionButton>
            </GuildButtons>
            {showDirectory ? (
              <GuildDirectory
                account={account}
                canApply={false}
                cooldown={0}
                submit={submit}
              />
            ) : (
              <>
                <GuildDetails
                  guildId={guildId}
                  account={account}
                  ownRole={role ?? GuildRole.NONE}
                  submit={
                    canAct ? (action) => submit(guildId, action) : undefined
                  }
                />
                {hasWorld && registered && roleCanManage && (
                  <>
                    <GuildCandidateLists
                      guildId={guildId}
                      submit={(action) => submit(guildId, action)}
                    />
                    <InviteGuildForm
                      key={guildId}
                      guildId={guildId}
                      account={account}
                      worldAddress={worldAddress}
                    />
                  </>
                )}
              </>
            )}
          </>
        ) : (
          <>
            {cooldown > 0 && (
              <p role="status">
                {t("入会冷却剩余")} {cooldown.toLocaleString("zh-CN")}{" "}
                {t("tick，结束后可申请或接受邀请。")}
              </p>
            )}
            {hasWorld && account && registered && (
              <GuildInvitations
                account={account}
                worldAddress={worldAddress}
                cooldown={cooldown}
              />
            )}
            <GuildDirectory
              account={account}
              canApply={canAct}
              cooldown={cooldown}
              submit={submit}
            />
            {!hasWorld ? (
              <p>{t("当前游戏合约地址不可用。")}</p>
            ) : account && registered ? (
              <CreateGuildForm
                account={account}
                worldAddress={worldAddress}
                balance={balance}
              />
            ) : (
              <p>{t("注册为玩家后即可创建公会。")}</p>
            )}
          </>
        )}
      </Sections>
      {notice && <CopyStatus role="status">{notice}</CopyStatus>}
    </WalletActionDialog>
  );
}
