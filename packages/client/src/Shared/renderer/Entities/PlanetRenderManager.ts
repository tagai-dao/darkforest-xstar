import { drawChargingCannon } from "../CannonCharge";
import { artifactChargeProgress } from "../artifactChargeProgress";
import { drawChargingBomb } from "@frontend/Game/Cinematics/pinkBombEffect";
import { Setting } from "@df/types";
import { EMPTY_ADDRESS } from "@df/constants";
import {
  formatNumber,
  getRange,
  hasOwner,
  isLocatable,
  isSpaceShip,
} from "@df/gamelogic";
import {
  artifactImageTypeToNum,
  avatarTypeToNum,
  getOwnerColorVec,
  getPlanetCosmetic,
  isAvatar,
  isLogo,
  isMeme,
  logoTypeToNum,
  memeTypeToNum,
} from "@df/procedural";
import { isUnconfirmedMoveTx } from "@df/serde";
import type {
  Artifact,
  AvatarType,
  LocatablePlanet,
  LocationId,
  MaterialType,
  MemeType,
  Planet,
  PlanetRenderInfo,
  PlanetRenderManagerType,
  RGBAVec,
  WorldCoords,
  WormholeRangePreview,
} from "@df/types";
import {
  ArtifactType,
  HatType,
  LogoType,
  PlanetType,
  RendererType,
  TextAlign,
  TextAnchor,
} from "@df/types";
import { getMaterialColor } from "@frontend/Utils/materialColor";

import {
  drawFocusedValues,
  obscuresFocus,
  type FocusArea,
  type FocusLabel,
} from "../planetFocus";
import { avatars } from "../Avatars";
import { engineConsts } from "../EngineConsts";
import { logos } from "../Logos";
import { memes } from "../Memes";
import type { Renderer } from "../Renderer";
import type { GameGLManager } from "../WebGL/GameGLManager";

const { whiteA, barbsA, gold, pendingJunkA } = engineConsts.colors;

/** 能量数字和能量环同一套颜色。自己占领但还没 addJunk 时用琥珀色。 */
function energyMarkColor(planet: Planet, mine: boolean): RGBAVec {
  if (mine && (planet.addJunkTick === 0 || planet.junkOwner !== planet.owner)) {
    return pendingJunkA;
  }
  if (mine) {
    return whiteA;
  }
  return hasOwner(planet) ? getOwnerColorVec(planet) : barbsA;
}
const { maxRadius } = engineConsts.planet;

/**
 * this guy is always going to call things in worldcoords, we'll convert them
 * to CanvasCoords. responsible for rendering planets by calling primitive renderers
 */
export class PlanetRenderManager implements PlanetRenderManagerType {
  renderer: Renderer;

  rendererType = RendererType.PlanetManager;

  HTMLImages: Record<number, HTMLImageElement> = {};
  constructor(gl: GameGLManager) {
    this.renderer = gl.renderer;
    this.loadHTMLImages();
    // this.loadNewHats();
  }

  loadHTMLImages(): void {
    const memeKeys = Object.keys(memes);
    const logoKeys = Object.keys(logos);
    const avatarKeys = Object.keys(avatars);

    {
      //set default image
      const img = new Image();
      img.src = logos[LogoType.DFARES].topLayer[0];

      img.onload = () => {
        this.HTMLImages[0] = img;
      };
    }

    for (let i = 0; i < memeKeys.length; ++i) {
      const memeKey = memeKeys[i];
      const meme = memes[Number(memeKey) as MemeType];
      const num = memeTypeToNum(Number(memeKey) as MemeType);

      const img = new Image();
      img.src = meme.topLayer[0];
      img.onload = () => {
        this.HTMLImages[num] = img;
      };
    }

    for (let i = 0; i < logoKeys.length; ++i) {
      const logoKey = logoKeys[i];
      const logo = logos[Number(logoKey) as LogoType];
      const num = logoTypeToNum(Number(logoKey) as LogoType);

      const img = new Image();
      img.src = logo.topLayer[0];
      img.onload = () => {
        this.HTMLImages[num] = img;
      };
    }

    for (let i = 0; i < avatarKeys.length; ++i) {
      const avatarKey = avatarKeys[i];
      const avatar = avatars[Number(avatarKey) as AvatarType];
      const num = avatarTypeToNum(Number(avatarKey) as AvatarType);
      const img = new Image();
      img.src = avatar.topLayer[0];
      img.onload = () => {
        this.HTMLImages[num] = img;
      };
    }
  }
  // loadNewHats(): void {
  //   const keys = Object.keys(hats);
  //   // for (let i = 0; i < keys.length; ++i) {
  //   //   const key = keys[i];
  //   //   const hat = hats[key as HatType];
  //   //   hat.image &&
  //   //     hat.image().then((img) => {
  //   //       this.newHats[key as HatType] = img;
  //   //     });
  //   // }

