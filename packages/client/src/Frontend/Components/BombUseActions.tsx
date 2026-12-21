import { cannonFrame } from "../Game/Cinematics/cannonCamera";
import { OrderSpinner } from "@frontend/Components/OrderSpinner";
import { useBrowserMode, useBrowserPending } from "../Utils/useBrowserMode";
import { isLocatable } from "@df/gamelogic";
import { getPlanetName } from "@df/procedural";
import type { Artifact, LocatablePlanet, LocationId } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { type ReactNode, useEffect, useState } from "react";
import styled from "styled-components";

import { useUIManager } from "../Utils/AppHooks";
import {
  BOMB_DESTROY_WINDOW,
  bombBlastRadius,
  bombPhase,
  bombReachRadius,
  type BombStep,
  bombSteps,
  planetsInBlast,
  resolveBombTarget,
  sortByCoords,
} from "../Utils/bombPlan";
import { useEmitterValue } from "../Utils/EmitterHooks";
import {
  ArtifactProgressMeter,
  readClock,
  remainText,
} from "./ArtifactProgressMeter";
import { copyArtifactOrder, copyDisabledReason } from "./copyArtifactOrder";
import {
  artifactLevelFits,
  bombLauncherLabel,
  bombLevelWarning,
  artifactProgress,
  type ArtifactUseAction,
  artifactUseChoices,
  formatCoord,
} from "./ownedArtifacts";

// 摧毁窗口剩余不到这么多 tick 时，倒计时变红提醒
const URGENT_TICKS = 60;

type Props = {
  /** 放着炸弹的星球 */
  planet: LocatablePlanet;
  artifact: Artifact;
  /** 这颗星球已登记垃圾配额。没登记不能复制链上单子 */
  junkOk: boolean;
  /** 下拉框里的候选目标：自己的星球 + 最近的已知星球 */
  targets: LocatablePlanet[];
  /** “出发时携带”复选框，由外面传入 */
  carry: ReactNode;
};

/**
 * 粉红炸弹的四步使用面板：选目标 → 充能 → 激活 → 摧毁。
 * 每一步只显示当前能做的按钮和进度；到达后 300 tick 内必须摧毁，有倒计时。
 * 地图上对应的射程圈、炸毁线、摧毁半径圈由 UIRenderer 根据同一份选择来画。
 */
