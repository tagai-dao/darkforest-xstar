import { useState } from "react";
import styled from "styled-components";

import { changeLanguage, type Language, language } from "./locale";

const Field = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: inherit;
  white-space: nowrap;

  select {
    max-width: 100%;
    padding: 5px 8px;
    color: #e7f2ff;
    background: #141e35;
    border: 1px solid #5e7393;
    border-radius: 6px;
    cursor: pointer;
    font: inherit;
  }
`;

export function LanguageSelect({
  resumeGame = false,
  compact = false,
  abbreviated = false,
}: {
  resumeGame?: boolean;
  compact?: boolean;
  abbreviated?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const label = language === "en" ? "Language" : "语言";
  return (
    <Field>
      {!compact && <span>{label}</span>}
      <select
        aria-label={label}
        value={language}
        onChange={(event) =>
          setFailed(!changeLanguage(event.target.value as Language, resumeGame))
        }
      >
        <option value="zh-CN" lang="zh-CN">
          {abbreviated ? "中" : "简体中文"}
        </option>
        <option value="en" lang="en">
          {abbreviated ? "EN" : "English"}
        </option>
      </select>
      {failed && (
        <span role="alert">
          {language === "en"
            ? "Language preference could not be saved."
            : "无法保存语言设置。"}
        </span>
      )}
    </Field>
  );
}
