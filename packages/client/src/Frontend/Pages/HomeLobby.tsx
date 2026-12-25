import { TagEntry } from "./TagEntry";
import { localGame } from "@backend/BrowserWallet/tagai";
import type { GameFolder } from "@backend/Save/BrowserRound";
import "./homeTypography.css";
import "../Styles/reading.css";

import type { FolderCard } from "@backend/Save/FolderCard";
import { language, t } from "@frontend/i18n/locale";
import { copyWithNotice } from "@frontend/Utils/copyNotice";
import { getNetworkConfig } from "@mud/getNetworkConfig";
import { useMUD } from "@mud/MUDContext";
import { Link } from "react-router-dom";
import styled, { css } from "styled-components";

import { TokenPurchase } from "../Components/TokenPurchase";
import { FlipReadout } from "./FlipReadout";
import { HomeArtifactMarket } from "./HomeArtifactMarket";
import { HomeLeaderboardPanel } from "./HomeLeaderboardPanel";
import { nftPurchaseInstructions } from "./homePurchases";
import { LobbyScene } from "./LobbyScene";
import { skillEntryPath } from "./skillPack";
import type { HomeAssets } from "./useHomeAssets";

function WholeReadout({
  value,
  fallback,
}: {
  value?: number;
  fallback: string;
}) {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return <FlipReadout value={Math.round(value).toLocaleString("zh-CN")} />;
}

function TokenReadout({ value, symbol }: { value: string; symbol: string }) {
  const [whole] = value.split(".");
  return (
    <>
      <FlipReadout value={whole} /> <small>{symbol}</small>
    </>
  );
}

function AddressLink({
  chainId,
  address,
}: {
  chainId: number;
  address: string;
}) {
  const explorer =
    chainId === 56 ? "https://bscscan.com" : "https://etherscan.io";
  return (
    <AddrLink
      href={`${explorer}/address/${address}`}
      title={address}
      target="_blank"
      rel="noreferrer"
    >
      {address.slice(0, 6)}…{address.slice(-4)}
      <span aria-hidden="true"> ↗</span>
    </AddrLink>
  );
}

function CopyCommand({
  label,
  copiedLabel = t("已复制指令"),
  instruction,
}: {
  label: string;
  copiedLabel?: string;
  instruction?: () => string;
}) {
  return (
    <CopyArea>
      <CopyButton
        type="button"
        disabled={!instruction}
        onClick={() => {
          if (instruction)
            void copyWithNotice(
              instruction(),
              copiedLabel + " · " + t("粘贴到 Agent 对话中发送。"),
            );
        }}
      >
        {label}
        <span aria-hidden="true">↗</span>
      </CopyButton>
    </CopyArea>
  );
}

function openingInstructions() {
  const url = new URL(skillEntryPath, window.location.origin).href;
  return [
    t("请学习 Dark Forest Punk 的游戏 Skill，并按其中的说明加载所需文件。"),
    url,
    t(
      "请先读取本站 /round.json，再用我授权的钱包签名器核对地址和本局 World。和我确认后注册并出生，再告诉我存档目录。",
    ),
  ].join("\n");
}

const gameplay = [
  {
    title: t("探索与占领"),
    description: t(
      "从出生星向外探索，派舰队占领新星球。占领后登记垃圾额度，星球才会恢复能量或生产资源。",
    ),
  },
  {
    title: t("调度舰队"),
    description: localGame
      ? t("点选出发星，在右侧分配能量、银和材料，再拖向目标星球发起出航。")
      : t(
          "点选出发星，在右侧分配能量、银和材料。拖到目标星球生成出兵单，再粘贴给 agent 执行。",
        ),
  },
  {
    title: t("探索神器"),
    description: localGame
      ? t(
          "占领并登记铸造厂后，点击「获得神器」完成勘探和发现。虫洞神器可以缩短舰队航程。",
        )
      : t(
          "占领并登记铸造厂，点「复制获得神器」，交给 Agent 完成勘探和发现。虫洞神器可以缩短舰队航程。",
        ),
  },
  {
    title: t("创建公会"),
    description: t(
      "给公会起名，让 Agent 提交创建指令，再邀请其他玩家加入。同一公会的舰队可以互相增援。",
    ),
  },
  {
    title: t("换分与领奖"),
    description: localGame
      ? t(
          "把银或材料运往已登记的时空裂隙，提取后增加分数。质押 NFT 后，积分会同步入池。奖励可在「游戏信息」领取。",
        )
      : t(
          "把银或材料运到自己已登记的时空裂隙，提取后增加分数，已质押 NFT 时会同步补齐矿池质押。有待领奖励时，在「游戏信息」复制领取命令，交给 agent。",
        ),
  },
];

