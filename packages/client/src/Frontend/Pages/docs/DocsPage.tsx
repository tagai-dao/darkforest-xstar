import "../../Styles/reading.css";

import { LanguageSelect } from "@frontend/i18n/LanguageSelect";
import { language, t } from "@frontend/i18n/locale";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import styled from "styled-components";

import { DFPMark } from "../../Components/DFPMark";
import { TutorialVideoGrid } from "../../Components/TutorialVideoGrid";
import { BiomeTable } from "./BiomeTable";
import { ChapterIcon } from "./ChapterIcon";
import { ContractsDocTable } from "./ContractsDocTable";
import { DocSearch } from "./DocSearch";
import { DocTable, DocTableFrame, DocTerm } from "./DocTable";
import { EnergyCurveFigure } from "./EnergyCurve";
import {
  chapterHeadings,
  type DocBlock,
  type DocRun,
  findChapter,
  gameDocs,
} from "./gameDocs";
import { SpaceTypeMapFigure } from "./SpaceTypeMap";

const Shell = styled.div`
  --doc-heading: #f6f6ff;
  --doc-text: #cbd0ea;
  --doc-muted: #a2accf;
  --doc-border: #2a2d4c;
  --doc-accent: #70f5dd;
  --doc-panel: #12152e;
  min-height: 100vh;
  background: radial-gradient(ellipse at top right, #28215a50, transparent 52vw),
    #080a1b;
  color: var(--doc-text);
  :is(a, button, [role="region"]):focus-visible {
    outline: 2px solid var(--doc-accent);
    outline-offset: 2px;
  }
  main {
    min-width: 0;
  }
  ::selection {
    color: white;
    background: #5645bc;
  }
`;

const Header = styled.header`
  position: sticky;
  top: 0;
  z-index: 5;
  background: #090b20ed;
  backdrop-filter: blur(18px);
  border-bottom: 1px solid var(--doc-border);
`;

const HeaderInner = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 72px;
  max-width: 1420px;
  margin: auto;
  padding: 0 clamp(18px, 4vw, 56px);
  @media (max-width: 740px) {
    min-height: 62px;
    gap: 10px;
    padding: 0 14px;
  }
`;

const Brand = styled(Link)`
  display: flex;
  align-items: center;
  color: white;
  text-decoration: none;
  white-space: nowrap;
  svg {
    width: 84px;
  }
  span {
    font: 400 21px/1 var(--display-font);
    margin-left: 18px;
    padding-left: 18px;
    letter-spacing: 0.05em;
    border-left: 1px solid #424666;
  }
  @media (max-width: 740px) {
    margin-right: auto;
    svg {
      width: 62px;
    }
    span {
      font-size: 18px;
      margin-left: 12px;
      padding-left: 12px;
    }
  }
  @media (max-width: 520px) {
    span {
      display: none;
    }
  }
`;

const ReturnLink = styled(Link)`
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 28px;
  padding: 8px 19px;
  border: 1px solid #7473a0;
  color: white;
  font-size: 14px;
  text-decoration: none;
  white-space: nowrap;
  &:hover {
    background: #302863;
    border-color: #a687ff;
  }
  @media (max-width: 740px) {
    padding: 6px 12px;
    font-size: 13px;
    .return-label {
      display: none;
    }
  }
`;

const Layout = styled.div`
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr) 174px;
  gap: clamp(24px, 3.5vw, 60px);
  max-width: 1420px;
  padding: 36px clamp(18px, 4vw, 56px) 80px;
  margin: auto;
  @media (max-width: 1120px) {
    grid-template-columns: 166px minmax(0, 1fr);
  }
  @media (max-width: 740px) {
    grid-template-columns: minmax(0, 1fr);
    padding-top: 20px;
  }
`;

const Side = styled.nav`
  position: sticky;
  top: 104px;
  align-self: start;
  max-height: calc(100dvh - 120px);
  overflow-y: auto;
  padding: 4px;
  @media (max-width: 740px) {
    display: none;
  }
`;

const SideLabel = styled.div`
  margin: 0 0 15px 10px;
  font-size: 14px;
  letter-spacing: 0.1em;
  color: var(--doc-muted);