  //   for (let i = 0; i < keys.length; ++i) {
  //     const key = keys[i];

  //     const hat = hats[Number(key) as HatType];
  //     if (!hat.legacy) {
  //       const img = new Image();
  //       img.src = hat.topLayer[0];
  //       img.onload = () => {
  //         this.newHats[Number(key) as HatType] = img;
  //       };
  //     }
  //   }
  // }

  queueLocation(
    renderInfo: PlanetRenderInfo,
    now: number,
    highPerfMode: boolean,
    disableEmojis: boolean,
    disableHats: boolean,
  ): void {
    const { context: uiManager, circleRenderer: cR } = this.renderer;
    const planet = renderInfo.planet;
    const renderAtReducedQuality =
      renderInfo.radii.radiusPixels <= 5 && highPerfMode;
    const isHovering =
      uiManager.getHoveringOverPlanet()?.locationId === planet.locationId;
    const isSelected =
      uiManager.getSelectedPlanet()?.locationId === planet.locationId;

    let textAlpha = 255;
    if (renderInfo.radii.radiusPixels < 2 * maxRadius) {
      // text alpha scales a bit faster
      textAlpha *= renderInfo.radii.radiusPixels / (2 * maxRadius);
    }

    const artifacts = uiManager
      .getArtifactsWithIds(planet.heldArtifactIds)
      .filter((a) => !!a) as Artifact[];
    const color = energyMarkColor(planet, uiManager.isOwnedByMe(planet));

    for (const artifact of artifacts) {
      const bomb = artifact.artifactIndex === 1;
      const progress = artifactChargeProgress(
        artifact,
        this.renderer.currentTick,
      );
      if (
        progress === undefined ||
        planet.destroyed ||
        uiManager
          .getStringSetting(Setting.DisabledAnimations)
          ?.split(",")
          .includes(bomb ? "bombCharge" : "cannonCharge")
      )
        continue;
      const center = this.renderer
        .getViewport()
        .worldToCanvasCoords(planet.location.coords);
      const draw = bomb ? drawChargingBomb : drawChargingCannon;
      draw(
        this.renderer.overlay2dRenderer.ctx,
        center,
        renderInfo.radii.radiusPixels,
        now / 1000,
        progress,
        highPerfMode,
      );
    }

    // draw planet body
    this.queuePlanetBody(
      planet,
      planet.location.coords,
      renderInfo.radii.radiusWorld,
    );
    this.queueAsteroids(
      planet,
      planet.location.coords,
      renderInfo.radii.radiusWorld,
    );
    this.queueArtifactsAroundPlanet(
      planet,
      artifacts,
      planet.location.coords,
      renderInfo.radii.radiusWorld,
      now,
      textAlpha,
    );

    this.queueRings(
      planet,
      planet.location.coords,
      renderInfo.radii.radiusWorld,
    );

    // render black domain
    if (planet.destroyed) {
      this.queueBlackDomain(
        planet,
        planet.location.coords,
        renderInfo.radii.radiusWorld,
      );

      return;
    }

    // draw hp bar
    let cA = 1.0; // circle alpha
    if (renderInfo.radii.radiusPixels < 2 * maxRadius) {
      cA *= renderInfo.radii.radiusPixels / (2 * maxRadius);
    }

    if (hasOwner(planet)) {
      color[3] = cA * 120;

      cR.queueCircleWorld(
        planet.location.coords,
        renderInfo.radii.radiusWorld * 1.1,
        color,
        0.5,
      );
      const pct = planet.energy / planet.energyCap;
      color[3] = cA * 255;
      cR.queueCircleWorld(
        planet.location.coords,
        renderInfo.radii.radiusWorld * 1.1,
        color,
        2,
        pct,
      );
    }

    if (!disableHats && planet.canShow) {
      const activatedAvatar = artifacts.find(
        (a) =>
          a.artifactType === ArtifactType.Avatar &&
          a.lastActivated > a.lastDeactivated,
      );

      //MyTodo: change the limit for logoHat & memeHat

      if (activatedAvatar) {
        // artifact image
        this.queueArtifactImage(
          planet.location.coords,
          renderInfo.radii.radiusWorld * 2,
          activatedAvatar,
        );
      } else if (isMeme(planet.hatType)) {
        this.queueMemeImage(
          planet.location.coords,
          renderInfo.radii.radiusWorld * 2,
          planet.hatType as HatType,
          planet.hatLevel as number,
        );
      } else if (isLogo(planet.hatType)) {
        this.queueLogoImage(
          planet.location.coords,
          renderInfo.radii.radiusWorld * 2,
          planet.hatType as number,
          planet.hatLevel as number,
          planet.adminProtect as boolean,
        );
      } else if (isAvatar(planet.hatType)) {
        this.queueAvatarImage(
          planet.location.coords,
          renderInfo.radii.radiusWorld * 2,
          planet.hatType as HatType,
          planet.hatLevel as number,
        );
      } else {
        // normal hat
        this.queueHat(
          planet,
          planet.location.coords,
          renderInfo.radii.radiusWorld,
          planet.hatType,
          planet.hatLevel,
        );
      }
    }

    /* draw text */
    if (!renderAtReducedQuality || isSelected || isHovering) {
      this.queuePlanetEnergyText(
        planet,
        planet.location.coords,
        renderInfo.radii.radiusWorld,
        textAlpha,
      );

      this.queuePlanetSilverText(
        planet,
        planet.location.coords,
        renderInfo.radii.radiusWorld,
        textAlpha,
      );

      this.queuePlanetMaterialsText(
        planet,
        planet.location.coords,
        renderInfo.radii.radiusWorld,
        textAlpha,
      );

      this.queueArtifactIcon(
        planet,
        planet.location.coords,
        renderInfo.radii.radiusWorld,
      );

      if (!disableEmojis) {
        this.drawPlanetMessages(
          renderInfo,
          planet.location.coords,
          renderInfo.radii.radiusWorld,
          isHovering ? 0.2 : textAlpha,
        );
      }
    }

    if (
      isHovering &&
      !isSelected &&
      !planet.frozen &&
      !uiManager.isPickingWormholeTarget()
    ) {
      this.queueRangeRings(planet);
    }

    //render Ice Link
    if (planet.frozen) {
      this.queueBlackDomain(
        planet,
        planet.location.coords,
        renderInfo.radii.radiusWorld,
      );
    }
  }

