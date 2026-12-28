import { getPlanetName } from "@df/procedural";
import type { LocatablePlanet } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useId, useState } from "react";
import styled from "styled-components";
import { planetShortcutIssue } from "../Utils/planetShortcuts";
import type { PlanetShortcutControls } from "../Utils/usePlanetShortcuts";

export function PlanetShortcutInput({
  planet,
  shortcuts,
  editing = false,
  onFinish,
}: {
  planet: LocatablePlanet;
  shortcuts: PlanetShortcutControls;
  editing?: boolean;
  onFinish?: () => void;
}) {
  const [error, setError] = useState<string>();
  const errorId = useId();
  const { locationId } = planet;
  return (
    <>
      <Input
        type="text"
        autoComplete="off"
        autoFocus={editing}
        spellCheck={false}
        aria-label={t("{0}的定位快捷键", getPlanetName(planet))}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        title={t("输入一个字母或数字，清空可移除快捷键")}
        placeholder="—"
        value={shortcuts.bindings[locationId]?.toUpperCase() ?? ""}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={onFinish}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey &&
            /^[a-z0-9]$/i.test(event.key)
          ) {
            event.currentTarget.select();
          }
          if (event.key === "Enter" || event.key === "Escape") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        onChange={(event) => {
          const key = event.currentTarget.value.toLowerCase();
          const issue = planetShortcutIssue(key);
          if (issue === "invalid") return setError(t("请输入一个字母或数字"));
          if (issue === "reserved") return setError(t("这是系统快捷键"));
          setError(undefined);
          shortcuts.assign(locationId, key);
          onFinish?.();
        }}
      />
      {error && (
        <ErrorText id={errorId} role="alert">
          {error}
        </ErrorText>
      )}
    </>
  );
}

const Input = styled.input`
  width: 34px;
  height: 28px;
  box-sizing: border-box;
  border: 1px solid #324c68;
  border-radius: 5px;
  background: #15273d;
  color: #e2f6ff;
  font: inherit;
  text-align: center;

  &:focus-visible {
    outline: 2px solid #8bdfff;
    outline-offset: 1px;
  }

  &[aria-invalid="true"] {
    border-color: #ffb0ab;
  }
`;

const ErrorText = styled.span`
  display: block;
  min-width: 80px;
  margin-top: 4px;
  color: #ffb0ab;
  font-size: 11px;
`;
