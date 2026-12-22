import { localGame } from "@backend/BrowserWallet/tagai";
import { CONTRACT_PRECISION } from "@df/constants";
import { GuildRole, GuildStatus } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useComponentValue, useEntityQuery } from "@latticexyz/react";
import { getComponentValue, Has, HasValue } from "@latticexyz/recs";
import {
  decodeEntity,
  encodeEntity,
  singletonEntity,
} from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import styled from "styled-components";
import type { Address } from "viem";

import type { GuildAction } from "../../Backend/GameLogic/moveOrder";
import { GuildTransactionButton, List, roleName } from "./GuildPanelUI";

export const GuildButtons = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
`;

const Facts = styled.dl`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 3px 10px;
  margin: 0 0 8px;
  color: #b7cce0;

  dd {
    margin: 0;
    color: #e4f3ff;
    overflow-wrap: anywhere;
  }
`;

const MemberList = styled(List)`
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
  }

  ${GuildButtons} {
    grid-column: 1 / -1;
  }
`;

const GrantDetails = styled.details`
  margin-top: 8px;
  padding: 8px;
  border: 1px solid #304960;
  border-radius: 5px;

  summary {
    color: #e4f3ff;
    cursor: pointer;
  }

  code {
    overflow-wrap: anywhere;
  }
