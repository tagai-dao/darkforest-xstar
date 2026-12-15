import { t } from "@frontend/i18n/locale";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import styled from "styled-components";

import { searchDocs } from "./searchDocs";

const Trigger = styled.button`
  display: flex;
  align-items: center;
  gap: 11px;
  width: min(28vw, 360px);
  padding: 8px 14px;
  background: #171a33;
  border: 1px solid var(--doc-border);
  border-radius: 24px;
  font-size: 14px;
  color: var(--doc-muted);
  &:hover {
    color: white;
    border-color: #7369bd;
  }
  kbd {
    margin-left: auto;
    padding: 0 7px;
    border-radius: 6px;
    border: 1px solid #4b5074;
    font: 12px/1.6 system-ui;
  }
  @media (max-width: 740px) {
    width: 40px;
    height: 40px;
    padding: 0;
    justify-content: center;
    span,
    kbd {
      display: none;
    }
  }
`;

const SearchBox = styled.dialog`
  position: fixed;
  width: min(600px, calc(100% - 28px));
  max-height: 75dvh;
  margin: 12dvh auto auto;
  overscroll-behavior: contain;
  scroll-padding-top: 68px;
  padding: 0;
  border-radius: 20px;
  border: 1px solid #494d77;
  color: var(--doc-heading);
  background: #11132c;
  &::backdrop {
    background: #02041acc;
  }
  form {
    position: sticky;
    top: 0;
    background: #11132c;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px 20px;
    border-bottom: 1px solid var(--doc-border);
  }
  input {
    flex: 1;
    min-width: 0;
    color: white;
    font-size: 16px;
    background: none;
    outline: none;
  }
  button {
    color: var(--doc-muted);
    font-size: 14px;
  }
  p {
    margin: 22px;
    color: var(--doc-muted);
    font-size: 14px;
  }
  a {
    display: block;
    overflow-wrap: anywhere;
    padding: 12px 20px;
    text-decoration: none;
    color: var(--doc-accent);
  }
  a:hover,
  a:focus-visible {
    background: #222747;
  }
  small {
    display: block;
    margin-top: 4px;
    font-size: 14px;
    line-height: 1.65;
    color: var(--doc-text);
  }
  mark {
    color: white;
    background: #594da5;
    border-radius: 3px;
  }
`;

function highlight(text: string, query: string) {
  const term = query.trim().toLowerCase();
  const start = text.toLowerCase().indexOf(term);
  if (start < 0) return text;
  const end = start + term.length;
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

function Magnifier() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="7" />
      <path d="m15 15 6 6" />
    </svg>
  );
}

export function DocSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const matches = searchDocs(query);
  function open() {
    dialog.current?.showModal();
    input.current?.focus();
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== "k" ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      open();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  return (
    <>
      <Trigger type="button" onClick={open} aria-label={t("搜索文档")}>
        <Magnifier />
        <span>{t("搜索文档")}</span>
        <kbd>{navigator.platform.startsWith("Mac") ? "⌘ K" : "Ctrl K"}</kbd>
      </Trigger>
      <SearchBox
        ref={dialog}
        aria-label={t("搜索文档")}
        onClose={() => setQuery("")}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (matches.length) {
              dialog.current?.close();
              navigate(matches[0].path);
            }
          }}
        >
          <Magnifier />
          <input
            ref={input}
            type="search"
            aria-label={t("搜索关键词")}
            placeholder={t("搜索章节、规则或材料")}
            value={query}
            onChange={(e) => {
              dialog.current?.scrollTo(0, 0);
              setQuery(e.target.value);
            }}
          />
          <button type="button" onClick={() => dialog.current?.close()}>
            {t("取消")}
          </button>
        </form>
        <div>
          {query.trim() && !matches.length && (
            <p role="status">{t("没有找到匹配内容，试试其他关键词。")}</p>
          )}
          {matches.map((match) => (
            <Link
              to={match.path}
              key={match.path}
              onClick={() => dialog.current?.close()}
            >
              {highlight(match.title, query)}
              {match.snippet && (
                <small>{highlight(match.snippet, query)}</small>
              )}
            </Link>
          ))}
        </div>
      </SearchBox>
    </>
  );
}