  private queueArtifactsAroundPlanet(
    planet: Planet,
    artifacts: Artifact[],
    centerW: WorldCoords,
    radiusW: number,
    now: number,
    alpha: number,
  ) {
    const count = artifacts.length;
    if (!count) return;
    const viewport = this.renderer.getViewport();
    const center = viewport.worldToCanvasCoords(centerW);
    const radius = viewport.worldToCanvasDist(radiusW);
    if (radius <= 0) return;

    // Leave the poles clear for material and energy labels. Up to eight
    // artifacts share two arcs and move together as the camera pans.
    const rows = Math.ceil(count / 2);
    const spread = Math.min(1, radius / 36);
    const spacing = (radius * (1.42 + 1.36 * spread)) / rows;
    const size = Math.min(
      72,
      spacing * 0.9,
      radius * 1.25,
      Math.max(12, radius * 0.96),
    );
    const orbit = 1.15 * radius + 0.71 * size;
    const phase = now / 1400 + planet.planetLevel;
    for (let i = 0; i < count; i++) {
      const artifact = artifacts[i];
      const right = i % 2;
      const sideCount = right ? Math.floor(count / 2) : rows;
      const row = Math.floor(i / 2) - (sideCount - 1) / 2;
      const height =
        sideCount === 1 ? -radius * (0.23 + spread * 0.65) : row * spacing;
      const dy = height + size * 0.045 * Math.sin(phase + right * Math.PI);
      const dx = Math.sqrt(orbit * orbit - dy * dy);
      const point = { x: center.x + (right ? dx : -dx), y: center.y + dy };

      if (
        artifact.artifactType !== ArtifactType.Avatar &&
        this.renderer.overlay2dRenderer.drawArtifactAroundPlanet(
          artifact,
          point,
          size,
          alpha,
        )
      )
        continue;

      const position = viewport.canvasToWorldCoords(point);
      const width = size * viewport.scale;
      if (artifact.artifactType === ArtifactType.Avatar) {
        const avatar =
          this.HTMLImages[artifactImageTypeToNum(artifact.imageType)];
        if (avatar)
          this.renderer.overlay2dRenderer.drawHTMLImage(
            avatar,
            position,
            width,
            width,
            radiusW,
            false,
          );
      } else {
        this.renderer.spriteRenderer.queueArtifactWorld(
          artifact,
          position,
          width,
          alpha,
          undefined,
          undefined,
          undefined,
          viewport,
        );
      }
    }
  }