export function HomeLobby({
  card,
  assets,
  notice,
  importing,
  syncing = false,
  onImport,
  onChangeFolder,
  enter,
}: {
  card?: FolderCard;
  assets: HomeAssets;
  notice?: string;
  importing: boolean;
  syncing?: boolean;
  onImport: () => void;
  onChangeFolder: () => void;
  enter: (game: GameFolder) => void;
}) {
  const { match } = assets;
  const missing =
    match || assets.rewardsUnavailable ? t("暂时无法读取") : t("读取中");
  const {
    network: { publicClient },
  } = useMUD();
  const chainId = publicClient.chain?.id ?? 56;
  const canImport = !syncing && !importing;
  let importLabel = t("载入游戏进度");
  if (syncing) importLabel = t("正在同步进度");
  if (importing) importLabel = t("正在读取进度");

  return (
    <Page>
      <LobbyScene>
        {localGame ? (
          <HeroActions>
            <TagEntry ready={canImport} enter={enter} />
          </HeroActions>
        ) : (
          <>
            <HeroActions>
              <ImportButton
                title={importLabel}
                type="button"
                disabled={!canImport}
                onClick={onImport}
              >
                {importLabel}
                {canImport && <span aria-hidden="true">→</span>}
              </ImportButton>
              <StartLink href="#getting-started">
                {t("初次游玩")} <span aria-hidden="true">↘</span>
              </StartLink>
            </HeroActions>
            {card && (
              <Folder>
                <FolderInfo>
                  <span>{t("当前存档")}</span>
                  <strong title={card.folderName}>{card.folderName}</strong>
                </FolderInfo>
                <ChangeFolder
                  type="button"
                  disabled={!canImport}
                  onClick={onChangeFolder}
                >
                  {t("更换文件夹")}
                </ChangeFolder>
              </Folder>
            )}
          </>
        )}
        {notice && <Notice role="status">{notice}</Notice>}
      </LobbyScene>
      <Sheet className="df-reading" lang={language}>
        <Section id="getting-started" aria-labelledby="start-title">
          <SectionTitle id="start-title">{t("如何开始")}</SectionTitle>
          {localGame ? (
            <StartSteps>
              {[
                ["登录 TagAI", "使用账号绑定的钱包地址进入本局。"],
                [
                  "选择游戏存放的根目录",
                  "只需选一次。每局和每个账号会自动分开保存。",
                ],
                ["选择出生区域", "点击星云环，找到出生星球后确认。"],
              ].map(([title, body]) => (
                <StartStep key={title}>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </StartStep>
              ))}
            </StartSteps>
          ) : (
            <StartSteps>
              <StartStep>
                <h3>{t("让 Agent 学习游戏 Skill")}</h3>
                <p>
                  {t("将开局指令发给 Agent，里面包含本局游戏的 Skill 链接。")}
                </p>
                <CopyCommand
                  label={t("复制开局指令")}
                  copiedLabel={t("已复制开局指令")}
                  instruction={openingInstructions}
                />
              </StartStep>
              <StartStep>
                <h3>{t("授权自己的钱包签名器")}</h3>
                <p>
                  {t(
                    "任何能连接本局游戏链的钱包都可以。授权 Agent 使用签名器，核对地址后确认注册和出生。",
                  )}
                </p>
                <CopyArea>
                  <TextDocsLink to="/docs/overview#wallet-login">
                    {t("查看签名器授权说明 ↗")}
                  </TextDocsLink>
                </CopyArea>
              </StartStep>
              <StartStep>
                <h3>{t("导入这局的钱包目录")}</h3>
                <p>
                  {t(
                    "选择 Agent 给出的钱包文件夹。进入星图后，可以跟着新手指引熟悉操作。",
                  )}
                </p>
                <CopyArea>
                  <StepImportButton
                    title={importLabel}
                    type="button"
                    disabled={!canImport}
                    onClick={onImport}
                  >
                    {importLabel}
                    {canImport && <span aria-hidden="true">→</span>}
                  </StepImportButton>
                </CopyArea>
              </StartStep>
            </StartSteps>
          )}
        </Section>

        <Section id="how-to-play" aria-labelledby="play-title">
          <PlaySection>
            <div>
              <SectionTitle id="play-title">{t("怎么玩")}</SectionTitle>
              <TextDocsLink to="/docs/overview">
                {t("查看完整游戏规则")} <span aria-hidden="true">↗</span>
              </TextDocsLink>
            </div>
            <GameplayList>
              {gameplay.map(({ title, description }) => (
                <GameplayEntry key={title}>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </GameplayEntry>
              ))}
            </GameplayList>
          </PlaySection>
        </Section>

        <Section id="game-data" aria-labelledby="data-title">
          <SectionTitle id="data-title">{t("游戏数据")}</SectionTitle>
          <Metrics>
            <div>
              <dt>{t("玩家数")}</dt>
              <dd>
                <WholeReadout value={match?.players} fallback={missing} />
              </dd>
            </div>
            <div>
              <dt>{t("最高星球等级")}</dt>
              <dd>
                <WholeReadout
                  value={match?.maxPlanetLevel}
                  fallback={missing}
                />
              </dd>
            </div>
            <div>
              <dt>{t("内圈收缩")}</dt>
              <dd>
                {match?.shrinkPct === undefined ? (
                  missing
                ) : (
                  <FlipReadout value={`${match.shrinkPct.toFixed(1)}%`} />
                )}
              </dd>
            </div>
            <div>
              <dt>{t("累计奖励")}</dt>
              <dd>
                {assets.totalRewards !== undefined ? (
                  <TokenReadout
                    value={assets.totalRewards}
                    symbol={assets.tokenSymbol}
                  />
                ) : (
                  <small>
                    {assets.rewardsUnavailable
                      ? t("暂时无法读取")
                      : t("读取中")}
                  </small>
                )}
              </dd>
            </div>
            <div>
              <dt>{t("累计销毁")}</dt>
              <dd>
                {assets.burnedAmount === undefined ? (
                  missing
                ) : (
                  <TokenReadout
                    value={assets.burnedAmount}
                    symbol={assets.tokenSymbol}
                  />
                )}
              </dd>
            </div>
          </Metrics>
          <HomeArtifactMarket />
          <DataPanels>
            <LeaderboardCard>
              <h3>{t("排行榜")}</h3>
              <HomeLeaderboardPanel
                boards={assets.boards}
                names={assets.names}
                previewLimit={15}
                framed={false}
                showTitle={false}
              />
            </LeaderboardCard>
            <AssetPanels>
              <DataPanel>
                <h3>{t("Nutbox 矿池")}</h3>
                {assets.poolNote && <Muted>{assets.poolNote}</Muted>}
                {assets.pools.map((pool) => (
                  <DataGroup key={pool.address}>
                    <GroupTitle>
                      {pool.label}
                      <AddressLink chainId={chainId} address={pool.address} />
                    </GroupTitle>
                    <Details>
                      <dt>{t("质押数量")}</dt>
                      <dd>{pool.totalStaked}</dd>
                      <dt>{t("社区每小时释放")}</dt>
                      <dd>{pool.hourlyReward ?? t("暂无数据")}</dd>
                    </Details>
                  </DataGroup>
                ))}
              </DataPanel>
              <DataPanel>
                <h3>
                  {t("游戏代币 ·")} {assets.tokenSymbol}
                </h3>
                <Details>
                  <dt>{t("合约")}</dt>
                  <dd>
                    {assets.tokenAddress ? (
                      <AddressLink
                        chainId={chainId}
                        address={assets.tokenAddress}
                      />
                    ) : (
                      t("待配置")
                    )}
                  </dd>
                  <dt>{t("价格")}</dt>
                  <dd>{assets.tokenPrice ?? missing}</dd>
                  <dt>FDV</dt>
                  <dd>{assets.tokenFdv ?? missing}</dd>
                </Details>
                {chainId === 56 && assets.tokenAddress && (
                  <TokenPurchase
                    key={assets.tokenAddress}
                    token={assets.tokenAddress}
                    symbol={assets.tokenSymbol}
                    publicClient={publicClient}
                    renderTrigger={(open) => (
                      <CopyArea>
                        <CopyButton type="button" onClick={open}>
                          {t("购买游戏代币")}
                        </CopyButton>
                      </CopyArea>
                    )}
                  />
                )}
              </DataPanel>
              <DataPanel>
                <h3>{t("矿池资格 NFT")}</h3>
                {assets.nfts.length === 0 && (
                  <Muted>{t("暂无 NFT 发行数据。")}</Muted>
                )}
                {assets.nfts.map((nft) => (
                  <DataGroup key={nft.address}>
                    <GroupTitle>
                      {nft.label}
                      <AddressLink chainId={chainId} address={nft.address} />
                    </GroupTitle>
                    <Details>
                      <dt>{t("发行上限")}</dt>
                      <dd>{nft.maxSupply ?? t("暂无数据")}</dd>
                      <dt>{t("已发行")}</dt>
                      <dd>{nft.minted ?? t("暂无数据")}</dd>
                      <dt>{t("铸造价格")}</dt>
                      <dd>{nft.mintPrice ?? t("暂无报价")}</dd>
                    </Details>
                    {chainId === 56 && (
                      <CopyCommand
                        label={t("复制 NFT 购买指令")}
                        instruction={() =>
                          nftPurchaseInstructions(
                            window.location.origin,
                            getNetworkConfig().worldAddress,
                            nft.address,
                            assets.tokenAddress,
                          )
                        }
                      />
                    )}
                  </DataGroup>
                ))}
              </DataPanel>
            </AssetPanels>
          </DataPanels>
        </Section>
        <NavHome href="#home-top">{t("返回顶部 ↑")}</NavHome>
      </Sheet>
    </Page>
  );
}

