import { useBrowserPending } from "@frontend/Utils/useBrowserMode";
import { OrderSpinner } from "@frontend/Components/OrderSpinner";
import { submitBrowserOrder } from "@backend/BrowserWallet/orders";
import { EMPTY_ADDRESS } from "@df/constants";
import { isLocatable } from "@df/gamelogic";
import { isUnconfirmedAddJunkTx, isUnconfirmedClearJunkTx } from "@df/serde";
import type { Planet } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useCallback, useMemo } from "react";
import styled from "styled-components";

import {
  copyText,
  formatAddJunkOrder,
  formatClearJunkOrder,
} from "../../Backend/GameLogic/moveOrder";
import type { Wrapper } from "../../Backend/Utils/Wrapper";
import { LoadingSpinner } from "../Components/LoadingSpinner";
import { MaybeShortcutButton } from "../Components/MaybeShortcutButton";
import { useUIManager } from "../Utils/AppHooks";
import { TOGGLE_MANAGE_JUNK } from "../Utils/ShortcutConstants";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";

const TextWrapper = styled.span`
  text-align: center;
  display: block;
  width: 100%;
`;

const ButtonContainer = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  margin-top: 4px;
  margin-bottom: 4px;
`;

export function ManageJunkButton({
  wrapper,
}: {
  wrapper: Wrapper<Planet | undefined>;
}) {
  const uiManager = useUIManager();
  const planet = wrapper.value;
  const pending = useBrowserPending();
  const submitting = pending === `junk:${planet?.locationId}`;
  const account = uiManager.getAccount();

  const preAddJunkCheck = useMemo(() => {
    if (!planet) {
      return;
    }
    if (planet.junkOwner === EMPTY_ADDRESS && planet.owner === account)
      return true;
    else if (planet.owner === account && planet.junkOwner !== account)
      return true;
    else return false;
  }, [planet, account]);

  // 页面不登记。复制登记单，agent 读到后证明并调用 df__addJunk。
  const addJunk = useCallback(() => {
    if (!planet || !isLocatable(planet)) {
      return;
    }
    const hashConfig = uiManager.getHashConfig();
    const text = formatAddJunkOrder({
      bls: hashConfig.bls,
      planetId: planet.locationId,
      x: planet.location.coords.x,
      y: planet.location.coords.y,
      biomebase: planet.location.biomebase,
      planetHashKey: hashConfig.planetHashKey,
      biomebaseKey: hashConfig.biomebaseKey,
      scale: hashConfig.perlinLengthScale,
      mirrorX: hashConfig.perlinMirrorX,
      mirrorY: hashConfig.perlinMirrorY,
      entryFeeWei: uiManager.getGameManager().getTransactionFee(),
    });
    if (submitBrowserOrder(uiManager, text, `junk:${planet.locationId}`))
      return;
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        label: t("已复制登记单，直接粘贴给 agent"),
      });
    });
  }, [planet, uiManager]);

  const adding = useMemo(
    () => !!wrapper.value?.transactions?.hasTransaction(isUnconfirmedAddJunkTx),
    [wrapper],
  );

  const preClearJunkCheck = useMemo(() => {
    if (!planet) {
      return;
    }
    return planet.junkOwner === account;
  }, [planet, account]);

  // Browser sessions submit directly; Agent mode copies the order.
  const clearJunk = useCallback(() => {
    if (!planet) {
      return;
    }
    const text = formatClearJunkOrder({
      planetId: planet.locationId,
      ownsPlanet: planet.owner.toLowerCase() === account?.toLowerCase(),
      entryFeeWei: uiManager.getGameManager().getTransactionFee(),
    });
    if (submitBrowserOrder(uiManager, text, "clear:" + planet.locationId))
      return;
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        label: t("已复制清除单，直接粘贴给 agent"),
      });
    });
  }, [planet, uiManager, account]);

  const clearing = useMemo(
    () =>
      !!wrapper.value?.transactions?.hasTransaction(isUnconfirmedClearJunkTx),
    [wrapper],
  );

  const handleAction = () => {
    if (preAddJunkCheck) {
      addJunk();
    } else if (preClearJunkCheck) {
      clearJunk();
    }
  };

  if (!preAddJunkCheck && !preClearJunkCheck) {
    return null;
  } else {
    return (
      <ButtonContainer>
        <MaybeShortcutButton
          size="stretch"
          shortcutKey={TOGGLE_MANAGE_JUNK}
          shortcutText={TOGGLE_MANAGE_JUNK}
          onClick={handleAction}
          onShortcutPressed={handleAction}
          aria-busy={submitting}
          disabled={!!pending || adding || clearing}
        >
          {preAddJunkCheck && (
            <TextWrapper>
              {submitting ? (
                <OrderSpinner />
              ) : adding ? (
                <LoadingSpinner initialText="Adding Junk..." />
              ) : (
                t("登记")
              )}
            </TextWrapper>
          )}

          {preClearJunkCheck && (
            <TextWrapper>
              {pending === "clear:" + planet?.locationId ? (
                <OrderSpinner />
              ) : clearing ? (
                <LoadingSpinner initialText="Clearing Junk..." />
              ) : (
                t("取消登记")
              )}
            </TextWrapper>
          )}
        </MaybeShortcutButton>
      </ButtonContainer>
    );
  }
}