export function BombUseActions({
  planet,
  artifact,
  junkOk,
  targets,
  carry,
}: Props) {
  const uiManager = useUIManager();
  const direct = useBrowserMode();
  const pending = useBrowserPending();
  const [clock, setClock] = useState(() => readClock(uiManager));

  // 充能、飞行、倒计时都按 tick 走，每秒读一次当前 tick。
  useEffect(() => {
    const read = () => setClock(readClock(uiManager));
    read();
    const id = window.setInterval(read, 1000);
    return () => window.clearInterval(id);
  }, [uiManager]);

  // 事件只用来触发重绘，具体值每次直接读 bombPlan。
  useEmitterValue(uiManager.bombPlan.changed$, undefined);
  const plan = uiManager.bombPlan.get();
  const myPlan = plan?.artifactId === artifact.id ? plan : undefined;
  const picking = myPlan?.picking === true;

  // 摧毁阶段选的受害星球，同样只把事件当重绘信号
  useEmitterValue(uiManager.bombVictim.changed$, undefined);
  const victimPick = uiManager.bombVictim.get();
  const myVictimPick =
    victimPick?.artifactId === artifact.id ? victimPick : undefined;
  const pickingVictim = myVictimPick?.picking === true;

  // 目标：待用时用界面刚选的，开始充能后以链上为准
  const flight = uiManager.getBombFlight(artifact.id);
  const targetId = resolveBombTarget({
    status: artifact.status,
    planTarget: myPlan?.targetId,
    chainTarget: flight.target,
  });
  const targetCandidate = targetId
    ? uiManager.getPlanetWithId(targetId)
    : undefined;
  const target =
    targetCandidate && isLocatable(targetCandidate)
      ? targetCandidate
      : undefined;

  const launched = flight.arrivalTick > 0;
  const progress = clock
    ? artifactProgress(
        artifact,
        clock.tick,
        launched
          ? {
              departureTick: flight.departureTick,
              arrivalTick: flight.arrivalTick,
            }
          : undefined,
      )
    : undefined;
  const phase = bombPhase({
    status: artifact.status,
    hasTarget: target !== undefined,
    arrivalTick: flight.arrivalTick,
    nowTick: clock?.tick ?? 0,
    charging: progress?.label === "充能" ? progress : undefined,
  });

  const choices = artifactUseChoices(artifact);
  const levelOk = artifactLevelFits(artifact, planet.planetLevel);
  const hasChoice = (action: ArtifactUseAction) =>
    choices.some((choice) => choice.action === action);

  // 复制一张单子。subject 是单子里要证明的那颗星球。
  const copy = (action: ArtifactUseAction, subject?: LocatablePlanet) => {
    const choice = choices.find((item) => item.action === action);
    if (!choice || !junkOk || !levelOk) return;
    if (choice.dataKind === "reveal" && !subject) return;
    copyArtifactOrder({ uiManager, planet, artifact, choice, subject });
  };

  const togglePicking = () => {
    if (picking) uiManager.bombPlan.cancelPicking();
    else uiManager.bombPlan.startPicking(planet.locationId, artifact.id);
  };
  // 用下拉框选目标，和地图点选效果一样
  const chooseFromList = (locationId: string) => {
    const chosen = targets.find((item) => item.locationId === locationId);
    if (!chosen) return;
    uiManager.bombPlan.startPicking(planet.locationId, artifact.id);
    uiManager.bombPlan.chooseTarget(chosen.locationId);
  };

  const blast = bombBlastRadius(artifact.rarity);
  const reach = bombReachRadius(planet);
  const distance = target
    ? Math.floor(
        uiManager.getDistCoords(planet.location.coords, target.location.coords),
      )
    : undefined;
  const beforeLaunch = !launched && phase !== "broken";
  const levelReason = levelOk
    ? undefined
    : bombLevelWarning(artifact, planet.planetLevel);
  const disabledReason = (missing: boolean) =>
    junkOk && levelReason
      ? levelReason
      : copyDisabledReason(junkOk, levelOk, missing);
  // 发射后的两段倒计时：先是飞到落点，到达后才是 300 tick 的摧毁窗口
  const arrivalLeft = launched ? flight.arrivalTick - (clock?.tick ?? 0) : 0;
  const windowLeft = arrivalLeft + BOMB_DESTROY_WINDOW;

  // 摧毁：只能摧毁目标周围半径内、还没被摧毁的已知星球。
  // 按坐标（先 x 后 y）排序，方便对照地图；默认选目标本身。
  const victims =
    target && phase === "destroy"
      ? sortByCoords(
          planetsInBlast(
            uiManager
              .getGameManager()
              .getGameObjects()
              .getPlanetsInWorldCircle(target.location.coords, blast + 1, false)
              .filter(
                (item): item is LocatablePlanet =>
                  isLocatable(item) && !item.destroyed,
              ),
            target.location.coords,
            blast,
          ),
        )
      : [];
  const victim =
    victims.find((item) => item.locationId === myVictimPick?.victimId) ??
    victims.find((item) => item.locationId === target?.locationId) ??
    victims[0];
  // 最近一次点了但不能摧毁的星球，用来给提示
  const rejected = myVictimPick?.rejectedId
    ? uiManager.getPlanetWithId(myVictimPick.rejectedId)
    : undefined;

  const toggleVictimPicking = () => {
    if (pickingVictim) uiManager.bombVictim.cancelPicking();
    else uiManager.bombVictim.startPicking(planet.locationId, artifact.id);
  };
  const chooseVictimFromList = (locationId: string) => {
    uiManager.bombVictim.choose(
      planet.locationId,
      artifact.id,
      locationId as LocationId,
    );
  };

  // 候选落点同样按坐标排序，已选的目标不在候选里时补进去
  const optionsForTarget = sortByCoords(
    target && !targets.some((item) => item.locationId === target.locationId)
      ? [target, ...targets]
      : targets,
  );

  return (
    <Card>
      <StepBar steps={bombSteps(phase)} />
      {beforeLaunch && (
        <>
          <Limits>
            <div>
              {t("发射星球要求")}
              <b>{bombLauncherLabel(artifact)}</b>
            </div>
            <div>
              {t("当前射程")}
              <b>{formatCoord(Math.max(0, Math.ceil(reach) - 1))}</b>
            </div>
            <div>
              {t("摧毁半径")}
              <b>{formatCoord(blast)}</b>
            </div>
          </Limits>
          {levelReason && (
            <Note $warn role="status">
              {levelReason}
            </Note>
          )}
          {reach === 0 && (
            <Note $warn>{t("能量不足，超过上限的 5% 才能发射。")}</Note>
          )}
        </>
      )}

      {(phase === "pick" || phase === "charge") && (
        <>
          <Row>
            <ActionButton
              label={pickButtonLabel(picking, target !== undefined)}
              primary={phase === "pick"}
              onClick={togglePicking}
            />
            <Select
              aria-label={t("目标星球")}
              value={target?.locationId ?? ""}
              onChange={(event) => chooseFromList(event.target.value)}
            >
              {!target && <option value="">{t("或从列表选目标")}</option>}
              {optionsForTarget.map((item) => (
                <option key={item.locationId} value={item.locationId}>
                  {uiManager.isOwnedByMe(item) ? t("自己的 ") : ""}
                  {formatCoord(item.location.coords.x)},{" "}
                  {formatCoord(item.location.coords.y)} {getPlanetName(item)}
                </option>
              ))}
            </Select>
          </Row>
          {picking && (
            <Note>{t("在地图上点一颗星球作为目标。再点一次按钮取消。")}</Note>
          )}
          {!picking && !target && (
            <Note>
              {t("虚线圈表示发射射程，选中目标后实线圈表示摧毁范围。")}
            </Note>
          )}
        </>
      )}

      {target && distance !== undefined && phase !== "pick" && (
        <Info>
          <div>
            {t("目标")} {formatCoord(target.location.coords.x)},{" "}
            {formatCoord(target.location.coords.y)} {getPlanetName(target)}
          </div>
          <div>
            {t("目标距离")} {formatCoord(distance)}
            {beforeLaunch ? (
              distance < reach ? (
                <span style={{ color: "#77f4dc" }}> · {t("在射程内")}</span>
              ) : (
                <Note as="span" $warn>
                  {" "}
                  · {t("超出射程")}
                </Note>
              )
            ) : (
              t(" · 摧毁半径 {0}", formatCoord(blast))
            )}
          </div>
          {beforeLaunch && distance >= reach && reach > 0 && (
            <Note $warn>
              {t("按当前能量打不到。等能量涨起来，或换一个更近的目标。")}
            </Note>
          )}
        </Info>
      )}

      {phase === "charge" && (
        <Row>
          <ActionButton
            label={direct ? t("充能") : t("复制充能")}
            primary
            reason={disabledReason(!target)}
            reasonShown={beforeLaunch && !!levelReason && junkOk}
            pending={!!pending}
            loading={pending === `artifact:${artifact.id}:charge`}
            onClick={() => copy("charge", target)}
          />
          {(artifact.charge ?? 0) > 0 && (
            <Note>
              {t("充能约需")} {artifact.charge} tick · {t("充能会公开目标坐标")}
            </Note>
          )}
        </Row>
      )}

      {phase === "charging" && (
        <>
          {progress && clock && (
            <ArtifactProgressMeter progress={progress} clock={clock} />
          )}
          <Note>{t("充能完成后可激活并发射。")}</Note>
        </>
      )}

      {phase === "launch" && (
        <>
          <Note>
            {t("激活后公开发射星球坐标，炸弹起飞，射程和速度暂时减半。")}
          </Note>
          <Row>
            <ActionButton
              label={direct ? t("激活") : t("复制激活")}
              primary
              reason={disabledReason(false)}
              reasonShown={beforeLaunch && !!levelReason && junkOk}
              pending={!!pending}
              loading={pending === `artifact:${artifact.id}:activate`}
              onClick={() => copy("activate", planet)}
            />
          </Row>
        </>
      )}

      {phase === "flying" && (
        <>
          {progress && clock && (
            <ArtifactProgressMeter
              progress={progress}
              clock={clock}
              label={t("飞行")}
            />
          )}
          <Row>
            <Countdown $urgent={false}>
              {t("距抵达还剩 {0} tick", Math.max(0, arrivalLeft))}
            </Countdown>
            {target && (
              <ActionButton
                label={t("查看航线")}
                onClick={() => {
                  const view = uiManager.getViewport();
                  const frame = cannonFrame(
                    planet.location.coords,
                    target.location.coords,
                    uiManager.getRadiusOfPlanetLevel(planet.planetLevel),
                    view.viewportWidth,
                    view.viewportHeight,
                  );
                  view.focus(frame.center, frame.width);
                }}
              />
            )}
          </Row>
          <Note>
            {t("到达后")} {BOMB_DESTROY_WINDOW}{" "}
            {t("tick 内必须发起摧毁，过了就作废。")}
          </Note>
        </>
      )}

      {phase === "destroy" && (
        <>
          <Countdown $urgent={windowLeft < URGENT_TICKS}>
            {t("摧毁倒计时：")}
            {Math.max(0, windowLeft)} tick
            {clock ? `，${remainText(windowLeft, clock)}` : ""}
          </Countdown>
          {progress && clock && (
            <ArtifactProgressMeter progress={progress} clock={clock} />
          )}
          <Row>
            <ActionButton
              label={pickingVictim ? t("取消选择") : t("在地图上选")}
              onClick={toggleVictimPicking}
            />
            <Select
              aria-label={t("摧毁目标")}
              value={victim?.locationId ?? ""}
              onChange={(event) => chooseVictimFromList(event.target.value)}
            >
              {victims.map((item) => (
                <option key={item.locationId} value={item.locationId}>
                  {item.locationId === target?.locationId ? t("目标 ") : ""}
                  {formatCoord(item.location.coords.x)},{" "}
                  {formatCoord(item.location.coords.y)} {getPlanetName(item)}
                </option>
              ))}
            </Select>
            <ActionButton
              label={direct ? t("摧毁") : t("复制摧毁")}
              pending={!!pending}
              loading={pending === `artifact:${artifact.id}:land`}
              primary
              reason={disabledReason(!victim)}
              reasonShown={beforeLaunch && !!levelReason && junkOk}
              onClick={() => copy("land", victim)}
            />
          </Row>
          {pickingVictim && (
            <Note>{t("在地图上点一颗要摧毁的星球。再点一次按钮取消。")}</Note>
          )}
          {pickingVictim && rejected && (
            <Note $warn>
              {getPlanetName(rejected)}{" "}
              {t("不能摧毁：不在爆炸范围内，或已被摧毁。")}
            </Note>
          )}
          <Note>
            {t("只能摧毁目标周围")} {blast}{" "}
            {t("以内的星球，每颗星球只能被摧毁一次。")}
          </Note>
        </>
      )}

      {phase === "expired" && (
        <Note $warn>
          {t("摧毁窗口已过（到达后")} {BOMB_DESTROY_WINDOW}{" "}
          {t("tick），这件炸弹不能再摧毁了。")}
        </Note>
      )}
      {phase === "broken" && <Note $warn>{t("这件炸弹已经损坏。")}</Note>}
      {phase === "cooldown" && (
        <>
          {progress && clock && (
            <ArtifactProgressMeter progress={progress} clock={clock} />
          )}
          <Note>{t("冷却中，暂时不能使用。")}</Note>
        </>
      )}

      <Row>
        {(phase === "charging" || phase === "launch" || phase === "flying") &&
          hasChoice("shutdown") && (
            <ActionButton
              label={direct ? t("关闭") : t("复制关闭")}
              reason={disabledReason(false)}
              reasonShown={beforeLaunch && !!levelReason && junkOk}
              pending={!!pending}
              loading={pending === `artifact:${artifact.id}:shutdown`}
              onClick={() => copy("shutdown")}
            />
          )}
        {carry}
      </Row>
    </Card>
  );
}