const Page = styled.main`
  --lobby-bg: #08091b;
  --lobby-panel: #12152e;
  --lobby-line: #323658;
  --lobby-text: #eef3fc;
  --lobby-muted: #b8bfdf;
  --lobby-accent: #78f8df;
  position: fixed;
  inset: 0;
  z-index: 8;
  overflow: auto;
  scroll-behavior: smooth;
  color: var(--lobby-text);
  background: var(--lobby-bg);

  &::before {
    position: fixed;
    z-index: -1;
    inset: 0;
    background:
      linear-gradient(180deg, rgb(10 14 23 / 18%), rgb(10 14 23 / 75%)),
      var(--cosmos) center top / cover no-repeat;
    pointer-events: none;
    content: "";
  }

  font-family: system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
  line-height: 1.6;

  & :focus-visible {
    outline: 2px solid var(--lobby-accent);
    outline-offset: 4px;
  }

  @media (prefers-reduced-motion: reduce) {
    scroll-behavior: auto;
  }
`;

const contentWidth = css`
  width: min(1184px, calc(100% - 64px));
  margin-inline: auto;

  @media (max-width: 600px) {
    width: calc(100% - 36px);
  }
`;

const navLink = css`
  color: var(--lobby-muted);
  font-size: 13px;
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    color: var(--lobby-accent);
  }
`;

