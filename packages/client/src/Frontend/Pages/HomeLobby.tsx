import "./homeTypography.css";

import { copyText } from "@backend/GameLogic/moveOrder";
import type { FolderCard } from "@backend/Save/FolderCard";
import { formatWholeToken } from "@df/gamelogic";
import { getNetworkConfig } from "@mud/getNetworkConfig";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import styled, { css, keyframes } from "styled-components";
import type { Address, PublicClient } from "viem";

import { FlipReadout } from "./FlipReadout";
import { HomeLeaderboardPanel } from "./HomeLeaderboardPanel";
import {
  nftPurchaseInstructions,
  parsePurchaseAmount,
  quoteHomeTokenBuy,
  tokenPurchaseInstructions,
} from "./homePurchases";
import { LobbyPixelTitle } from "./LobbyPixelTitle";
import { LobbyTitleText } from "./LobbyTitleText";
import { skillPublicBasePath } from "./skillPack";
import type { HomeAssets } from "./useHomeAssets";

function WholeReadout({ value }: { value?: number }) {
  if (value === undefined || !Number.isFinite(value)) return "读取中";
  return <FlipReadout value={Math.round(value).toLocaleString("zh-CN")} />;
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
  copiedLabel = "已复制指令",
  instruction,
}: {
  label: string;
  copiedLabel?: string;
  instruction?: () => string;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    if (instruction)
      setStatus((await copyText(instruction())) ? "copied" : "failed");
  };

  return (
    <CopyArea>
      <CopyButton
        type="button"
        disabled={!instruction}
        onClick={() => void copy()}
      >
        {status === "copied" ? copiedLabel : label}
        <span aria-hidden="true">{status === "copied" ? "✓" : "↗"}</span>
      </CopyButton>
      <CopyStatus role="status">
        {status === "copied" && "粘贴到 Agent 对话中发送。"}
        {status === "failed" && "复制失败，请检查浏览器的剪贴板权限后重试。"}
      </CopyStatus>
    </CopyArea>
  );
}

function openingInstructions() {
  const url = new URL(skillPublicBasePath, window.location.origin).href;
  return [
    "请读取这个目录中的游戏说明，用我已登录的 Binance Agentic Wallet 开始 Dark Forest Punk。",
    url,
    "请先核对 BNB Smart Chain 钱包地址和 Binance Handle，和我确认开局。完成出生后告诉我这局的钱包存档目录。",
  ].join("\n");
}

function TokenPurchase({
  token,
  symbol,
  publicClient,
}: {
  token: Address;
  symbol: string;
  publicClient: PublicClient;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [quote, setQuote] = useState<{ amount: bigint; estimate?: string }>();
  const amount = parsePurchaseAmount(input);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      amountInput.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open || amount === undefined) return;
    let stopped = false;
    const timer = window.setTimeout(() => {
      void quoteHomeTokenBuy(publicClient, token, amount)
        .then(({ out, decimals }) => {
          if (!stopped) {
            setQuote({
              amount,
              estimate: out > 0n ? formatWholeToken(out, decimals) : "0",
            });
          }
        })
        .catch(() => {
          if (!stopped) setQuote({ amount });
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      stopped = true;
    };
  }, [amount, open, publicClient, token]);

  const currentQuote = quote?.amount === amount ? quote : undefined;
  let quoteText = "—";
  if (amount !== undefined) {
    quoteText = currentQuote ? "暂时无法报价" : "正在报价…";
    if (currentQuote?.estimate !== undefined) {
      quoteText = `约 ${currentQuote.estimate} ${symbol}`;
    }
  }

  return (
    <>
      <CopyArea>
        <CopyButton
          type="button"
          onClick={() => {
            setQuote(undefined);
            setOpen(true);
          }}
        >
          购买游戏代币
        </CopyButton>
      </CopyArea>
      {open && (
        <PurchaseDialog
          ref={dialog}
          aria-labelledby="token-purchase-title"
          onClose={() => setOpen(false)}
        >
          <PurchaseHeader>
            <h2 id="token-purchase-title">购买 {symbol}</h2>
            <ClosePurchase
              type="button"
              onClick={() => dialog.current?.close()}
            >
              关闭
            </ClosePurchase>
          </PurchaseHeader>
          <PurchaseField>
            <label htmlFor="token-purchase-amount">支付金额</label>
            <AmountField>
              <input
                id="token-purchase-amount"
                inputMode="decimal"
                placeholder="0.00"
                ref={amountInput}
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  if (parsePurchaseAmount(event.target.value) !== amount)
                    setQuote(undefined);
                }}
                aria-describedby="token-purchase-hint"
              />
              <span>BNB</span>
            </AmountField>
          </PurchaseField>
          <PurchaseEstimate aria-live="polite">
            <span>预计到账</span>
            <strong>{quoteText}</strong>
          </PurchaseEstimate>
          <Muted id="token-purchase-hint">
            {input && amount === undefined
              ? "请输入大于 0 的 BNB 金额，最多 18 位小数。"
              : "以 Agent 获取的最新报价为准，确认后再提交交易。"}
          </Muted>
          <CopyCommand
            key={amount?.toString()}
            label="复制购买指令"
            instruction={
              amount === undefined
                ? undefined
                : () => tokenPurchaseInstructions(token, amount)
            }
          />
        </PurchaseDialog>
      )}
    </>
  );
}