  private drawPlanetMessages(
    renderInfo: PlanetRenderInfo,
    coords: WorldCoords,
    radiusW: number,
    textAlpha: number,
  ) {
    if (!renderInfo.planet.emoji) {
      return;
    }

    // if (!renderInfo.planet.messages) {
    //   return;
    // }

    const { overlay2dRenderer: cM } = this.renderer;

    cM.drawPlanetMessages(coords, radiusW, renderInfo, textAlpha);
  }

  private queueArtifactIcon(
    planet: Planet,
    { x, y }: WorldCoords,
    radius: number,
  ) {
    const { overlay2dRenderer: cM } = this.renderer;

    if (!isLocatable(planet)) {
      return;
    }
    const mineable = planet.planetType === PlanetType.RUINS;

    const iconLoc = { x: x - radius, y: y + radius };

    if (mineable && !planet.hasTriedFindingArtifact) {
      const viewport = this.renderer.getViewport();
      const screenRadius = viewport.worldToCanvasDist(radius);
      const scale = Math.min(1, screenRadius / 20);
      if (screenRadius > 4) {
        cM.drawArtifactIcon(iconLoc, scale);
      }
    }
  }

  private focusAreas = new Map<LocationId, FocusArea>();
  private focusLabels: FocusLabel[] = [];

  private queueValue(
    planet: Planet,
    text: string,
    coords: WorldCoords,
    color: RGBAVec,
    offset = 0,
    align = TextAlign.Center,
    anchor = TextAnchor.Top,
  ) {
    if (!text) return;
    const { textRenderer, context } = this.renderer;
    if (this.focusAreas.size) {
      const area = this.focusAreas.get(planet.locationId);
      const above = anchor === TextAnchor.Bottom;
      if (area) {
        this.focusLabels.push({
          text,
          color: [...color] as RGBAVec,
          x: Math.round(area.x),
          y: Math.round(
            area.y + (above ? -1 : 1) * (area.radius + 16) + offset * 22,
          ),
          hover:
            context.getHoveringOverPlanet()?.locationId === planet.locationId,
        });
        return;
      }
      const pt = this.renderer.getViewport().worldToCanvasCoords(coords);
      const { glyphW, glyphH, scale } = engineConsts.glyphs;
      const height = glyphH / scale;
      const y =
        pt.y + offset * (height + 2) + (above ? -height / 2 : height / 2);
      for (const focus of this.focusAreas.values()) {
        if (obscuresFocus(focus, pt.x, y, (text.length * glyphW) / scale))
          return;
      }
    }
    textRenderer.queueTextWorld(text, coords, color, offset, align, anchor);
  }

  private queuePlanetSilverText(
    planet: Planet,
    center: WorldCoords,
    radius: number,
    alpha: number,
  ) {
    const silver = planet ? Math.ceil(planet.silver) : 0;
    if (planet.silverGrowth > 0 || planet.silver > 0) {
      this.queueValue(
        planet,
        formatNumber(silver),
        { x: center.x, y: center.y + 1.1 * radius + 0.75 },
        [...gold, alpha],
        0,
        TextAlign.Center,
        TextAnchor.Bottom,
      );
    }
  }