/** 选目标那个开关按钮的文字：点选中可以取消，选过目标后是重选。 */
function pickButtonLabel(picking: boolean, hasTarget: boolean): string {
  if (picking) return t("取消使用");
  return hasTarget ? t("重选目标") : t("地图选点");
}

/** 四步条：已完成打勾，进行中高亮，没轮到的置灰。 */
function StepBar({ steps }: { steps: BombStep[] }) {
  return (
    <Steps>
      {steps.map((step, index) => (
        <StepChip
          key={step.key}
          $state={step.state}
          aria-current={step.state === "active" ? "step" : undefined}
        >
          {step.state === "done" ? "✓" : index + 1} {step.label}
        </StepChip>
      ))}
    </Steps>
  );
}

/** 文字按钮。不可用时用 aria-disabled 置灰，悬浮仍能看到原因。 */
function ActionButton({
  loading,
  pending,
  label,
  reason,
  reasonShown = false,
  primary = false,
  onClick,
}: {
  label: string;
  /** 不可用的原因；没有则可点 */
  reason?: string;
  reasonShown?: boolean;
  primary?: boolean;
  loading?: boolean;
  pending?: boolean;
  onClick: () => void;
}) {
  const disabled = reason !== undefined;
  return (
    <>
      <Button
        type="button"
        title={reason}
        disabled={pending}
        aria-busy={loading}
        aria-disabled={disabled || pending}
        $disabled={disabled || !!pending}
        $primary={primary}
        onClick={() => {
          if (!disabled) onClick();
        }}
      >
        {loading ? <OrderSpinner /> : label}
      </Button>
      {disabled && !reasonShown && <Note $warn>{reason}</Note>}
    </>
  );
}