`;

const ChapterLink = styled(Link)`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 9px 14px;
  border-radius: 12px;
  margin-bottom: 4px;
  text-decoration: none;
  font-size: 15px;
  color: var(--doc-text);
  svg {
    color: var(--doc-muted);
    flex: none;
  }
  &:hover {
    background: #191d39;
    color: white;
  }
  &[aria-current] {
    color: var(--doc-accent);
    background: linear-gradient(110deg, #15323e, #12253a);
    box-shadow: inset 0 0 0 1px #64f9dc33;
    font-weight: 500;
    svg {
      color: inherit;
    }
  }
`;

const Article = styled.article`
  overflow-wrap: anywhere;
  font-size: 16px;
  line-height: 1.91;
  @media (max-width: 740px) {
    font-size: 15px;
  }
`;

const Cover = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 28px clamp(22px, 3vw, 42px);
  min-height: clamp(160px, 14vw, 206px);
  margin: 0 0 28px;
  background:
    linear-gradient(90deg, #101434 0%, #10143497 38%, transparent 70%),
    url("/lobby-game-map.webp") center 46% / cover;
  box-shadow: inset 0 0 0 1px #b2b4ff32;
  border-radius: 20px;
  small {
    font:
      500 12px/1.4 "DFP Round",
      sans-serif;
    color: var(--doc-accent);
    letter-spacing: 0.16em;
  }
  @media (max-width: 740px) {
    min-height: 136px;
    margin-bottom: 18px;
    border-radius: 16px;
  }
`;

const Title = styled.h1`
  margin: 10px 0 0;
  color: white;
  font: 400 clamp(34px, 4vw, 56px) / 1.2 var(--display-font);
  letter-spacing: 0.04em;
  text-shadow: 0 2px 16px #080a1b;
  @media (max-width: 450px) {
    font-size: 30px;
  }
`;

const Paragraph = styled.p`
  margin: 0 0 14px;
`;

const SourceLink = styled.a`
  color: var(--doc-accent);
  text-underline-offset: 5px;
  text-decoration-color: #70f5dd66;
  &:hover {
    text-decoration-color: currentColor;
  }
`;

const SectionTitle = styled.h2`
  margin: 36px 0 16px;
  padding: 28px 0 0 24px;
  border-top: 1px solid var(--doc-border);
  position: relative;
  color: var(--doc-heading);
  font: 400 clamp(23px, 2vw, 28px) / 1.32 var(--display-font);
  letter-spacing: 0.035em;
  scroll-margin-top: 82px;
  &::before {
    position: absolute;
    content: "";
    width: 5px;
    height: 0.72em;
    left: 3px;
    margin-top: 0.29em;
    background: var(--doc-accent);
    box-shadow: 7px 0 #7560ff;
    transform: skewX(-14deg);
  }
  nav + & {
    margin-top: 24px;
    border: 0;
    padding-top: 0;
  }
  @media (max-width: 740px) {
    margin-top: 28px;
    padding-top: 23px;
    scroll-margin-top: 66px;
  }
`;

const List = styled.ul`
  margin: 0 0 20px;
  padding-left: 24px;
  list-style: disc;
  &:is(ol) {
    list-style: decimal;
  }
  li {
    padding-left: 4px;
  }
  li + li {
    margin-top: 8px;
  }
  li::marker {
    color: var(--doc-accent);
    font-weight: 500;
  }
`;

const SectionNav = styled.nav`
  position: sticky;
  top: 104px;
  align-self: start;
  max-height: calc(100dvh - 120px);
  overflow-y: auto;
  padding: 4px;
  @media (max-width: 1120px) {
    display: none;
  }
`;

const InlineSectionNav = styled.nav`
  display: none;
  @media (min-width: 741px) and (max-width: 1120px) {
    display: flex;
    gap: 5px 16px;
    flex-wrap: wrap;
    margin: -10px 0 18px;
    a {
      border: none;
      padding: 0;
    }
  }
`;

const TocLink = styled(Link)`
  display: block;
  padding: 7px 0 7px 14px;
  border-left: 2px solid var(--doc-border);
  color: var(--doc-muted);
  font-size: 14px;
  line-height: 1.55;
  text-decoration: none;
  &:hover,
  &[aria-current] {
    border-color: var(--doc-accent);
    color: var(--doc-accent);
  }
`;

const MenuTrigger = styled.button`
  display: none;
  @media (max-width: 740px) {
    display: grid;
    place-items: center;
    width: 32px;
    height: 42px;
    color: white;
  }
`;

const MobileNav = styled.dialog`
  inset: 0;
  overscroll-behavior: contain;
  margin: 0;
  padding: 20px;
  width: min(86vw, 360px);
  height: 100dvh;
  max-height: none;
  background: #0f122a;
  color: var(--doc-heading);
  border-right: 1px solid var(--doc-border);
  &::backdrop {
    background: #020419bf;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }
  button {
    padding: 4px 8px;
    color: var(--doc-accent);
  }
  nav + nav {
    margin-top: 26px;
  }
`;

const Pager = styled.nav`
  display: flex;
  gap: 12px;
  margin-top: 46px;
  a {
    display: grid;
    flex: 1;
    gap: 3px;
    padding: 15px 20px;
    border-radius: 14px;
    color: var(--doc-heading);
    background: var(--doc-panel);
    border: 1px solid var(--doc-border);
    font-size: 16px;
    text-decoration: none;
  }
  a:hover {
    border-color: #8c82ee;
  }
  a[rel="next"] {
    text-align: right;
  }
  small {
    font-size: 13px;
    color: var(--doc-accent);
  }
`;

const TermDetail = styled.small`
  display: block;
  margin-top: 2px;
  color: var(--doc-muted);
  font-size: 12px;
  font-weight: 400;
`;

const ComparisonTable = styled(DocTable)`
  table-layout: fixed;

  thead th:first-child {
    width: 22%;
  }

  thead th:nth-child(2) {
    width: 24%;
  }

  @media (max-width: 480px) {
    thead th:first-child {
      width: 27%;
    }
  }
`;

function DocRunView({ run }: { run: DocRun }) {
  if (typeof run === "string") return <>{run}</>;

  return (
    <>
      <DocTerm $color={run.color}>{run.text}</DocTerm>
      {run.detail && <TermDetail lang="en">{run.detail}</TermDetail>}
    </>
  );
}

function Blocks({ blocks }: { blocks: DocBlock[] }) {
  return (
    <>
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "h2":
            return (
              <SectionTitle id={block.id} key={block.id}>
                {block.title}
              </SectionTitle>
            );
          case "ul":
          case "ol":
            return (
              <List as={block.kind} key={index}>
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </List>
            );
          case "videos":
            return <TutorialVideoGrid key={index} items={block.items} />;
          case "contracts":
            return <ContractsDocTable key={index} />;
          case "energy-figure":
            return <EnergyCurveFigure key={index} />;
          case "space-figure":
            return <SpaceTypeMapFigure key={index} />;
          case "biome-figure":
            return <BiomeTable key={index} />;
          case "table": {
            const Table = block.comparison ? ComparisonTable : DocTable;
            const numeric = (column: number) =>
              block.numericColumns?.includes(column) || undefined;

            return (
              <DocTableFrame
                key={index}
                tabIndex={0}
                role="region"
                aria-label={block.headers.join("、")}
              >
                <Table>
                  <thead>
                    <tr>
                      {block.headers.map((header, column) => (
                        <th
                          key={header}
                          scope="col"
                          data-numeric={numeric(column)}
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map(([label, ...cells], rowIndex) => (
                      <tr key={rowIndex}>
                        <th scope="row" data-numeric={numeric(0)}>
                          <DocRunView run={label} />
                        </th>
                        {cells.map((cell, cellIndex) => (
                          <td
                            key={cellIndex}
                            data-numeric={numeric(cellIndex + 1)}
                          >
                            <DocRunView run={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </DocTableFrame>
            );
          }
          case "link":
            return (
              <Paragraph key={index}>
                <SourceLink href={block.href} target="_blank" rel="noreferrer">
                  {block.label} <span aria-hidden="true">↗</span>
                </SourceLink>
              </Paragraph>
            );
          case "rich":
            return (
              <Paragraph key={index}>
                {block.parts.map((part, partIndex) => (
                  <DocRunView key={partIndex} run={part} />
                ))}
              </Paragraph>
            );
          case "p":
            return <Paragraph key={index}>{block.text}</Paragraph>;
        }
      })}
    </>
  );
}

export function DocsPage() {
  const { section } = useParams();
  const { pathname, hash, key } = useLocation();
  const chapter = findChapter(section);
  const headings = chapterHeadings(chapter);
  const index = gameDocs.indexOf(chapter);
  const previous = gameDocs[index - 1];
  const next = gameDocs[index + 1];
  const menu = useRef<HTMLDialogElement>(null);
  const article = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState<string | undefined>(headings[0]?.id);

  useLayoutEffect(() => {
    menu.current?.close();
    const id = hash.slice(1);
    const target = chapterHeadings(chapter).some((heading) => heading.id === id)
      ? document.getElementById(id)
      : null;
    if (!target || !article.current) {
      window.scrollTo(0, 0);
      return;
    }
    // Fonts and the contract table may settle after a direct link opens.
    // Keep the heading in view only until the reader starts navigating.
    target.scrollIntoView();
    const observer = new ResizeObserver(() => target.scrollIntoView());
    observer.observe(article.current);
    const events = ["wheel", "touchstart", "keydown", "pointerdown"];
    const stop = () => {
      observer.disconnect();
      events.forEach((event) => window.removeEventListener(event, stop));
    };
    events.forEach((event) =>
      window.addEventListener(event, stop, { passive: true }),
    );
    return stop;
  }, [chapter, hash, key]);

  useEffect(() => {
    const nodes = chapterHeadings(chapter)
      .map(({ id }) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null)
      .reverse();

    const update = () => {
      const visible = nodes.find(
        (node) => node.getBoundingClientRect().top <= 120,
      );
      const atBottom =
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 2;
      const anchor = hash.slice(1);
      const anchored = atBottom && nodes.find((node) => node.id === anchor);
      setCurrent((anchored || visible || nodes.at(-1))?.id);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [chapter, hash]);

  const sectionLinks = headings.map((heading) => (
    <TocLink
      key={heading.id}
      to={{ pathname, hash: `#${heading.id}` }}
      aria-current={heading.id === current ? "location" : undefined}
    >
      {heading.title}
    </TocLink>
  ));

  const chapters = gameDocs.map((item) => (
    <ChapterLink
      key={item.id}
      to={`/docs/${item.id}`}
      aria-current={item.id === chapter.id ? "page" : undefined}
    >
      <ChapterIcon id={item.id} />
      {item.title}
    </ChapterLink>
  ));

  return (
    <Shell lang={language} className="df-reading">
      <Header>
        <HeaderInner>
          <MenuTrigger
            type="button"
            aria-label={t("打开目录")}
            onClick={() => menu.current?.showModal()}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M2 5h20M2 12h20M2 19h14" />
            </svg>
          </MenuTrigger>
          <Brand
            to="/docs/overview"
            aria-label={t("Dark Forest Punk 游戏文档")}
          >
            <DFPMark />
            <span>{t("游戏文档")}</span>
          </Brand>
          <DocSearch />
          <LanguageSelect compact />
          <ReturnLink to="/" aria-label={t("返回游戏")}>
            <span aria-hidden="true">←</span>
            <span className="return-label">{t("返回游戏")}</span>
          </ReturnLink>
        </HeaderInner>
      </Header>
      <MobileNav
        ref={menu}
        aria-label={t("游戏文档目录")}
        onClick={(event) => {
          if (event.target === event.currentTarget) menu.current?.close();
        }}
      >
        <header>
          {t("本页目录")}
          <button type="button" onClick={() => menu.current?.close()}>
            {t("关闭")}
          </button>
        </header>
        <nav aria-label={t("本页目录")}>{sectionLinks}</nav>
        <nav aria-label={t("文档章节")}>
          <SideLabel>{t("文档章节")}</SideLabel>
          {chapters}
        </nav>
      </MobileNav>
      <Layout>
        <Side aria-label={t("文档章节")}>
          <SideLabel>{t("文档章节")}</SideLabel>
          {chapters}
        </Side>
        <main>
          <Article ref={article} aria-labelledby="doc-title">
            <Cover>
              <small>CHAPTER {String(index + 1).padStart(2, "0")}</small>
              <Title id="doc-title">{chapter.title}</Title>
            </Cover>
            <InlineSectionNav aria-label={t("本页目录")}>
              {sectionLinks}
            </InlineSectionNav>
            <Blocks key={chapter.id} blocks={chapter.blocks} />
          </Article>
          <Pager aria-label={t("章节翻页")}>
            {previous && (
              <Link rel="prev" to={`/docs/${previous.id}`}>
                <small>{t("← 上一章")}</small>
                {previous.title}
              </Link>
            )}
            {next && (
              <Link rel="next" to={`/docs/${next.id}`}>
                <small>{t("下一章 →")}</small>
                {next.title}
              </Link>
            )}
          </Pager>
        </main>
        <SectionNav aria-label={t("本页目录")}>
          <SideLabel>{t("本页目录")}</SideLabel>
          {sectionLinks}
        </SectionNav>
      </Layout>
    </Shell>
  );
}