  private queuePlanetMaterialsText(
    planet: Planet,
    center: WorldCoords,
    radius: number,
    alpha: number,
  ) {
    if (!planet.materials || planet.materials.length === 0) {
      return;
    }

    let materialOffset = 0;
    for (const material of planet.materials) {
      if (!material || material.materialAmount <= 0) {
        continue;
      }

      const materialColor = getMaterialColor(
        material.materialId as MaterialType,
      );
      // Convert hex color to RGB array
      const r = parseInt(materialColor.slice(1, 3), 16);
      const g = parseInt(materialColor.slice(3, 5), 16);
      const b = parseInt(materialColor.slice(5, 7), 16);

      this.queueValue(
        planet,
        formatNumber(material.materialAmount, 0),
        {
          x: center.x,
          y:
            center.y +
            1.1 * radius +
            (planet.silver > 0 ? 0.75 : 0) +
            materialOffset * 0.5,
        },
        [r, g, b, alpha],
        (planet.silverGrowth > 0 || planet.silver > 0 ? -1 : 0) -
          materialOffset,
        TextAlign.Center,
        TextAnchor.Bottom,
      );
      materialOffset++;
    }
  }

  // calculates energy in that is queued to leave planet
  private getLockedEnergy(planet: Planet): number {
    let lockedEnergy = 0;
    for (const unconfirmedMove of planet.transactions?.getTransactions(
      isUnconfirmedMoveTx,
    ) ?? []) {
      lockedEnergy += unconfirmedMove.intent.forces;
    }

    return lockedEnergy;
  }

  // calculates attack value of mouse-drag action
  private getMouseAtk(): number | undefined {
    const { context } = this.renderer;

    const fromPlanet = context.getMouseDownPlanet();
    const toPlanet = context.getHoveringOverPlanet();

    if (!fromPlanet || !toPlanet) {
      return undefined;
    }

    let effectiveEnergy = fromPlanet.energy;
    for (const unconfirmedMove of fromPlanet.transactions?.getTransactions(
      isUnconfirmedMoveTx,
    ) ?? []) {
      effectiveEnergy -= unconfirmedMove.intent.forces;
    }
    const shipsMoved =
      (context.getForcesSending(fromPlanet.locationId) / 100) * effectiveEnergy;

    const myAtk: number = context.getEnergyArrivingForMove(
      fromPlanet.locationId,
      toPlanet.locationId,
      undefined,
      shipsMoved,
    );

    return myAtk;
  }

  private queueRings(planet: Planet, center: WorldCoords, radius: number) {
    const { ringRenderer } = this.renderer;
    let idx = 0;

    const { defense, range, speed } = engineConsts.colors.belt;

    for (let i = 0; i < planet.upgradeState[0]; i++) {
      ringRenderer.queueRingAtIdx(planet, center, radius, defense, idx++);
    }
    for (let i = 0; i < planet.upgradeState[1]; i++) {
      ringRenderer.queueRingAtIdx(planet, center, radius, range, idx++);
    }
    for (let i = 0; i < planet.upgradeState[2]; i++) {
      ringRenderer.queueRingAtIdx(planet, center, radius, speed, idx++);
    }
  }

  private queuePlanetBody(
    planet: Planet,
    centerW: WorldCoords,
    radiusW: number,
  ) {
    const {
      quasarRenderer: qR,
      planetRenderer: pR,
      spacetimeRipRenderer: sR,
      ruinsRenderer: rR,
      mineRenderer: mR,
    } = this.renderer;

    const { planetType } = planet;

    if (planetType === PlanetType.SILVER_MINE) {
      mR.queueMine(planet, centerW, radiusW);
    } else if (planetType === PlanetType.TRADING_POST) {
      sR.queueRip(planet, centerW, radiusW);
    } else if (planetType === PlanetType.SILVER_BANK) {
      qR.queueQuasar(planet, centerW, radiusW);
    } else if (planetType === PlanetType.RUINS) {
      rR.queueRuins(planet, centerW, radiusW);
    } else {
      pR.queuePlanetBody(planet, centerW, radiusW);
    }
  }

  private queueBlackDomain(
    planet: Planet,
    center: WorldCoords,
    radius: number,
  ) {
    // @ts-expect-error - Remove circleRenderer if not needed later one
    const { blackDomainRenderer: bR, circleRenderer: cR } = this.renderer;

    bR.queueBlackDomain(planet, center, radius);

    // cR.queueCircleWorld(center, radius * 1.2, [255, 192, 203, 160]);
  }