const Sheet = styled.div`
  ${contentWidth}
  padding-bottom: 72px;
`;

const HeroActions = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 16px;
  margin-top: 26px;
  @media (max-width: 600px) {
    margin-top: 16px;
    gap: 8px;
  }
`;

const buttonBase = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  border: 1px solid transparent;
  border-radius: 12px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  text-decoration: none;

  &:disabled {
    cursor: default;
    opacity: 0.65;
  }
`;

const ImportButton = styled.button`
  ${buttonBase}
  min-height: 56px;
  border-radius: 38px;
  padding: 8px 30px;
  color: white;
  background: linear-gradient(110deg, #6951fc, #9466ff);
  box-shadow: 0 4px 24px #7754ff44;
  font-size: 16px;
  letter-spacing: 0.04em;

  span {
    font: 24px/1 system-ui;
  }
  &:hover:not(:disabled) {
    box-shadow: 0 4px 30px #7754ff99;
    transform: translateY(-2px);
  }

  @media (max-width: 600px) {
    min-height: 48px;
    padding: 6px 18px;
    font-size: 14px;
  }
`;

const StepImportButton = styled(ImportButton)`
  min-height: 36px;
  padding: 4px 14px;
  font-size: 13px;
`;

const StartLink = styled.a`
  ${buttonBase}
  min-height: 54px;
  padding: 0 25px;
  color: white;
  border: 1px solid #ffffff80;
  border-radius: 36px;
  background: #0b123c59;
  font-size: 15px;

  span {
    font: 20px/1 system-ui;
  }
  &:hover {
    background: #20204bb0;
    border-color: white;
  }

  @media (max-width: 600px) {
    min-height: 48px;
    padding: 0 16px;
    font-size: 14px;
  }
`;