const Card = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
`;

const Steps = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(60px, 1fr));
  gap: 4px;
`;

const STEP_COLOR = {
  done: { color: "#87e5cb", border: "#32645e", background: "#123a3b" },
  active: { color: "#092329", border: "#77f4dc", background: "#77f4dc" },
  todo: { color: "#a4bfcb", border: "#2c4c5c", background: "#0b1927" },
  expired: { color: "#ffab94", border: "#904749", background: "#391e29" },
};

const StepChip = styled.span<{ $state: BombStep["state"] }>`
  padding: 4px 1px;
  font-size: 11px;
  font-weight: 600;
  text-align: center;
  border-radius: 5px;
  overflow-wrap: anywhere;
  color: ${({ $state }) => STEP_COLOR[$state].color};
  background: ${({ $state }) => STEP_COLOR[$state].background};
  border: 1px solid ${({ $state }) => STEP_COLOR[$state].border};
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
`;

const Select = styled.select`
  flex: 1 1 110px;
  min-width: 0;
  max-width: 100%;
  height: 28px;
  padding: 0 5px;
  font: inherit;
  text-overflow: ellipsis;
  color: #dceafa;
  background: #09142a;
  border: 1px solid #466583;
  border-radius: 5px;
`;

const Button = styled.button<{ $disabled: boolean; $primary: boolean }>`
  flex-shrink: 0;
  height: 28px;
  padding: 0 8px;
  border-radius: 5px;
  font-size: 12px;
  color: ${({ $disabled, $primary }) => {
    if ($disabled) return "#6d7b8c";
    return $primary ? "#89f8e8" : "#dceafa";
  }};
  background: ${({ $disabled, $primary }) =>
    $primary && !$disabled ? "#1c3952" : "transparent"};
  border: 1px solid
    ${({ $disabled, $primary }) =>
      $primary && !$disabled ? "#47827f" : "#3d4d63"};
  cursor: ${({ $disabled }) => ($disabled ? "default" : "pointer")};
`;

const Limits = styled.div`
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr;
  gap: 4px;
  font-size: 11px;
  color: #afc8d8;
  text-align: center;
  > div {
    background: #102e3b;
    border: 1px solid #29505d;
    border-radius: 6px;
    padding: 4px 1px;
  }
  b {
    display: block;
    color: #80f6df;
    font-size: 13px;
    font-weight: 650;
  }
  > div:last-child b {
    color: #ffadd4;
  }
`;

const Info = styled.div`
  color: #c4d0de;
  font-size: 12px;
`;

const Note = styled.div<{ $warn?: boolean }>`
  color: ${({ $warn }) => ($warn ? "#ffab94" : "#a4bfcb")};
  font-size: 11px;
  line-height: 1.5;
`;

// 摧毁倒计时：快到点时变红
const Countdown = styled.div<{ $urgent: boolean }>`
  color: ${({ $urgent }) => ($urgent ? "#ff6b6b" : "#e8eef7")};
  font-size: 13px;
  font-weight: bold;
`;