  private queueAsteroids(planet: Planet, center: WorldCoords, radius: number) {
    const { asteroidRenderer: aR } = this.renderer;

    const { bonus } = engineConsts.colors;

    if (planet.bonus[0]) {
      aR.queueAsteroid(planet, center, radius, bonus.energyCap);
    }
    if (planet.bonus[1]) {
      aR.queueAsteroid(planet, center, radius, bonus.energyGro);
    }
    if (planet.bonus[2]) {
      aR.queueAsteroid(planet, center, radius, bonus.range);
    }
    if (planet.bonus[3]) {
      aR.queueAsteroid(planet, center, radius, bonus.speed);
    }
    if (planet.bonus[4]) {
      aR.queueAsteroid(planet, center, radius, bonus.defense);
    }
    if (planet.bonus[5]) {
      aR.queueAsteroid(planet, center, radius, bonus.spaceJunk);
    }
  }

  queueHat(
    planet: Planet,
    center: WorldCoords,
    radius: number,
    hatType: number,
    hatLevel: number,
  ) {
    const { context } = this.renderer;
    const hoveringPlanet = context.getHoveringOverPlanet() !== undefined;
    const myRotation = 0;
    const cosmetic = getPlanetCosmetic(planet);

    //MyTodo: determine the size limit
    hatLevel = Math.min(hatLevel, 3);

    if (hatLevel > 0) {
      const hoverCoords = context.getHoveringOverCoords();

      let bg = cosmetic.bgStr;
      let base = cosmetic.baseStr;
      if (cosmetic.hatType === HatType.SantaHat) {
        bg = "red";
        base = "white";
      }

      const hatScale = 1.65 ** (hatLevel - 1);
      this.renderer.overlay2dRenderer.drawHat(
        hatType as number, // cosmetic.hatType,
        512,
        512,
        center,
        1.2 * radius * hatScale,
        1.2 * radius * hatScale,
        radius,
        myRotation,
        hoveringPlanet,
        bg,
        base,
        hoverCoords,
      );
    }
  }

  queueArtifactImage(center: WorldCoords, radius: number, artifact?: Artifact) {
    if (!artifact) {
      return;
    }
    const { context } = this.renderer;
    const hoveringPlanet = context.getHoveringOverPlanet() !== undefined;
    const hoverCoords = context.getHoveringOverCoords();

    // const avatarType = avatarFromArtifactIdAndImageType(artifact.id,
    // artifact.imageType, false);

    const imageType = artifactImageTypeToNum(artifact.imageType);

    //NOTE: artifact image

    const hatScale = 1;

    this.HTMLImages[imageType] &&
      this.renderer.overlay2dRenderer.drawHTMLImage(
        this.HTMLImages[imageType],
        center,
        // radius === 1 ? 2 : 1.2 * 1.3 ** (artifact.rarity - 1) * radius,
        // radius === 1 ? 2 : 1.2 * 1.3 ** (artifact.rarity - 1) * radius,
        // radius === 1 ? 1.5 : 1.3 ** (artifact.rarity - 1) * radius,
        radius * hatScale,
        radius * hatScale,
        radius * hatScale,
        hoveringPlanet,
        hoverCoords,
      );
  }

  queueMemeImage(
    center: WorldCoords,
    radius: number,
    hatType: HatType,
    hatLevel: number,
  ) {
    if (isMeme(hatType) === false) {
      return;
    }

    // MyTodo: determine the size limit
    hatLevel = Math.min(hatLevel, 1);

    const { context } = this.renderer;
    const hoveringPlanet = context.getHoveringOverPlanet() !== undefined;
    const hoverCoords = context.getHoveringOverCoords();
    const hatScale = 1.65 ** (hatLevel - 1);

    this.HTMLImages[hatType] &&
      this.renderer.overlay2dRenderer.drawHTMLImage(
        this.HTMLImages[hatType],
        center,
        // 1.2 * radius * hatScale,
        // 1.2 * radius * hatScale,
        radius * hatScale,
        radius * hatScale,
        radius,
        hoveringPlanet,
        hoverCoords,
      );
  }