`;

const GRANTS = [
  { role: 0, label: t("撤销授权") },
  { role: 1, label: t("授权所有成员") },
  { role: 2, label: t("授权官员及会长") },
  { role: 3, label: t("仅授权会长") },
] as const;

export function formatGuildSilver(value: bigint) {
  return (value / BigInt(CONTRACT_PRECISION)).toLocaleString("zh-CN");
}

type SendGuildAction = (action: GuildAction) => void;

function GuildMemberRow({
  addr,
  role,
  isSelf,
  submit,
}: {
  addr: string;
  role: number;
  isSelf: boolean;
  submit?: SendGuildAction;
}) {
  const {
    components: { PlayerWithdrawSilver },
  } = useMUD();
  const player = addr.toLowerCase() as Address;
  const silverEntity = encodeEntity(PlayerWithdrawSilver.metadata.keySchema, {
    player,
  });
  const silver =
    useComponentValue(PlayerWithdrawSilver, silverEntity)?.silver ?? 0n;

  return (
    <li>
      <code>{addr}</code>
      <small>
        {roleName(role)}
        {isSelf && t(" · 我")}
      </small>
      <small>
        {t("提取贡献")} {formatGuildSilver(silver)}
      </small>
      {submit && !isSelf && role !== GuildRole.LEADER && (
        <GuildButtons>
          <GuildTransactionButton
            call="df__setMemberRole"
            target={addr}
            type="button"
            onClick={() =>
              submit({
                call: "df__setMemberRole",
                args: [addr, role === GuildRole.OFFICER ? 1 : 2],
              })
            }
          >
            {role === GuildRole.OFFICER ? t("设为成员") : t("设为官员")}
          </GuildTransactionButton>
          <GuildTransactionButton
            call="df__transferGuildLeadership"
            target={addr}
            type="button"
            onClick={() =>
              submit({ call: "df__transferGuildLeadership", args: [addr] })
            }
          >
            {t("转让会长")}
          </GuildTransactionButton>
          <GuildTransactionButton
            call="df__kickMember"
            target={addr}
            type="button"
            onClick={() => submit({ call: "df__kickMember", args: [addr] })}
          >
            {t("移除成员")}
          </GuildTransactionButton>
        </GuildButtons>
      )}
    </li>
  );
}

function GrantAddressList({ addresses }: { addresses: string[] }) {
  return addresses.length ? (
    <List>
      {addresses.map((address) => (
        <li key={address}>
          <code>{address}</code>
        </li>
      ))}
    </List>
  ) : (
    <p>{t("暂无。")}</p>
  );
}

function GuildDelegation({
  grant,
  granted,
  authorizedBy,
  submit,
}: {
  grant: number;
  granted: string[];
  authorizedBy: string[];
  submit: SendGuildAction;
}) {
  return (
    <GrantDetails>
      <summary>{t("公会授权")}</summary>
      <p>
        {t("当前授权范围 ·")}{" "}
        {grant ? GRANTS.find(({ role }) => role === grant)?.label : t("未授权")}
      </p>
      <GuildButtons>
        {GRANTS.map(({ role, label }) => (
          <GuildTransactionButton
            call="df__setGrant"
            target={role}
            key={role}
            type="button"
            disabled={role === grant}
            onClick={() => submit({ call: "df__setGrant", args: [role] })}
          >
            {label}
          </GuildTransactionButton>
        ))}
      </GuildButtons>
      <h3>{t("可代管我星球的成员")}</h3>
      <GrantAddressList addresses={granted} />
      <h3>{t("我可代管的成员")}</h3>
      <GrantAddressList addresses={authorizedBy} />
    </GrantDetails>
  );
}

export function GuildDetails({
  guildId,
  account,
  ownRole,
  submit,
}: {
  guildId: number;
  account?: Address;
  ownRole?: number;
  submit?: SendGuildAction;
}) {
  const {
    components: { Guild, GuildName, GuildMember, GuildConfig },
  } = useMUD();
  const entity = encodeEntity(Guild.metadata.keySchema, { id: guildId });
  const guild = useComponentValue(Guild, entity);
  const name =
    useComponentValue(GuildName, entity)?.name || t("公会 #{0}", guildId);
  const config = useComponentValue(GuildConfig, singletonEntity);
  const activeMembers = useEntityQuery([HasValue(GuildMember, { leftAt: 0n })]);
  const members = activeMembers
    .flatMap((memberEntity) => {
      const { memberId } = decodeEntity(
        GuildMember.metadata.keySchema,
        memberEntity,
      );
      if (memberId >> 16 !== guildId) return [];
      const member = getComponentValue(GuildMember, memberEntity);
      return member ? [member] : [];
    })
    .sort((a, b) => b.role - a.role || a.addr.localeCompare(b.addr));

  if (guild?.status !== GuildStatus.ACTIVE)
    return <p>{t("此公会当前不可用。")}</p>;

  const self = members.find(({ addr }) => addr.toLowerCase() === account);
  const others = members.filter(({ addr }) => addr.toLowerCase() !== account);
  const leader = members.find(({ role }) => role === GuildRole.LEADER)?.addr;
  const manage = ownRole === GuildRole.LEADER ? submit : undefined;

  return (
    <section>
      <h3>
        {name} <small>#{guildId}</small>
      </h3>
      <Facts>
        <dt>{t("会长")}</dt>
        <dd>{leader ?? t("同步中…")}</dd>
        <dt>{t("成员")}</dt>
        <dd>
          {guild.number}
          {config && ` / ${config.maxMembers}`} {t("人")}
        </dd>
        <dt>{t("公会分数")}</dt>
        <dd>{formatGuildSilver(guild.silver)}</dd>
        {ownRole !== undefined && (
          <>
            <dt>{t("我的身份")}</dt>
            <dd>{roleName(ownRole)}</dd>
          </>
        )}
      </Facts>
      <h3>{t("成员名单")}</h3>
      {members.length ? (
        <MemberList>
          {members.map(({ addr, role }) => (
            <GuildMemberRow
              key={addr}
              addr={addr}
              role={role}
              isSelf={addr.toLowerCase() === account}
              submit={manage}
            />
          ))}
        </MemberList>
      ) : (
        <p>{t("成员资料同步中。")}</p>
      )}
      {submit && self && (
        <GuildDelegation
          grant={self.grant}
          granted={others
            .filter(({ role }) => self.grant > 0 && role >= self.grant)
            .map(({ addr }) => addr)}
          authorizedBy={others
            .filter(({ grant }) => grant > 0 && self.role >= grant)
            .map(({ addr }) => addr)}
          submit={submit}
        />
      )}
      {manage && (
        <GrantDetails>
          <summary>{t("解散公会")}</summary>
          <p>{t("公会只剩会长时可以解散。")}</p>
          <GuildTransactionButton
            call="df__disbandGuild"
            type="button"
            disabled={guild.number !== 1}
            onClick={() => manage({ call: "df__disbandGuild", args: [] })}
          >
            {localGame ? t("解散公会") : t("复制解散指令")}
          </GuildTransactionButton>
        </GrantDetails>
      )}
      {submit &&
        (ownRole === GuildRole.MEMBER || ownRole === GuildRole.OFFICER) && (
          <GrantDetails>
            <summary>{t("退出公会")}</summary>
            {config && (
              <p>
                {t("主动退出后须等待")}{" "}
                {config.cooldownTicks.toLocaleString("zh-CN")}{" "}
                {t("tick 才能申请或接受邀请。")}
              </p>
            )}
            <GuildTransactionButton
              call="df__leaveGuild"
              type="button"
              onClick={() => submit({ call: "df__leaveGuild", args: [] })}
            >
              {localGame ? t("退出公会") : t("复制退出指令")}
            </GuildTransactionButton>
          </GrantDetails>
        )}
    </section>
  );
}

export function GuildCandidateLists({
  guildId,
  submit,
}: {
  guildId: number;
  submit: SendGuildAction;
}) {
  const {
    components: { GuildCandidate, GuildHistory },
  } = useMUD();
  const entities = useEntityQuery([Has(GuildCandidate)]);
  const applicants: Address[] = [];
  const invitees: Address[] = [];
  for (const entity of entities) {
    const candidate = getComponentValue(GuildCandidate, entity);
    const history = getComponentValue(GuildHistory, entity);
    if (!candidate || history?.curMemberId) continue;
    const { player } = decodeEntity(GuildCandidate.metadata.keySchema, entity);
    if (candidate.invitations?.includes(guildId)) invitees.push(player);
    if (candidate.applications?.includes(guildId)) applicants.push(player);
  }

  return (
    <>
      <section>
        <h3>{t("入会申请")}</h3>
        {applicants.length ? (
          <List>
            {applicants.sort().map((player) => (
              <li key={player}>
                <code>{player}</code>
                <GuildTransactionButton
                  call="df__approveApplication"
                  target={player}
                  type="button"
                  onClick={() =>
                    submit({ call: "df__approveApplication", args: [player] })
                  }
                >
                  {t("批准申请")}
                </GuildTransactionButton>
              </li>
            ))}
          </List>
        ) : (
          <p>{t("暂无入会申请。")}</p>
        )}
      </section>
      <section>
        <h3>{t("已发出的邀请")}</h3>
        <GrantAddressList addresses={invitees.sort()} />
      </section>
    </>
  );
}