const gameplay = [
  {
    title: "探索与占领",
    description:
      "从出生星向外探索，派舰队占领新星球。占领后登记垃圾额度，星球才会恢复能量或生产资源。",
  },
  {
    title: "调度舰队",
    description:
      "点选出发星，在右侧分配能量、银和材料。拖到目标星球生成出兵单，再粘贴给 agent 执行。",
  },
  {
    title: "探索神器",
    description:
      "占领并登记铸造厂，点「复制获得神器」，交给 Agent 完成勘探和发现。虫洞神器可以缩短舰队航程。",
  },
  {
    title: "创建公会",
    description:
      "给公会起名，让 Agent 提交创建指令，再邀请其他玩家加入。同一公会的舰队可以互相增援。",
  },
  {
    title: "换分与领奖",
    description:
      "把银或材料运到自己已登记的时空裂隙，提取后增加分数和矿池质押。有待领奖励时，在「游戏信息」复制领取命令，交给 agent。",
  },
];

// This loop is pre-rendered with the game shaders so the lobby needs no WebGL.
function GameMapPreview() {
  const video = useRef<HTMLVideoElement>(null);
  const [loadVideo, setLoadVideo] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setLoadVideo(!motion.matches);
      setPlaying(false);
    };
    update();
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);

  const togglePlayback = () => {
    if (!video.current) {
      setLoadVideo(true);
    } else if (video.current.paused) {
      void video.current.play().catch(() => setPlaying(false));
    } else {
      video.current.pause();
    }
  };

  return (
    <MapPreview>
      {loadVideo && !failed ? (
        <video
          ref={video}
          aria-hidden="true"
          src="/lobby-game-map.mp4"
          poster="/lobby-game-map.webp"
          autoPlay
          muted
          loop
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setFailed(true)}
        />
      ) : (
        <img src="/lobby-game-map.webp" alt="" width={864} height={648} />
      )}
      <MapFrame aria-hidden="true" />
      {!failed && (
        <MapPlaybackButton type="button" onClick={togglePlayback}>
          <span aria-hidden="true">{playing ? "Ⅱ" : "▶"}</span>
          {playing ? "暂停星图" : "播放星图"}
        </MapPlaybackButton>
      )}
    </MapPreview>
  );
}