  queueLogoImage(
    center: WorldCoords,
    radius: number,
    hatType: number,
    hatLevel: number,
    ifAdminSet: boolean,
  ) {
    if (isLogo(hatType) === false) {
      return;
    }

    //MyTodo: determine the size limit
    if (ifAdminSet === false) {
      hatLevel = Math.min(hatLevel, 1);
    }

    const { context } = this.renderer;
    const hoveringPlanet = context.getHoveringOverPlanet() !== undefined;
    const hoverCoords = context.getHoveringOverCoords();
    const hatScale = 1.65 ** (hatLevel - 1);

    this.HTMLImages[hatType] &&
      this.renderer.overlay2dRenderer.drawHTMLImage(
        this.HTMLImages[hatType],
        center,
        radius * hatScale,
        radius * hatScale,
        radius,
        hoveringPlanet,
        hoverCoords,
      );
  }

  queueAvatarImage(
    center: WorldCoords,
    radius: number,
    hatType: number,
    hatLevel: number,
  ) {
    if (isAvatar(hatType) === false) {
      return;
    }

    //MyTodo: determine the size limit
    hatLevel = Math.min(hatLevel, 1);

    const { context } = this.renderer;
    const hoveringPlanet = context.getHoveringOverPlanet() !== undefined;
    const hoverCoords = context.getHoveringOverCoords();
    const hatScale = 1.65 ** (hatLevel - 1);

    this.HTMLImages[hatType] &&
      this.renderer.overlay2dRenderer.drawHTMLImage(
        this.HTMLImages[hatType],
        center,
        // 1.2 * radius * hatScale,
        // 1.2 * radius * hatScale,
        radius * hatScale,
        radius * hatScale,
        radius,
        hoveringPlanet,
        hoverCoords,
      );
  }

  private queuePlanetEnergyText(
    planet: Planet,
    center: WorldCoords,
    radius: number,
    alpha: number,
  ) {
    const { context: uiManager } = this.renderer;
    const energy = planet ? Math.ceil(planet.energy) : 0;
    const lockedEnergy = this.getLockedEnergy(planet);

    // construct base energy string
    let energyString = energy <= 0 ? "" : formatNumber(energy);
    if (lockedEnergy > 0) {
      energyString += ` (-${formatNumber(lockedEnergy)})`;
    }

    const color = energyMarkColor(planet, uiManager.isOwnedByMe(planet));
    color[3] = alpha;

    const textLoc: WorldCoords = {
      x: center.x,
      y: center.y - 1.1 * radius - 0.75,
    };

    this.queueValue(planet, energyString, textLoc, color);

    // now display atk string
    const fromPlanet = uiManager.getMouseDownPlanet();
    const toPlanet = uiManager.getHoveringOverPlanet();

    const myAtk = this.getMouseAtk();

    const moveHereInProgress =
      myAtk &&
      fromPlanet?.locationId !== toPlanet?.locationId &&
      toPlanet?.locationId === planet.locationId &&
      !uiManager.getIsChoosingTargetPlanet();

    if (moveHereInProgress && myAtk && toPlanet) {
      let atkString = "";
      if (
        uiManager.isOwnedByMe(planet) ||
        uiManager.inSameGuildRightNow(uiManager.getAccount(), planet.owner) ||
        planet.energy === 0
      ) {
        atkString += ` (+${formatNumber(myAtk)})`;
      } else {
        atkString += ` (-${formatNumber((myAtk * 100) / toPlanet.defense)})`;
      }

      this.queueValue(planet, atkString, textLoc, color, 1);
      // if (planet.spaceJunk !== 0) {
      //   const spaceJunkString = `(+${planet.spaceJunk} junk)`;
      //   tR.queueTextWorld(
      //     spaceJunkString,
      //     { x: center.x, y: center.y - 1.1 * radius - 0.75 },
      //     color,
      //     2
      //   );
      // }
    }
  }

  /**
   * Renders rings around planet that show how far sending the given percentage of this planet's
   * energy would be able to travel.
   */
  drawRangeAtPercent(
    planet: LocatablePlanet,
    pct: number,
    rangeMultiplier = 1,
  ) {
    const { circleRenderer: cR, textRenderer: tR } = this.renderer;
    const range = getRange(planet, pct, rangeMultiplier);
    const {
      range: { dash },
    } = engineConsts.colors;
    cR.queueCircleWorld(
      planet.location.coords,
      range,
      [...dash, 255],
      1,
      1,
      true,
    );
    tR.queueTextWorld(
      `${pct}%`,
      { x: planet.location.coords.x, y: planet.location.coords.y + range },
      [...dash, 255],
    );
  }

