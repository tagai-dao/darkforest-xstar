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
import { useEffect, useMemo, useState } from "react";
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
  ActionButton,
  Badge,
  Card,
  CardHead,
  CardTitle,
  CostBar,
  Empty,
  Field,
  GuildTable,
  GuildTransactionButton,
  Hint,
  InviteBar,
  JoinGrid,
  Meta,
  NameButton,
  roleName,
  Row,
  RowLine,
  SortChip,
  Split,
  Stack,
  TabButton,
  useGuildOrderCopy,
  WaitText,
} from "./GuildPanelUI";
import { WalletActionDialog } from "./WalletActionDialog";

const Sections = styled.div`
  display: grid;
  gap: 12px;

  p {
    margin: 0;
    color: #b7cce0;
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

const ApplyBar = styled.div`
  display: flex;
  justify-content: flex-end;
`;

const SORTS = [
  { id: "silver", label: t("分数") },
  { id: "members", label: t("人数") },
  { id: "name", label: t("名称") },
] as const;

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

export function useGuildInvitations(account: Address | undefined) {
  const {
    components: { GuildCandidate },
  } = useMUD();
  const entity =
    account && account !== zeroAddress
      ? encodeEntity(GuildCandidate.metadata.keySchema, { player: account })
      : undefined;
  const invitations = useComponentValue(GuildCandidate, entity)?.invitations;
  return useMemo(() => [...new Set(invitations)], [invitations]);
}

function memberLabel(number: number, maxMembers?: number) {
  return maxMembers
    ? t("{0} / {1} 人", number, maxMembers)
    : t("{0} 人", number);
}

function guildMaxMembers(value: number | undefined) {
  const max = Number(value ?? 0);
  return max > 0 ? max : undefined;
}

function GuildInvitationRow({
  entity,
  maxMembers,
  onAccept,
  coolingDown,
}: {
  entity: Entity;
  maxMembers?: number;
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
    <Row>
      <RowLine>
        <div>
          <div>
            {label} {name && <Meta>#{id}</Meta>}
          </div>
          {guild && (
            <Meta>
              {memberLabel(guild.number, maxMembers)} ·{" "}
              {formatGuildSilver(guild.silver)} {t("分")}
            </Meta>
          )}
        </div>
        {guild?.status === GuildStatus.ACTIVE ? (
          <GuildTransactionButton
            call="df__acceptInvitation"
            target={id}
            type="button"
            disabled={coolingDown}
            aria-label={t("接受 {0} 的邀请", label)}
            onClick={() => onAccept(id)}
          >
            {coolingDown ? t("冷却中") : t("接受邀请")}
          </GuildTransactionButton>
        ) : (
          <Meta>
            {guild?.status === GuildStatus.DISBANDED
              ? t("公会已解散")
              : t("同步中…")}
          </Meta>
        )}
      </RowLine>
    </Row>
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
  variant = "compact",
  ownGuildId,
  onInspectingChange,
}: {
  account?: Address;
  canApply: boolean;
  cooldown: number;
  submit: (guildId: number, action: GuildAction) => void;
  variant?: "compact" | "table";
  ownGuildId?: number;
  onInspectingChange?: (inspecting: boolean) => void;
}) {
  const {
    components: { Guild, GuildName, GuildCandidate, GuildConfig },
  } = useMUD();
  const entities = useEntityQuery([
    HasValue(Guild, { status: GuildStatus.ACTIVE }),
  ]);
  const candidateEntity =
    account &&
    encodeEntity(GuildCandidate.metadata.keySchema, { player: account });
  const candidate = useComponentValue(GuildCandidate, candidateEntity);
  const maxMembers = guildMaxMembers(
    useComponentValue(GuildConfig, singletonEntity)?.maxMembers,
  );
  const [selected, setSelected] = useState<number>();
  const [order, setOrder] = useState<(typeof SORTS)[number]["id"]>("silver");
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

  const inspect = (id: number | undefined) => {
    setSelected(id);
    onInspectingChange?.(id !== undefined);
  };

  const joinAction = (id: number, name: string) => {
    if (!canApply) return null;
    if (candidate?.applications?.includes(id))
      return <WaitText>{t("等待审批")}</WaitText>;
    if (candidate?.invitations?.includes(id))
      return <Badge>{t("已收到邀请")}</Badge>;
    return (
      <GuildTransactionButton
        call="df__applyToGuild"
        target={id}
        type="button"
        disabled={cooldown > 0}
        aria-label={t("申请加入 {0}", name)}
        onClick={() => submit(id, { call: "df__applyToGuild", args: [id] })}
      >
        {cooldown > 0 ? t("冷却中") : t("申请加入")}
      </GuildTransactionButton>
    );
  };

  const selectedGuild = guilds.find(({ id }) => id === selected);
  if (selectedGuild) {
    return (
      <Stack>
        <ActionButton type="button" onClick={() => inspect(undefined)}>
          {t("返回公会列表")}
        </ActionButton>
        <GuildDetails
          guildId={selectedGuild.id}
          account={account}
          footer={
            canApply ? (
              <ApplyBar>
                {joinAction(selectedGuild.id, selectedGuild.name)}
              </ApplyBar>
            ) : undefined
          }
        />
      </Stack>
    );
  }

  const sorts = (
    <GuildButtons>
      {SORTS.map(({ id, label }) => (
        <SortChip
          key={id}
          type="button"
          aria-pressed={order === id}
          onClick={() => setOrder(id)}
        >
          {label}
        </SortChip>
      ))}
    </GuildButtons>
  );

  let directoryBody = <Empty>{t("当前没有活跃的公会")}</Empty>;
  if (guilds.length && variant === "table") {
    directoryBody = (
      <GuildTable>
        <thead>
          <tr>
            <th>{t("公会")}</th>
            <th className="num">{t("人数")}</th>
            <th className="num">{t("分数")}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {guilds.map(({ id, name, number, silver }) => (
            <tr key={id} className={id === ownGuildId ? "mine" : undefined}>
              <td>
                <NameButton
                  type="button"
                  aria-label={t("查看 {0} 详情", name)}
                  onClick={() => inspect(id)}
                >
                  {name} <small>#{id}</small>
                </NameButton>{" "}
                {id === ownGuildId && <Badge>{t("我的公会")}</Badge>}
              </td>
              <td className="num">{memberLabel(number, maxMembers)}</td>
              <td className="num">{formatGuildSilver(silver)}</td>
              <td className="num">
                <ActionButton
                  type="button"
                  aria-label={t("查看 {0} 详情", name)}
                  onClick={() => inspect(id)}
                >
                  {t("查看")}
                </ActionButton>
              </td>
            </tr>
          ))}
        </tbody>
      </GuildTable>
    );
  } else if (guilds.length) {
    directoryBody = (
      <div>
        {guilds.map(({ id, name, number, silver }) => (
          <Row key={id}>
            <RowLine>
              <NameButton
                type="button"
                aria-label={t("查看 {0} 详情", name)}
                onClick={() => inspect(id)}
              >
                {name} <small>#{id}</small>
              </NameButton>
              <Meta>{memberLabel(number, maxMembers)}</Meta>
            </RowLine>
            <RowLine>
              <Meta>
                {formatGuildSilver(silver)} {t("分")}
              </Meta>
              {joinAction(id, name)}
            </RowLine>
          </Row>
        ))}
      </div>
    );
  }

  return (
    <Card>
      <CardHead>
        <CardTitle>
          {variant === "table"
            ? t("{0} 个活跃公会", guilds.length)
            : t("公会列表 · {0}", guilds.length)}
        </CardTitle>
        {guilds.length > 0 && sorts}
      </CardHead>
      {directoryBody}
    </Card>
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
    components: { Guild, GuildConfig },
  } = useMUD();
  const maxMembers = guildMaxMembers(
    useComponentValue(GuildConfig, singletonEntity)?.maxMembers,
  );
  const guildIds = useGuildInvitations(account);
  const { notice, copy } = useGuildOrderCopy();
  const accept = (guildId: number) => {
    const context = { chainId: publicClient.chain.id, worldAddress, account };
    void copy(formatGuildAcceptInvitationOrder(context, guildId));
  };

  return (
    <Card>
      <CardTitle>
        {t("收到的邀请")}
        {guildIds.length ? ` · ${guildIds.length}` : ""}
      </CardTitle>
      {guildIds.length ? (
        <>
          <Hint>
            {localGame
              ? t("点击「接受邀请」，在主钱包确认。")
              : t("点击「接受邀请」后，将指令粘贴给 Agent 执行。")}
          </Hint>
          <div>
            {guildIds.map((id) => (
              <GuildInvitationRow
                key={id}
                entity={encodeEntity(Guild.metadata.keySchema, { id })}
                maxMembers={maxMembers}
                onAccept={accept}
                coolingDown={cooldown > 0}
              />
            ))}
          </div>
          {notice && <Hint role="status">{notice}</Hint>}
        </>
      ) : (
        <Empty>{t("暂无公会邀请")}</Empty>
      )}
    </Card>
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
  const balanceText =
    balance !== undefined
      ? `${formatUnits(balance, nativeCurrency.decimals)} ${nativeCurrency.symbol}`
      : "—";
  let feeText = "—";
  if (typeof quote === "bigint") {
    feeText = `${formatUnits(quote, nativeCurrency.decimals)} ${nativeCurrency.symbol}`;
  } else if (hasName) {
    feeText = t("读取中…");
  }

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
    <Card
      as="form"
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
      <CardTitle>{t("创建公会")}</CardTitle>
      <Field>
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
      </Field>
      <CostBar>
        <span>
          {t("钱包余额")} {balanceText}
        </span>
        <span>
          {t("费用")} <strong>{feeText}</strong>
          {typeof quote === "bigint" ? ` + ${t("Gas")}` : ""}
        </span>
      </CostBar>
      {quote === "error" && (
        <>
          <Hint role="status">{t("暂时无法读取链上创建费用。")}</Hint>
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
      )}
      <GuildTransactionButton
        call="df__createGuild"
        type="submit"
        primary
        pendingLabel={localGame ? t("创建中...") : undefined}
        disabled={!hasName || typeof quote !== "bigint" || insufficient}
      >
        {localGame ? t("创建公会") : t("复制创建指令")}
      </GuildTransactionButton>
      {insufficient && <Hint role="status">{t("钱包余额低于创建费用。")}</Hint>}
      {notice && <Hint role="status">{notice}</Hint>}
    </Card>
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
    <Card
      as="form"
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
      <CardTitle>{t("邀请成员")}</CardTitle>
      <InviteBar>
        <input
          value={address}
          placeholder="0x…"
          required
          autoComplete="off"
          spellCheck={false}
          aria-label={t("玩家钱包地址")}
          onChange={(event) => {
            setAddress(event.target.value);
            setNotice("");
          }}
        />
        <GuildTransactionButton
          call="df__inviteToGuild"
          type="submit"
          disabled={!valid}
        >
          {localGame ? t("邀请") : t("复制邀请指令")}
        </GuildTransactionButton>
      </InviteBar>
      <Hint>{t("可邀请已注册且未加入公会的玩家。")}</Hint>
      {invitee && !valid && (
        <Hint role="status">{t("请输入另一位玩家的有效钱包地址。")}</Hint>
      )}
      {notice && <Hint role="status">{notice}</Hint>}
    </Card>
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
  const [inspecting, setInspecting] = useState(false);
  const { notice, setNotice, copy } = useGuildOrderCopy();
  const submit = (targetGuildId: number, action: GuildAction) => {
    if (!hasWorld || !account || !registered) return;
    const context = { chainId: publicClient.chain.id, worldAddress, account };
    void copy(formatGuildActionOrder(context, targetGuildId, action));
  };
  const roleCanManage = role === GuildRole.LEADER || role === GuildRole.OFFICER;
  const canAct = hasWorld && registered && !!account;

  let createPane = <Hint>{t("注册为玩家后即可创建公会。")}</Hint>;
  if (!hasWorld) {
    createPane = <Hint>{t("当前游戏合约地址不可用。")}</Hint>;
  } else if (account && registered) {
    createPane = (
      <CreateGuildForm
        account={account}
        worldAddress={worldAddress}
        balance={balance}
      />
    );
  }

  let body = <p>{t("正在同步公会数据…")}</p>;
  if (ready && guildId && account) {
    body = (
      <>
        <GuildButtons aria-label={t("公会视图")} role="group">
          <TabButton
            type="button"
            aria-pressed={!showDirectory}
            onClick={() => {
              setShowDirectory(false);
              setInspecting(false);
              setNotice("");
            }}
          >
            {t("我的公会")}
          </TabButton>
          <TabButton
            type="button"
            aria-pressed={showDirectory}
            onClick={() => {
              setShowDirectory(true);
              setNotice("");
            }}
          >
            {t("公会列表")}
          </TabButton>
          {role !== undefined && <Badge>{roleName(role)}</Badge>}
        </GuildButtons>
        {showDirectory ? (
          <GuildDirectory
            account={account}
            canApply={false}
            cooldown={0}
            submit={submit}
            variant="table"
            ownGuildId={guildId}
            onInspectingChange={setInspecting}
          />
        ) : (
          <>
            <GuildDetails
              guildId={guildId}
              account={account}
              ownRole={role ?? GuildRole.NONE}
              submit={canAct ? (action) => submit(guildId, action) : undefined}
            />
            {hasWorld && registered && roleCanManage && (
              <Split>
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
              </Split>
            )}
          </>
        )}
      </>
    );
  } else if (ready) {
    body = (
      <>
        {cooldown > 0 && (
          <Hint role="status">
            {t("入会冷却剩余")} {cooldown.toLocaleString("zh-CN")}{" "}
            {t("tick，结束后可申请或接受邀请。")}
          </Hint>
        )}
        {/* 详情打开时占满弹窗，成员地址才排得开。 */}
        <JoinGrid $detail={inspecting}>
          <Stack>
            {!inspecting && hasWorld && account && registered && (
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
              onInspectingChange={setInspecting}
            />
          </Stack>
          {!inspecting && createPane}
        </JoinGrid>
      </>
    );
  }

  return (
    <WalletActionDialog
      title={guildId ? name : t("公会")}
      wide
      onClose={onClose}
    >
      <Sections>{body}</Sections>
      {notice && <CopyStatus role="status">{notice}</CopyStatus>}
    </WalletActionDialog>
  );
}