export function HomeLobby({
  card,
  assets,
  notice,
  importing,
  syncing = false,
  onImport,
  onChangeFolder,
}: {
  card?: FolderCard;
  assets: HomeAssets;
  notice?: string;
  importing: boolean;
  syncing?: boolean;
  onImport: () => void;
  onChangeFolder: () => void;
}) {
  const { match } = assets;
  const {
    network: { publicClient },
  } = useMUD();
  const chainId = publicClient.chain?.id ?? 56;
  const canImport = !syncing && !importing;
  let importLabel = "导入游戏数据";
  if (syncing) importLabel = "正在同步游戏数据";
  if (importing) importLabel = "正在读取游戏数据";

  return (
    <Page>
      <TopBar id="home-top">
        <TopBarInner>
          <Brand href="#home-top" aria-label="Dark Forest Punk 首页">
            <img
              src="/darkforest_punk_logo.png"
              alt=""
              width="34"
              height="34"
            />
            <span>Dark Forest Punk</span>
          </Brand>
          <Nav aria-label="首页导航">
            <NavLink href="#getting-started">如何开始</NavLink>
            <NavLink href="#how-to-play">怎么玩</NavLink>
            <NavLink href="#game-data">游戏数据</NavLink>
            <DocsLink to="/docs/overview">
              游戏文档 <span aria-hidden="true">↗</span>
            </DocsLink>
          </Nav>
        </TopBarInner>
      </TopBar>

      <Sheet>
        <Hero aria-labelledby="home-title">
          <HeroMain>
            <Title id="home-title" aria-label="Dark Forest Punk">
              <LobbyPixelTitle />
            </Title>
            <Lead>
              探索星域、集结舰队、争夺星球。你在星图上做决定，Agent
              执行你的指令。
            </Lead>
            <HeroFeatures aria-label="游戏特性">
              <li>
                <strong>全链游戏</strong>
                <span>占领、航行和资源均在 BSC 上结算</span>
              </li>
              <li>
                <strong>仅 Agent 钱包可玩</strong>
                <span>使用 Binance Agentic Wallet 入场</span>
              </li>
            </HeroFeatures>
            <HeroActions>
              <ImportButton
                type="button"
                disabled={!canImport}
                onClick={onImport}
              >
                {importLabel}
                {canImport && <span aria-hidden="true">→</span>}
              </ImportButton>
              <StartLink href="#getting-started">
                初次游玩 <span aria-hidden="true">↓</span>
              </StartLink>
            </HeroActions>
            {card && (
              <Folder>
                <FolderInfo>
                  <span>当前存档</span>
                  <strong title={card.folderName}>{card.folderName}</strong>
                </FolderInfo>
                <ChangeFolder
                  type="button"
                  disabled={!canImport}
                  onClick={onChangeFolder}
                >
                  更换文件夹
                </ChangeFolder>
              </Folder>
            )}
            {notice && <Notice role="status">{notice}</Notice>}
          </HeroMain>

          <GameMapPreview />
        </Hero>

        <Section id="getting-started" aria-labelledby="start-title">
          <SectionTitle id="start-title">
            <LobbyTitleText text="如何开始" />
          </SectionTitle>
          <StartSteps>
            <StartStep>
              <h3>登录 Binance Agentic Wallet</h3>
              <p>让 Agent 发起登录，用 Binance App 核对配对码并确认。</p>
              <CopyArea>
                <TextDocsLink to="/docs/overview#wallet-login">
                  查看钱包登录步骤 ↗
                </TextDocsLink>
              </CopyArea>
            </StartStep>
            <StartStep>
              <h3>发送开局指令</h3>
              <p>
                把指令粘贴给 Agent，按提示质押 Game Pass NFT，完成注册和出生。
              </p>
              <CopyCommand
                label="复制开局指令"
                copiedLabel="已复制开局指令"
                instruction={openingInstructions}
              />
            </StartStep>
            <StartStep>
              <h3>导入这局的钱包目录</h3>
              <p>
                选择 Agent
                给出的钱包文件夹。进入星图后，可以跟着新手指引熟悉操作。
              </p>
              <CopyArea>
                <StepImportButton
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
        </Section>

        <Section id="how-to-play" aria-labelledby="play-title">
          <PlaySection>
            <div>
              <SectionTitle id="play-title">
                <LobbyTitleText text="怎么玩" delay={320} />
              </SectionTitle>
              <TextDocsLink to="/docs/overview">
                查看完整游戏规则 <span aria-hidden="true">↗</span>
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
          <SectionTitle id="data-title">
            <LobbyTitleText text="游戏数据" delay={640} />
          </SectionTitle>
          <Metrics>
            <div>
              <dt>玩家数</dt>
              <dd>
                <WholeReadout value={match?.players} />
              </dd>
            </div>
            <div>
              <dt>最高星球等级</dt>
              <dd>
                <WholeReadout value={match?.maxPlanetLevel} />
              </dd>
            </div>
            <div>
              <dt>内圈收缩</dt>
              <dd>
                {match?.shrinkPct === undefined ? (
                  "读取中"
                ) : (
                  <FlipReadout value={`${match.shrinkPct.toFixed(1)}%`} />
                )}
              </dd>
            </div>
            <div>
              <dt>累计发放奖励</dt>
              <dd>
                {assets.totalRewards !== undefined ? (
                  <>
                    <FlipReadout value={assets.totalRewards} />{" "}
                    <small>{assets.tokenSymbol}</small>
                  </>
                ) : (
                  <small>
                    {assets.rewardsUnavailable ? "暂时无法读取" : "读取中"}
                  </small>
                )}
              </dd>
            </div>
          </Metrics>
          <DataPanels>
            <LeaderboardCard>
              <h3>
                <LobbyTitleText text="排行榜" delay={820} />
              </h3>
              <HomeLeaderboardPanel
                boards={assets.boards}
                handles={assets.handles}
                previewLimit={15}
                framed={false}
                showTitle={false}
              />
            </LeaderboardCard>
            <AssetPanels>
              <DataPanel>
                <h3>Nutbox 矿池</h3>
                {assets.poolNote && <Muted>{assets.poolNote}</Muted>}
                {assets.pools.map((pool) => (
                  <DataGroup key={pool.address}>
                    <GroupTitle>
                      {pool.label}
                      <AddressLink chainId={chainId} address={pool.address} />
                    </GroupTitle>
                    <Details>
                      <dt>质押数量</dt>
                      <dd>{pool.totalStaked}</dd>
                      <dt>每小时奖励</dt>
                      <dd>{pool.hourlyReward ?? "暂无数据"}</dd>
                    </Details>
                  </DataGroup>
                ))}
              </DataPanel>
              <DataPanel>
                <h3>游戏代币 · {assets.tokenSymbol}</h3>
                <Details>
                  <dt>合约</dt>
                  <dd>
                    {assets.tokenAddress ? (
                      <AddressLink
                        chainId={chainId}
                        address={assets.tokenAddress}
                      />
                    ) : (
                      "待配置"
                    )}
                  </dd>
                  <dt>已销毁</dt>
                  <dd>{assets.burnedAmount ?? "读取中"}</dd>
                  <dt>价格</dt>
                  <dd>{assets.tokenPrice ?? "读取中"}</dd>
                  <dt>FDV</dt>
                  <dd>{assets.tokenFdv ?? "读取中"}</dd>
                </Details>
                {chainId === 56 && assets.tokenAddress && (
                  <TokenPurchase
                    key={assets.tokenAddress}
                    token={assets.tokenAddress}
                    symbol={assets.tokenSymbol}
                    publicClient={publicClient}
                  />
                )}
              </DataPanel>
              <DataPanel>
                <h3>Game Pass NFT</h3>
                {assets.nfts.length === 0 && <Muted>暂无 NFT 发行数据。</Muted>}
                {assets.nfts.map((nft) => (
                  <DataGroup key={nft.address}>
                    <GroupTitle>
                      {nft.label}
                      <AddressLink chainId={chainId} address={nft.address} />
                    </GroupTitle>
                    <Details>
                      <dt>发行上限</dt>
                      <dd>{nft.maxSupply ?? "暂无数据"}</dd>
                      <dt>已发行</dt>
                      <dd>{nft.minted ?? "暂无数据"}</dd>
                      <dt>铸造 1 枚</dt>
                      <dd>{nft.mintPrice ?? "暂无报价"}</dd>
                    </Details>
                    {chainId === 56 && (
                      <CopyCommand
                        label={nft.soldOut ? "已售罄" : "复制 NFT 购买指令"}
                        instruction={
                          nft.soldOut
                            ? undefined
                            : () =>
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
      </Sheet>
    </Page>
  );
}

const starfieldDrift = keyframes`
  from { transform: translate3d(-2%, -1%, 0); }
  to { transform: translate3d(3%, 2%, 0) scale(1.055); }
`;

const spectrum = keyframes`
  from { background-position: 130% 0; }
  to { background-position: -30% 0; }
`;

const signalPulse = keyframes`
  0%, 100% { opacity: 0.48; }
  50% { opacity: 1; }
`;

const enter = keyframes`
  from { opacity: 0.12; transform: translateY(13px); }
  to { opacity: 1; transform: translateY(0); }
`;

const intro = css`
  @media (prefers-reduced-motion: no-preference) {
    animation: ${enter} 650ms cubic-bezier(0.21, 0.63, 0.36, 1) both;
    animation-delay: var(--intro-delay, 0ms);
  }
`;

const revealOnScroll = css`
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view()) {
      animation: ${enter} linear both;
      animation-duration: auto;
      animation-timeline: view();
      animation-range: entry 1% entry 60%;
    }
  }
`;

const surface = css`
  border: 1px solid var(--lobby-line);
  border-radius: 3px;
  background: linear-gradient(135deg, rgb(67 110 150 / 10%), transparent 56%),
    var(--lobby-panel);
`;

const Page = styled.main`
  --lobby-digits: "Lobby Digits";
  --lobby-display: var(--lobby-digits), "Orbitron", "PingFang SC",
    "Microsoft YaHei", sans-serif;
  --lobby-mono: var(--lobby-digits), ui-monospace, "SFMono-Regular", Consolas,
    monospace;
  --lobby-bg: #080d17;
  --lobby-panel: #0d1828;
  --lobby-line: #2a4057;
  --lobby-text: #eef3fc;
  --lobby-muted: #b2c2d7;
  --lobby-accent: #8cf9eb;
  position: fixed;
  inset: 0;
  z-index: 8;
  overflow: auto;
  scroll-behavior: smooth;
  color: var(--lobby-text);
  background: var(--lobby-bg);

  &::before,
  &::after {
    position: fixed;
    z-index: -1;
    pointer-events: none;
    content: "";
  }

  &::before {
    inset: -6%;
    background:
      linear-gradient(180deg, rgb(7 13 24 / 11%), rgb(7 13 24 / 78%)),
      url("/lobby-starfield.webp") center top / cover no-repeat;
  }

  &::after {
    inset: 0;
    background: radial-gradient(
        ellipse at 77% 22%,
        rgb(35 92 158 / 26%),
        transparent 59%
      ),
      radial-gradient(ellipse at 5% 73%, rgb(32 141 138 / 11%), transparent 56%),
      linear-gradient(rgb(135 187 232 / 4%) 1px, transparent 1px),
      linear-gradient(90deg, rgb(135 187 232 / 4%) 1px, transparent 1px);
    background-size:
      auto,
      auto,
      56px 56px,
      56px 56px;
    mask-image: linear-gradient(#000 10%, rgb(0 0 0 / 52%) 78%, transparent);
  }

  @media (prefers-reduced-motion: no-preference) {
    &::before {
      animation: ${starfieldDrift} 26s ease-in-out infinite alternate;
    }
  }

  font-family: var(--lobby-digits), system-ui, "PingFang SC", "Microsoft YaHei",
    sans-serif;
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

const TopBar = styled.header`
  position: relative;
  border-bottom: 1px solid rgb(126 212 231 / 17%);
  background: linear-gradient(90deg, #0b1725, rgb(6 12 22 / 82%) 56%);

  &::after {
    position: absolute;
    inset: auto 0 -1px;
    height: 1px;
    background: linear-gradient(90deg, transparent, #85e5f1, transparent) 70% 0 /
      36% 100% no-repeat;
    opacity: 0.54;
    pointer-events: none;
    content: "";
  }

  @media (prefers-reduced-motion: no-preference) {
    &::after {
      animation: ${spectrum} 12s ease-in-out infinite alternate;
    }
  }
`;

const TopBarInner = styled.div`
  ${contentWidth}
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 68px;
  gap: 12px 28px;

  @media (max-width: 640px) {
    flex-wrap: wrap;
    padding: 12px 0;
  }
`;

const Brand = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--lobby-text);
  font: 730 14px/1.4 var(--lobby-display);
  letter-spacing: 0.045em;
  white-space: nowrap;
  text-decoration: none;

  img {
    display: block;
    filter: drop-shadow(0 0 10px rgb(255 158 208 / 24%));
  }
`;

const Nav = styled.nav`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px clamp(16px, 2.2vw, 32px);

  @media (max-width: 640px) {
    flex-basis: 100%;
    gap: 8px 18px;
  }
`;

const navLink = css`
  color: var(--lobby-muted);
  font-size: 13px;
  text-decoration: none;
  white-space: nowrap;

  &:hover,
  &:focus-visible {
    color: var(--lobby-accent);
    text-shadow: 0 0 16px rgb(140 249 235 / 35%);
  }

  @media (prefers-reduced-motion: no-preference) {
    transition:
      color 180ms ease,
      text-shadow 180ms ease;
  }
`;

const NavLink = styled.a`
  ${navLink}
  position: relative;

  &::after {
    position: absolute;
    inset: auto 0 -5px;
    height: 1px;
    background: var(--lobby-accent);
    transform: scaleX(0);
    transform-origin: left;
    content: "";
  }

  &:hover::after,
  &:focus-visible::after {
    transform: scaleX(1);
  }

  @media (prefers-reduced-motion: no-preference) {
    &::after {
      transition: transform 200ms ease;
    }
  }
`;
const DocsLink = styled(Link)`
  ${navLink}
  color: var(--lobby-accent);
`;

const Sheet = styled.div`
  ${contentWidth}
  padding-bottom: 72px;
`;

const Hero = styled.section`
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: center;
  gap: clamp(24px, 4.1vw, 62px);
  padding: clamp(36px, 4.8vw, 70px) 0 clamp(36px, 4.4vw, 62px);

  &::before {
    position: absolute;
    z-index: -1;
    inset: 0 -32px;
    background: radial-gradient(
      ellipse at 74% 47%,
      rgb(31 77 129 / 29%),
      transparent 67%
    );
    pointer-events: none;
    content: "";
  }

  @media (max-width: 780px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 26px;
  }

  @media (max-width: 600px) {
    &::before {
      inset-inline: -18px;
    }
  }
`;

const HeroMain = styled.div`
  min-width: 0;
`;

const Title = styled.h1`
  margin: 0;
  color: var(--lobby-text);
  font: 800 clamp(1.85rem, 4.95vw, 3.9rem) / 1.1 var(--lobby-display);
`;

const Lead = styled.p`
  ${intro}
  --intro-delay: 85ms;
  max-width: 410px;
  margin: 18px 0 0;
  color: var(--lobby-muted);
  font-size: 15px;
  line-height: 1.85;
`;

const HeroFeatures = styled.ul`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding: 0;
  margin: 22px 0 0;
  list-style: none;

  li {
    ${intro}
    --intro-delay: 145ms;
    --feature-color: #85f1e4;
    --feature-edge: rgb(124 237 224 / 34%);
    position: relative;
    display: grid;
    align-content: start;
    gap: 5px;
    padding: 16px 14px 13px;
    border: 1px solid var(--feature-edge);
    border-radius: 3px;
    background: linear-gradient(
      135deg,
      rgb(27 49 68 / 94%),
      rgb(9 17 30 / 92%) 74%
    );
  }

  li + li {
    --intro-delay: 210ms;
    --feature-color: #f5ca83;
    --feature-edge: rgb(245 202 131 / 33%);
    background: linear-gradient(135deg, #292633, #101726 74%);
  }

  li::before {
    position: absolute;
    top: -1px;
    left: 12px;
    width: 44px;
    height: 2px;
    background: var(--feature-color);
    box-shadow: 0 0 12px var(--feature-color);
    content: "";
  }

  li::after {
    position: absolute;
    top: 5px;
    right: 5px;
    width: 9px;
    height: 9px;
    background: linear-gradient(
      45deg,
      transparent 48%,
      var(--feature-color) 50%,
      transparent 58%
    );
    opacity: 0.65;
    content: "";
  }

  @media (prefers-reduced-motion: no-preference) {
    li::before {
      animation: ${signalPulse} 3.8s ease-in-out infinite;
    }

    li + li::before {
      animation-delay: -1.3s;
    }
  }

  strong {
    color: var(--feature-color);
    font-family: var(--lobby-display);
    font-size: clamp(15px, 1.45vw, 20px);
    line-height: 1.3;
    font-weight: 750;
  }

  span {
    color: var(--lobby-muted);
    font-size: 12px;
    line-height: 1.55;
    overflow-wrap: anywhere;
  }

  @media (max-width: 360px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const HeroActions = styled.div`
  ${intro}
  --intro-delay: 265ms;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 20px;
  margin-top: 24px;
`;

const buttonBase = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  border: 1px solid transparent;
  border-radius: 3px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  text-decoration: none;

  &:disabled {
    cursor: default;
    opacity: 0.65;
  }

  @media (prefers-reduced-motion: no-preference) {
    transition:
      color 180ms ease,
      border-color 180ms ease,
      background-color 180ms ease,
      box-shadow 180ms ease;
  }
`;

const ImportButton = styled.button`
  ${buttonBase}
  min-height: 46px;
  padding: 8px 15px;
  color: #09221d;
  background:
    linear-gradient(
        112deg,
        transparent 24%,
        rgb(240 255 251 / 65%) 50%,
        transparent 76%
      ) -40% 0 / 46% 100% no-repeat,
    #7eeedc;
  box-shadow: 0 0 24px rgb(117 249 227 / 25%);

  &:hover:not(:disabled),
  &:focus-visible:not(:disabled) {
    background-color: #a0fff0;
    box-shadow: 0 0 27px rgb(117 249 227 / 45%);
  }

  &:disabled {
    background: #7eeedc;
    box-shadow: none;
  }

  @media (prefers-reduced-motion: no-preference) {
    &:not(:disabled) {
      animation: ${spectrum} 5.6s ease-in-out infinite alternate;
    }
  }
`;

const StepImportButton = styled(ImportButton)`
  min-height: 36px;
  padding: 4px 10px;
  font-size: 13px;

  &:not(:disabled) {
    animation: none;
    background: #7eeedc;
    box-shadow: none;
  }
`;

const StartLink = styled.a`
  ${buttonBase}
  min-height: 44px;
  color: var(--lobby-text);

  &:hover,
  &:focus-visible {
    color: var(--lobby-accent);
    text-shadow: 0 0 14px rgb(140 249 235 / 35%);
  }
`;

const Folder = styled.div`
  ${surface}
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  max-width: 416px;
  margin-top: 16px;
  padding: 8px 10px;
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

const MapPreview = styled.figure`
  ${intro}
  --intro-delay: 75ms;
  position: relative;
  isolation: isolate;
  aspect-ratio: 4 / 3;
  margin: 0;
  overflow: hidden;
  border: 1px solid #4e758b;
  border-radius: 4px;
  background: #070d19;
  box-shadow:
    0 0 0 5px rgb(67 143 174 / 8%),
    0 22px 54px rgb(3 6 13 / 59%),
    0 0 66px rgb(74 167 204 / 19%);

  video,
  img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &::after {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, transparent 70%, rgb(4 10 21 / 70%));
    pointer-events: none;
    content: "";
  }

  @media (max-width: 780px) {
    aspect-ratio: 5 / 3;
  }
  @media (max-width: 520px) {
    aspect-ratio: 4 / 3;
  }
`;

const MapFrame = styled.div`
  position: absolute;
  z-index: 1;
  inset: 13px;
  pointer-events: none;
  color: rgb(158 237 255 / 88%);

  &::before,
  &::after {
    position: absolute;
    width: 20px;
    height: 20px;
    filter: drop-shadow(0 0 5px rgb(129 235 253 / 57%));
    content: "";
  }

  &::before {
    top: 0;
    left: 0;
    border-top: 1px solid;
    border-left: 1px solid;
  }

  &::after {
    right: 0;
    bottom: 0;
    border-right: 1px solid;
    border-bottom: 1px solid;
  }

  @media (prefers-reduced-motion: no-preference) {
    &::before,
    &::after {
      animation: ${signalPulse} 4s ease-in-out infinite;
    }

    &::after {
      animation-delay: -2s;
    }
  }
`;

const MapPlaybackButton = styled.button`
  ${buttonBase}
  position: absolute;
  z-index: 2;
  right: 19px;
  bottom: 19px;
  min-height: 36px;
  gap: 7px;
  padding: 4px 10px;
  border-color: #4f6b83;
  color: var(--lobby-text);
  background: rgb(7 16 29 / 92%);
  font-size: 12px;

  &:hover {
    border-color: var(--lobby-accent);
    color: var(--lobby-accent);
  }
`;

const Section = styled.section`
  position: relative;
  scroll-margin-top: 24px;
  border-top: 1px solid var(--lobby-line);
  padding: 36px 0 44px;

  &::before {
    position: absolute;
    inset: -1px 0 auto;
    height: 1px;
    background: linear-gradient(90deg, #8cf9eb, #5186d1 49%, transparent 87%);
    opacity: 0.65;
    pointer-events: none;
    content: "";
  }

  @media (max-width: 600px) {
    padding: 28px 0 34px;
  }
`;

const SectionTitle = styled.h2`
  ${revealOnScroll}
  position: relative;
  margin: 0 0 20px;
  padding-left: 17px;
  color: #f1f8ff;
  font-size: clamp(24px, 3vw, 33px);
  font-weight: 760;
  line-height: 1.25;
  letter-spacing: 0.09em;
  text-shadow: 0 0 26px rgb(105 225 242 / 25%);

  &::before {
    position: absolute;
    top: 0.23em;
    bottom: 0.24em;
    left: 1px;
    width: 4px;
    background: linear-gradient(#d0fcff, #4bb6e3);
    box-shadow: 0 0 13px rgb(122 242 252 / 65%);
    transform: skewX(-14deg);
    content: "";
  }
`;

const StartSteps = styled.ol`
  ${revealOnScroll}
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: start-step;

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const StartStep = styled.li`
  ${surface}
  counter-increment: start-step;
  position: relative;
  padding: 22px 20px 18px;

  &::after {
    position: absolute;
    top: 17px;
    right: 17px;
    width: 41px;
    height: 10px;
    border-top: 1px solid rgb(123 218 230 / 58%);
    border-right: 1px solid rgb(123 218 230 / 58%);
    transform: skewX(-22deg);
    pointer-events: none;
    content: "";
  }

  &::before {
    display: block;
    margin-bottom: 13px;
    color: var(--lobby-accent);
    font: 730 23px/1 var(--lobby-display);
    letter-spacing: 0.09em;
    text-shadow: 0 0 15px rgb(140 249 235 / 36%);
    content: counter(start-step, decimal-leading-zero);
  }

  h3 {
    margin: 0 0 5px;
    font-size: 16px;
    font-weight: 650;
  }

  p {
    margin: 0;
    color: var(--lobby-muted);
    font-size: 13px;
    line-height: 1.75;
  }

  &:focus-within {
    border-color: #64afa8;
  }
`;

const CopyArea = styled.div`
  margin-top: 12px;
`;

const CopyButton = styled.button`
  ${buttonBase}
  min-height: 36px;
  padding: 4px 10px;
  border-color: #467775;
  color: var(--lobby-accent);
  background: #16282e;
  font-size: 13px;

  &:hover:not(:disabled) {
    border-color: var(--lobby-accent);
    background: #1c3840;
  }
`;

const CopyStatus = styled.p`
  && {
    margin-top: 6px;
    font-size: 12px;
  }

  &:empty {
    display: none;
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
  color: var(--lobby-accent);

  &:hover,
  &:focus-visible {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
`;

const GameplayList = styled.div`
  ${revealOnScroll}
  ${surface}
  min-width: 0;
  padding: 0 20px;
`;

const GameplayEntry = styled.div`
  position: relative;
  display: grid;
  grid-template-columns: minmax(130px, 0.52fr) minmax(0, 2fr);
  gap: 4px 18px;
  padding: 17px 3px 17px 18px;

  &::before {
    position: absolute;
    top: 25px;
    left: 0;
    width: 6px;
    height: 6px;
    border: 1px solid var(--lobby-accent);
    box-shadow: 0 0 10px rgb(140 249 235 / 32%);
    transform: rotate(45deg);
    content: "";
  }

  @media (prefers-reduced-motion: no-preference) {
    &::before {
      animation: ${signalPulse} 4.2s ease-in-out infinite;
    }
  }

  & + & {
    border-top: 1px solid var(--lobby-line);
  }

  h3,
  p {
    margin: 0;
  }

  h3 {
    font-size: 15px;
    font-weight: 650;
  }

  p {
    color: var(--lobby-muted);
    font-size: 14px;
  }

  @media (max-width: 520px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Metrics = styled.dl`
  ${revealOnScroll}
  ${surface}
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.4fr);
  margin: 0 0 16px;

  div {
    position: relative;
    min-width: 0;
    padding: 18px clamp(10px, 2.2vw, 24px);

    &::after {
      position: absolute;
      inset: auto 0 0;
      height: 1px;
      background: linear-gradient(90deg, transparent, #83dff6, transparent);
      opacity: 0.36;
      content: "";
    }
  }

  div + div {
    border-left: 1px solid var(--lobby-line);
  }

  div:last-child {
    background: linear-gradient(120deg, rgb(86 166 179 / 17%), transparent);

    dd {
      color: var(--lobby-accent);
      text-shadow: 0 0 23px rgb(140 249 235 / 34%);
    }
  }

  dt {
    color: var(--lobby-muted);
    font-size: 12px;
  }

  dd {
    margin: 2px 0 0;
    font: 740 clamp(16px, 2vw, 25px) / 1.45 var(--lobby-display);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  dd small {
    color: var(--lobby-accent);
    font-size: 13px;
    font-weight: 600;
  }

  @media (max-width: 690px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));

    div:nth-child(3) {
      border-left: 0;
    }

    div:nth-child(n + 3) {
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
  ${surface}
  min-width: 0;
  padding: 17px 18px;

  > h3 {
    display: flex;
    align-items: center;
    gap: 9px;
    margin: 0 0 10px;
    font: 730 15px/1.55 var(--lobby-display);

    &::before {
      flex: none;
      width: 11px;
      height: 1px;
      background: var(--lobby-accent);
      box-shadow: 0 0 8px var(--lobby-accent);
      content: "";
    }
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
  font-size: 13px;
  font-weight: 650;
`;

const Details = styled.dl`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 12px;
  margin: 5px 0 0;
  font-size: 13px;

  dt {
    color: var(--lobby-muted);
  }

  dd {
    margin: 0;
    text-align: right;
    overflow-wrap: anywhere;
    font-family: var(--lobby-mono);
  }
`;

const Muted = styled.p`
  margin: 0;
  color: var(--lobby-muted);
  font-size: 13px;
`;

const PurchaseDialog = styled.dialog`
  ${surface}
  position: fixed;
  inset: 0;
  width: min(420px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  margin: auto;
  padding: 22px;
  overflow: auto;
  border: 1px solid #466070;
  border-radius: 10px;
  color: var(--lobby-text);
  font: inherit;

  &::backdrop {
    background: rgb(3 7 13 / 75%);
  }

  &[open] {
    ${intro}
  }
`;

const PurchaseHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;

  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
  }
`;

const ClosePurchase = styled.button`
  ${buttonBase}
  min-height: 32px;
  padding: 0 8px;
  color: var(--lobby-muted);

  &:hover {
    color: var(--lobby-text);
  }
`;

const PurchaseField = styled.div`
  margin-bottom: 14px;
  font-size: 14px;

  label {
    color: var(--lobby-muted);
  }
`;

const AmountField = styled.div`
  display: flex;
  align-items: center;
  margin-top: 6px;
  border: 1px solid var(--lobby-line);
  border-radius: 6px;
  background: var(--lobby-bg);

  input {
    width: 100%;
    min-width: 0;
    padding: 9px 12px;
    background: transparent;
    color: var(--lobby-text);
  }

  span {
    margin-inline: 12px;
    color: var(--lobby-muted);
  }
`;

const PurchaseEstimate = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  margin: 8px 0;
  color: var(--lobby-muted);
  font-size: 14px;

  strong {
    min-width: 0;
    color: var(--lobby-accent);
    text-align: right;
    overflow-wrap: anywhere;
  }
`;

const AddrLink = styled.a`
  color: var(--lobby-accent);
  font: 12px/1.65 var(--lobby-mono);
  white-space: nowrap;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`;