const Folder = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  max-width: 416px;
  margin-top: 16px;
  padding: 8px 10px;
  border: 1px solid var(--lobby-line);
  border-radius: 12px;
  background: var(--lobby-panel);
`;

const FolderInfo = styled.div`
  min-width: 0;
  font-size: 12px;
  overflow-wrap: anywhere;

  span {
    display: block;
    color: var(--lobby-muted);
  }

  strong {
    font-weight: 600;
  }
`;

const ChangeFolder = styled.button`
  padding: 5px 0;
  flex: none;
  color: var(--lobby-accent);
  border: 0;
  background: transparent;
  font: inherit;
  font-size: 12px;
  cursor: pointer;

  &:hover:not(:disabled) {
    text-decoration: underline;
  }
`;

const Notice = styled.p`
  max-width: 440px;
  margin: 16px 0 0;
  padding: 8px 12px;
  border-left: 2px solid #f1a7bd;
  color: #ffc1d4;
  background: #241826;
  font-size: 13px;
`;

const Section = styled.section`
  scroll-margin-top: 18px;
  border-top: 1px solid var(--lobby-line);
  padding: clamp(32px, 5vw, 72px) 0;
`;

const SectionTitle = styled.h2`
  margin: 0 0 28px;
  display: flex;
  align-items: center;
  gap: 15px;
  font: 400 clamp(31px, 3.5vw, 44px) / 1.18 var(--display-font);
  letter-spacing: 0.03em;

  &::before {
    content: "";
    width: 6px;
    height: 0.72em;
    margin: 0 7px 0 5px;
    transform: skewX(-14deg);
    background: #72ffe2;
    box-shadow: 9px 0 #7962ff;
  }