  /**
   * Renders three rings around the planet that show the player how far this planet can attack.
   */
  queueRangeRings(planet: LocatablePlanet, wormhole?: WormholeRangePreview) {
    const { circleRenderer: cR, context, textRenderer: tR } = this.renderer;
    const {
      range: { energy },
    } = engineConsts.colors;
    const { x, y } = planet.location.coords;
    const sendingArtifact = this.renderer.context.getArtifactSending(
      planet.locationId,
    );
    const sendingSpaceShip = isSpaceShip(sendingArtifact?.artifactType);

    if (sendingSpaceShip && !wormhole) {
      return;
    }

    const abandoning = !wormhole && context.isAbandoning();
    const rangeMultiplier = wormhole?.rangeMultiplier ?? 1;
    if (!abandoning) {
      this.drawRangeAtPercent(planet, 100, rangeMultiplier);
      this.drawRangeAtPercent(planet, 50, rangeMultiplier);
      this.drawRangeAtPercent(planet, 25, rangeMultiplier);
    }

    if (planet.owner === EMPTY_ADDRESS) {
      return;
    }

    const forces =
      wormhole?.forces ??
      (context.getForcesSending(planet.locationId) / 100) * planet.energy;
    const scaledForces = (forces * 100) / planet.energyCap;
    const range = getRange(
      planet,
      scaledForces,
      abandoning
        ? context.getAbandonRangeChangePercent() / 100
        : rangeMultiplier,
    );

    if (range > 1) {
      cR.queueCircleWorld({ x, y }, range, [...energy, 255], 1, 1, true);

      tR.queueTextWorld(
        `${formatNumber(forces)}`,
        { x, y: y + range },
        [...energy, 255],
        0,
        TextAlign.Center,
        TextAnchor.Bottom,
      );
    }

    // so that it draws below the planets
    cR.flush();
  }

  queuePlanets(
    cachedPlanets: Map<LocationId, PlanetRenderInfo>,
    now: number,
    highPerfMode: boolean,
    disableEmojis: boolean,
    disableHats: boolean,
  ): void {
    this.focusAreas.clear();
    this.focusLabels.length = 0;
    const { context } = this.renderer;
    for (const planet of [
      context.getSelectedPlanet(),
      context.getHoveringOverPlanet(),
    ]) {
      if (!planet || this.focusAreas.has(planet.locationId)) continue;
      const info = cachedPlanets.get(planet.locationId);
      if (!info) continue;
      const center = this.renderer
        .getViewport()
        .worldToCanvasCoords(info.planet.location.coords);
      const rows =
        (planet.materials?.filter((m) => m && m.materialAmount > 0).length ??
          0) + Number(planet.silverGrowth > 0 || planet.silver > 0);
      this.focusAreas.set(planet.locationId, {
        ...center,
        radius: Math.max(10, info.radii.radiusPixels * 1.1),
        rows,
      });
    }
    for (const entry of cachedPlanets.entries()) {
      this.queueLocation(
        entry[1],
        now,
        highPerfMode,
        disableEmojis,
        disableHats,
      );
    }
    drawFocusedValues(this.renderer.overlay2dRenderer.ctx, this.focusLabels);
  }

  flush() {
    const {
      planetRenderer,
      asteroidRenderer,
      beltRenderer,
      mineRenderer,
      quasarRenderer,
      spacetimeRipRenderer,
      ruinsRenderer,
      ringRenderer,
      blackDomainRenderer,
      glManager: { gl },
    } = this.renderer;

    // we use depth testing here because it's super speedy for GPU sorting
    gl.enable(gl.DEPTH_TEST);
    planetRenderer.flush();
    asteroidRenderer.flush();
    beltRenderer.flush();
    mineRenderer.flush();
    spacetimeRipRenderer.flush();
    ruinsRenderer.flush();
    ringRenderer.flush();
    gl.disable(gl.DEPTH_TEST);

    quasarRenderer.flush();
    blackDomainRenderer.flush();
  }
}