`;

const StartSteps = styled.ol`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: start-step;
  overflow: hidden;
  border: 1px solid var(--lobby-line);
  border-radius: 20px;
  background: linear-gradient(125deg, #191d43de, #10122be6);

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const StartStep = styled.li`
  counter-increment: start-step;
  padding: clamp(20px, 2.2vw, 32px);
  display: flex;
  flex-direction: column;
  & > div {
    margin-top: auto;
    padding-top: 14px;
  }

  & + & {
    border-left: 1px solid var(--lobby-line);
  }

  &::before {
    display: block;
    margin-bottom: 12px;
    color: var(--lobby-accent);
    font: 400 40px/1 var(--display-font);
    content: counter(start-step, decimal-leading-zero);
  }

  h3 {
    margin: 0 0 10px;
    font: 400 clamp(20px, 1.65vw, 23px) / 1.4 var(--display-font);
  }

  p {
    margin: 0;
    color: var(--lobby-muted);
    font-size: 15px;
    text-wrap: balance;
    line-height: 1.8;
  }

  @media (max-width: 720px) {
    & + & {
      border-left: 0;
      border-top: 1px solid var(--lobby-line);
    }
  }
`;

const CopyArea = styled.div`
  margin-top: 12px;
`;

const CopyButton = styled.button`
  ${buttonBase}
  min-height: 36px;
  padding: 4px 10px;
  border-color: #496380;
  color: var(--lobby-accent);
  background: #1a2340;
  font-size: 13px;

  &:hover:not(:disabled) {
    border-color: var(--lobby-accent);
    background: #243856;
  }
`;

const PlaySection = styled.div`
  display: grid;
  grid-template-columns: minmax(150px, 0.65fr) minmax(0, 2fr);
  gap: 16px 42px;

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const TextDocsLink = styled(Link)`
  ${navLink}
  font-size: 15px;
  white-space: normal;
  color: var(--lobby-accent);
`;

const GameplayList = styled.div`
  min-width: 0;
`;

const GameplayEntry = styled.div`
  display: grid;
  grid-template-columns: minmax(130px, 0.52fr) minmax(0, 2fr);
  gap: 6px 16px;
  padding: 20px 0;

  &:first-child {
    padding-top: 0;
  }

  & + & {
    border-top: 1px solid var(--lobby-line);
  }

  h3,
  p {
    margin: 0;
  }

  h3 {
    font: 400 22px/1.4 var(--display-font);
  }

  p {
    color: var(--lobby-muted);
    font-size: 16px;
    text-wrap: balance;
  }

  @media (max-width: 520px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Metrics = styled.dl`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) repeat(2, minmax(0, 1.5fr));
  margin: 0 0 16px;
  border: 1px solid var(--lobby-line);
  border-radius: 8px;
  background: var(--lobby-panel);

  div {
    min-width: 0;
    padding: 14px clamp(10px, 2.2vw, 24px);
  }

  div + div {
    border-left: 1px solid var(--lobby-line);
  }

  > div:nth-last-child(-n + 2) {
    background: rgb(124 237 224 / 5%);
  }

  dt {
    color: var(--lobby-muted);
    font-size: 14px;
  }

  dd {
    margin: 2px 0 0;
    font-size: clamp(17px, 2.15vw, 26px);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  dd small {
    color: var(--lobby-accent);
    font-size: 14px;
    font-weight: 600;
  }

  @media (max-width: 840px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));

    > div:nth-child(odd) {
      border-left: 0;
    }

    > div:last-child {
      grid-column: 1 / -1;
    }

    > div:nth-child(n + 3) {
      border-top: 1px solid var(--lobby-line);
    }
  }
`;

const DataPanels = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  align-items: stretch;
  gap: 16px;

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const AssetPanels = styled.div`
  min-width: 0;
  display: grid;
  gap: 12px;
`;

const DataPanel = styled.section`
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid var(--lobby-line);
  border-radius: 16px;
  background: var(--lobby-panel);

  h3 {
    margin: 0 0 12px;
    font: 400 21px/1.4 var(--display-font);
  }
`;

const LeaderboardCard = styled(DataPanel)`
  display: flex;
  flex-direction: column;
  min-height: 0;

  @media (min-width: 721px) {
    contain: size;
  }

  @media (max-width: 720px) {
    min-height: 200px;
  }
`;

const DataGroup = styled.div`
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--lobby-line);
`;

const GroupTitle = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 14px;
  font-size: 14px;
  font-weight: 650;
`;

const Details = styled.dl`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 12px;
  margin: 5px 0 0;
  font-size: 14px;

  dt {
    color: var(--lobby-muted);
  }

  dd {
    margin: 0;
    text-align: right;
    overflow-wrap: anywhere;
  }
`;

const Muted = styled.p`
  margin: 0;
  color: var(--lobby-muted);
  font-size: 14px;
`;

const AddrLink = styled.a`
  color: var(--lobby-accent);
  font:
    12px/1.65 ui-monospace,
    monospace;
  white-space: nowrap;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`;

const NavHome = styled.a`
  ${navLink}
  display: block;
  text-align: center;
`;
