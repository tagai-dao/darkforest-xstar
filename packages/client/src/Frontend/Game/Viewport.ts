import { isLocatable } from "@df/gamelogic";
import type {
  CanvasCoords,
  Chunk,
  DiagnosticUpdater,
  Planet,
  WorldCoords,
} from "@df/types";
import autoBind from "auto-bind";

import type { GameUIManager } from "../../Backend/GameLogic/GameUIManager";
import { distL2, vectorLength } from "../../Backend/Utils/Coordinates";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";

export const getDefaultScroll = (): number => {
  const isFirefox = navigator.userAgent.indexOf("Firefox") > 0;
  return isFirefox ? 1.005 : 1.0006;
};

type ViewportData = {
  widthInWorldUnits: number;
  centerWorldCoords: WorldCoords;
};

function isViewportData(value: unknown): value is ViewportData {
  if (!value || typeof value !== "object") {
    return false;
  }
  const data = value as ViewportData;
  return (
    typeof data.widthInWorldUnits === "number" &&
    Number.isFinite(data.widthInWorldUnits) &&
    typeof data.centerWorldCoords?.x === "number" &&
    typeof data.centerWorldCoords?.y === "number" &&
    Number.isFinite(data.centerWorldCoords.x) &&
    Number.isFinite(data.centerWorldCoords.y)
  );
}

// 有上次的镜头就接着用。没有记录时，家不在原点就回到家。
export function chooseInitialView(
  stored: ViewportData | undefined,
  home: WorldCoords | undefined,
): "stored" | "home" | "planet" {
  if (stored) {
    return "stored";
  }
  if (home && (home.x !== 0 || home.y !== 0)) {
    return "home";
  }
  return "planet";
}

// multiplied by init velocity, since mousemove won't always happen at the same rate as rAF
const BASE_VEL = 1;
// if vel gets below this, kill it
const VEL_THRESHOLD = 0.05;

class Viewport {
  // The sole listener for events from Canvas
  // Handles panning and zooming
  // Handles reports of user interaction in canvas coords, transforms these events to world coords and filters when necessary,
  // and sends events up to GameUIManager

  static instance: Viewport | undefined;

  // the following two fields represent the position of the vieport in the world
  centerWorldCoords: WorldCoords;
  widthInWorldUnits: number;
  heightInWorldUnits: number;

  viewportWidth: number; // pixels
  viewportHeight: number; // pixels

  cinematic = false;
  isPanning = false;
  mouseLastCoords: CanvasCoords | undefined;
  canvas: HTMLCanvasElement;

  isFirefox: boolean;

  gameUIManager: GameUIManager;

  mousedownCoords: CanvasCoords | undefined = undefined;

  // for momentum stuff
  velocity: WorldCoords | undefined = undefined;
  momentum = false;
  mouseSensitivity: number;
  intervalId: ReturnType<typeof setTimeout>;
  frameRequestId: number;

  diagnosticUpdater?: DiagnosticUpdater;

  scale: number;
  private isSending = false;
  private chainTravel = 0;
  private lastGearAt = -Infinity;

  private constructor(
    gameUIManager: GameUIManager,
    centerWorldCoords: WorldCoords,
    widthInWorldUnits: number,
    viewportWidth: number,
    viewportHeight: number,
    canvas: HTMLCanvasElement,
  ) {
    this.gameUIManager = gameUIManager;

    // each of these is measured relative to the world coordinate system
    this.centerWorldCoords = centerWorldCoords;
    this.widthInWorldUnits = widthInWorldUnits;
    this.heightInWorldUnits =
      (widthInWorldUnits * viewportHeight) / viewportWidth;
    // while all of the above are in the world coordinate system, the below are in the page coordinate system
    this.viewportWidth = viewportWidth; // width / height
    this.viewportHeight = viewportHeight;

    // 这里必须是画布像素，不能放世界坐标。
    // 出生点在 80000 一带时，下一帧的缩放会把这个数当成鼠标像素，镜头会被甩出已挖的块，画面就是一片黑。
    this.mouseLastCoords = {
      x: viewportWidth / 2,
      y: viewportHeight / 2,
    };
    this.canvas = canvas;

    const scroll = localStorage.getItem("scrollSpeed");
    if (scroll) {
      this.mouseSensitivity = parseFloat(scroll);
    } else {
      this.mouseSensitivity = getDefaultScroll();
    }

    this.isPanning = false;
    autoBind(this);

    this.setWorldWidth(this.widthInWorldUnits);
  }

  public setDiagnosticUpdater(diagnosticUpdater: DiagnosticUpdater) {
    this.diagnosticUpdater = diagnosticUpdater;
  }

  onSendInit() {
    this.isSending = true;
  }

  onSendComplete() {
    this.isSending = false;
  }

  get minWorldWidth(): number {
    // TODO: Figure out a better way to set this based on viewport
    return 2;
  }

  get maxWorldWidth(): number {
    // The outer world circle fits the shorter side, regardless of orientation.
    const diameter = 2 * this.gameUIManager.getWorldRadius();
    return (
      (diameter * this.viewportWidth) /
      Math.min(this.viewportWidth, this.viewportHeight)
    );
  }

  public getViewportPosition() {
    return { ...this.centerWorldCoords };
  }

  public getBottomBound() {
    return this.centerWorldCoords.y - this.heightInWorldUnits / 2;
  }

  public getLeftBound() {
    return this.centerWorldCoords.x - this.widthInWorldUnits / 2;
  }

  public getTopBound() {
    return this.centerWorldCoords.y + this.heightInWorldUnits / 2;
  }

  public getRightBound() {
    return this.centerWorldCoords.x + this.widthInWorldUnits / 2;
  }

  public getViewportWorldWidth() {
    return this.widthInWorldUnits;
  }

  public getViewportWorldHeight() {
    return this.heightInWorldUnits;
  }

  public setMouseSensitivty(mouseSensitivity: number) {
    this.mouseSensitivity = 1 + mouseSensitivity;
    localStorage.setItem("scrollSpeed", this.mouseSensitivity.toString());
  }

  static getInstance(): Viewport {
    if (!Viewport.instance) {
      throw new Error("Attempted to get Viewport object before initialized");
    }

    return Viewport.instance;
  }

  static destroyInstance(): void {
    const uiEmitter = UIEmitter.getInstance();
    const viewport = Viewport.instance;

    if (viewport) {
      // 回到主页时立刻记下，不等 5 秒那次。
      viewport.setStorage();
      uiEmitter
        .removeListener(UIEmitterEvent.CanvasMouseDown, viewport.onMouseDown)
        .removeListener(UIEmitterEvent.CanvasMouseMove, viewport.onMouseMove)
        .removeListener(UIEmitterEvent.CanvasMouseUp, viewport.onMouseUp)
        .removeListener(UIEmitterEvent.CanvasMouseOut, viewport.onMouseOut)
        .removeListener(UIEmitterEvent.CanvasScroll, viewport.onScroll)
        .removeListener(UIEmitterEvent.WindowResize, viewport.onWindowResize)
        .removeListener(UIEmitterEvent.CenterPlanet, viewport.centerPlanet)
        .removeListener(UIEmitterEvent.ZoomIn, viewport.zoomIn)
        .removeListener(UIEmitterEvent.ZoomOut, viewport.zoomOut)
        .removeListener(UIEmitterEvent.MoveUp, viewport.moveUp)
        .removeListener(UIEmitterEvent.MoveDown, viewport.moveDown)
        .removeListener(UIEmitterEvent.MoveLeft, viewport.moveLeft)
        .removeListener(UIEmitterEvent.MoveRight, viewport.moveRight)
        .removeAllListeners(UIEmitterEvent.SendInitiated)
        .removeAllListeners(UIEmitterEvent.SendCancelled)
        .removeAllListeners(UIEmitterEvent.SendCompleted)
        .removeAllListeners(UIEmitterEvent.WindowResize);
      clearInterval(viewport.intervalId);
      window.cancelAnimationFrame(viewport.frameRequestId);
    }
    Viewport.instance = undefined;
  }

  static initialize(
    gameUIManager: GameUIManager,
    widthInWorldUnits: number,
    canvas: HTMLCanvasElement,
  ): Viewport {
    const uiEmitter = UIEmitter.getInstance();

    const homeCoords = gameUIManager.getHomeCoords() ?? { x: 0, y: 0 };

    const viewport = new Viewport(
      gameUIManager,
      homeCoords,
      widthInWorldUnits,
      canvas.width,
      canvas.height,
      canvas,
    );

    viewport.setDiagnosticUpdater(gameUIManager);

    const stored = viewport.getStorage();
    const initialView = chooseInitialView(stored, homeCoords);
    if (initialView === "stored" && stored) {
      viewport.setData(stored);
    } else if (initialView === "home") {
      viewport.focus(homeCoords, 96);
    } else {
      viewport.zoomPlanet(gameUIManager.getHomePlanet());
    }

    uiEmitter
      .on(UIEmitterEvent.CanvasMouseDown, viewport.onMouseDown)
      .on(UIEmitterEvent.CanvasMouseMove, viewport.onMouseMove)
      .on(UIEmitterEvent.CanvasMouseUp, viewport.onMouseUp)
      .on(UIEmitterEvent.CanvasMouseOut, viewport.onMouseOut)
      .on(UIEmitterEvent.CanvasScroll, viewport.onScroll)
      .on(UIEmitterEvent.WindowResize, viewport.onWindowResize)
      .on(UIEmitterEvent.CenterPlanet, viewport.centerPlanet)
      .on(UIEmitterEvent.ZoomIn, viewport.zoomIn)
      .on(UIEmitterEvent.ZoomOut, viewport.zoomOut)
      .on(UIEmitterEvent.MoveUp, viewport.moveUp)
      .on(UIEmitterEvent.MoveDown, viewport.moveDown)
      .on(UIEmitterEvent.MoveLeft, viewport.moveLeft)
      .on(UIEmitterEvent.MoveRight, viewport.moveRight)
      .on(UIEmitterEvent.SendInitiated, viewport.onSendInit)
      .on(UIEmitterEvent.SendCancelled, viewport.onSendComplete)
      .on(UIEmitterEvent.SendCompleted, viewport.onSendComplete);

    viewport.intervalId = setInterval(viewport.setStorage, 5000);
    Viewport.instance = viewport;

    return viewport;
  }

  private getStorageKey(): string {
    const acc = this.gameUIManager.getAccount();
    const addr = this.gameUIManager.getContractAddress();
    return `${addr}-${acc}-viewport`;
  }

  // returns this viewport's ViewportData, which will let us initialize it at the same zoom / pos
  getStorage(): ViewportData | undefined {
    const key = this.getStorageKey();
    const stored = localStorage.getItem(key);
    if (!stored) {
      return undefined;
    }
    try {
      const parsed: unknown = JSON.parse(stored);
      return isViewportData(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  }

  // stores this viewport's ViewportData into storage
  setStorage() {
    if (this.cinematic) return;
    const key = this.getStorageKey();
    const data: ViewportData = {
      widthInWorldUnits: this.widthInWorldUnits,
      centerWorldCoords: this.centerWorldCoords,
    };
    localStorage.setItem(key, JSON.stringify(data));
  }

  // set this viewport's zoom and pos to the given ViewportData
  setData(data: ViewportData) {
    if (typeof data.widthInWorldUnits === "number") {
      this.setWorldWidth(data.widthInWorldUnits);
    }
    if (
      typeof data.centerWorldCoords?.x === "number" &&
      typeof data.centerWorldCoords?.y === "number"
    ) {
      this.centerCoords(data.centerWorldCoords);
    }
  }

  centerPlanet(planet: Planet | undefined): void {
    if (planet && isLocatable(planet)) {
      this.centerCoords(planet.location.coords);
    }
  }

  // Frames a planet by measuring the shorter side in planet radii.
  zoomPlanet(planet?: Planet, radii?: number): void {
    if (!planet || !isLocatable(planet)) {
      return;
    }
    if (radii !== undefined) {
      const radius = this.gameUIManager.getRadiusOfPlanetLevel(
        planet.planetLevel,
      );
      const shortSide = Math.min(this.viewportWidth, this.viewportHeight);
      this.setWorldWidth((radii * radius * this.viewportWidth) / shortSide);
    }
    this.centerPlanet(planet);
  }

  centerCoords(coords: WorldCoords): void {
    if (typeof coords.x !== "number" || typeof coords.y !== "number") {
      throw new Error("please pass in an object that looks like {x: 0, y: 0}");
    }
    // Ease the camera back towards the origin over the last half of zoom-out.
    // At the limit, even an off-centre wheel event must show the whole world.
    const maxWidth = this.maxWorldWidth;
    if (this.widthInWorldUnits >= maxWidth) {
      this.centerWorldCoords = { x: 0, y: 0 };
      return;
    }
    if (this.widthInWorldUnits > maxWidth / 2) {
      const limit =
        2 *
        this.gameUIManager.getWorldRadius() *
        (1 - this.widthInWorldUnits / maxWidth);
      const distance = Math.hypot(coords.x, coords.y);
      if (distance > limit) {
        this.centerWorldCoords = {
          x: (coords.x * limit) / distance,
          y: (coords.y * limit) / distance,
        };
        return;
      }
    }
    this.centerWorldCoords = { ...coords };
  }

  centerChunk(chunk: Chunk): void {
    const { bottomLeft, sideLength } = chunk.chunkFootprint;
    this.centerCoords({
      x: bottomLeft.x + sideLength / 2,
      y: bottomLeft.y + sideLength / 2,
    });
  }

  zoomIn(): void {
    this.onScroll(-600, true);
  }

  zoomOut(): void {
    this.onScroll(600, true);
  }

  private pan(dx: number, dy: number) {
    if (this.cinematic) return;
    this.centerCoords({
      x: this.centerWorldCoords.x + dx,
      y: this.centerWorldCoords.y + dy,
    });
  }

  moveUp(): void {
    this.pan(0, this.heightInWorldUnits * 0.005);
  }

  moveDown(): void {
    this.pan(0, -this.heightInWorldUnits * 0.005);
  }

  moveLeft(): void {
    this.pan(-this.widthInWorldUnits * 0.005, 0);
  }

  moveRight(): void {
    this.pan(this.widthInWorldUnits * 0.005, 0);
  }

  // Event handlers
  onMouseDown(canvasCoords: CanvasCoords) {
    if (this.isSending) {
      return;
    }

    this.mousedownCoords = canvasCoords;
    this.chainTravel = 0;
    this.lastGearAt = -Infinity;

    const uiManager = this.gameUIManager;
    const uiEmitter = UIEmitter.getInstance();

    const worldCoords = this.canvasToWorldCoords(canvasCoords);
    if (
      uiManager.isPickingWormholeTarget() ||
      !uiManager.isOverOwnPlanet(worldCoords)
    ) {
      this.isPanning = true;
    }
    uiEmitter.emit(UIEmitterEvent.WorldMouseDown, worldCoords);
    this.mouseLastCoords = canvasCoords;

    this.momentum = false;
    this.velocity = undefined;
  }

  onMouseMove(canvasCoords: CanvasCoords) {
    const uiEmitter = UIEmitter.getInstance();

    const ui = this.gameUIManager;
    const origin = ui.getMouseDownPlanet();
    const launching = ui.canLaunchFrom(origin);
    // 从自己的星球拖出去时要画攻击线，不能把这次移动当成平移地图。
    if (this.isPanning && this.mouseLastCoords && !launching) {
      // if panning, don't need to emit mouse move event
      const dx = this.scale * (this.mouseLastCoords.x - canvasCoords.x);
      const dy = -this.scale * (this.mouseLastCoords.y - canvasCoords.y);

      this.velocity = { x: dx * BASE_VEL, y: dy * BASE_VEL };

      this.pan(dx, dy);
    } else {
      const worldCoords = this.canvasToWorldCoords(canvasCoords);
      uiEmitter.emit(UIEmitterEvent.WorldMouseMove, worldCoords);

      if (
        launching &&
        origin &&
        this.mousedownCoords &&
        !this.cinematic &&
        !ui.getIsChoosingTargetPlanet() &&
        !ui.isPickingWormholeTarget() &&
        !ui.isAbandoning() &&
        distL2(canvasCoords, this.mousedownCoords) >= 3 ** 2
      ) {
        const tip = ui.getHoveringOverCoords();
        const from = origin.location.coords;
        if (tip && (tip.x !== from.x || tip.y !== from.y)) {
          this.soundLaunchLine(canvasCoords);
        }
      }
    }
    this.mouseLastCoords = canvasCoords;
  }

  // One link per 16 CSS pixels of pointer travel, independent of zoom and target snapping.
  private soundLaunchLine(pointer: CanvasCoords) {
    if (!this.mouseLastCoords) return;
    const distance = Math.sqrt(distL2(pointer, this.mouseLastCoords));
    if (!distance) return;
    const now = performance.now();
    const elapsed = now - this.lastGearAt;
    this.chainTravel += distance;
    if (
      this.lastGearAt !== -Infinity &&
      (elapsed < 32 || this.chainTravel < 16)
    )
      return;

    // Discard excess whole links after fast sweeps. Never queue clicks after a stop.
    const speed =
      elapsed > 180 ? distance / 0.032 : (this.chainTravel * 1000) / elapsed;
    this.gameUIManager.playGearSound(speed);
    this.chainTravel = elapsed > 180 ? 0 : this.chainTravel % 16;
    this.lastGearAt = now;
  }

  onMouseUp(canvasCoords: CanvasCoords) {
    const uiEmitter = UIEmitter.getInstance();

    const worldCoords = this.canvasToWorldCoords(canvasCoords);
    if (
      this.mousedownCoords &&
      distL2(canvasCoords, this.mousedownCoords) < 3
    ) {
      uiEmitter.emit(UIEmitterEvent.WorldMouseClick, worldCoords);
    }

    this.mousedownCoords = undefined;
    uiEmitter.emit(UIEmitterEvent.WorldMouseUp, worldCoords);
    this.isPanning = false;

    this.momentum = true;
    this.mouseLastCoords = canvasCoords;

    if (this.velocity && vectorLength(this.velocity) < VEL_THRESHOLD) {
      this.velocity = undefined;
      this.momentum = false;
    }
  }

  onMouseOut() {
    const uiEmitter = UIEmitter.getInstance();

    uiEmitter.emit(UIEmitterEvent.WorldMouseOut);
    this.mousedownCoords = undefined;
    this.isPanning = false;
    this.mouseLastCoords = undefined;
  }

  onScroll(deltaY: number, forceZoom = false) {
    if (this.cinematic) return;
    if (!this.mouseLastCoords && !forceZoom) return;
    const width = this.clampWorldWidth(
      this.widthInWorldUnits * this.mouseSensitivity ** deltaY,
    );
    if (!Number.isFinite(width) || width === this.widthInWorldUnits) return;

    // Anchor the cursor using the actual clamped scale, even for large wheel steps.
    const cursor = this.mouseLastCoords;
    if (cursor) {
      const shift = this.scale - width / this.viewportWidth;
      this.centerWorldCoords = {
        x:
          this.centerWorldCoords.x +
          (cursor.x - this.viewportWidth / 2) * shift,
        y:
          this.centerWorldCoords.y -
          (cursor.y - this.viewportHeight / 2) * shift,
      };
    }
    this.setWorldWidth(width);
  }

  onWindowResize() {
    if (!this.canvas.width || !this.canvas.height) return;
    const overview = this.widthInWorldUnits >= this.maxWorldWidth;
    this.viewportHeight = this.canvas.height;
    this.viewportWidth = this.canvas.width;
    this.setWorldWidth(overview ? this.maxWorldWidth : this.widthInWorldUnits);
  }

  // Camera utility functions
  canvasToWorldCoords(canvasCoords: CanvasCoords): WorldCoords {
    const worldX = this.canvasToWorldX(canvasCoords.x);
    const worldY = this.canvasToWorldY(canvasCoords.y);
    return { x: worldX, y: worldY };
  }

  worldToCanvasCoords(worldCoords: WorldCoords): CanvasCoords {
    const canvasX = this.worldToCanvasX(worldCoords.x);
    const canvasY = this.worldToCanvasY(worldCoords.y);
    return { x: canvasX, y: canvasY };
  }

  public worldToCanvasDist(d: number): number {
    return d / this.scale;
  }

  public canvasToWorldDist(d: number): number {
    return d * this.scale;
  }

  private worldToCanvasX(x: number): number {
    return (x - this.centerWorldCoords.x) / this.scale + this.viewportWidth / 2;
  }

  private canvasToWorldX(x: number): number {
    return (x - this.viewportWidth / 2) * this.scale + this.centerWorldCoords.x;
  }

  private worldToCanvasY(y: number): number {
    return (
      (-1 * (y - this.centerWorldCoords.y)) / this.scale +
      this.viewportHeight / 2
    );
  }

  private canvasToWorldY(y: number): number {
    return (
      -1 * (y - this.viewportHeight / 2) * this.scale + this.centerWorldCoords.y
    );
  }

  public isInOrAroundViewport(coords: WorldCoords): boolean {
    if (
      Math.abs(coords.x - this.centerWorldCoords.x) >
      0.6 * this.widthInWorldUnits
    ) {
      return false;
    }
    if (
      Math.abs(coords.y - this.centerWorldCoords.y) >
      0.6 * this.heightInWorldUnits
    ) {
      return false;
    }
    return true;
  }

  public isInViewport(coords: WorldCoords) {
    return (
      coords.x >= this.centerWorldCoords.x - this.widthInWorldUnits / 2 &&
      coords.x <= this.centerWorldCoords.x + this.widthInWorldUnits / 2 &&
      coords.y >= this.centerWorldCoords.y - this.heightInWorldUnits / 2 &&
      coords.y <= this.centerWorldCoords.y + this.heightInWorldUnits / 2
    );
  }

  public intersectsViewport(chunk: Chunk): boolean {
    const chunkLeft = chunk.chunkFootprint.bottomLeft.x;
    const chunkRight = chunkLeft + chunk.chunkFootprint.sideLength;
    const chunkBottom = chunk.chunkFootprint.bottomLeft.y;
    const chunkTop = chunkBottom + chunk.chunkFootprint.sideLength;

    const viewportLeft = this.centerWorldCoords.x - this.widthInWorldUnits / 2;
    const viewportRight = this.centerWorldCoords.x + this.widthInWorldUnits / 2;
    const viewportBottom =
      this.centerWorldCoords.y - this.heightInWorldUnits / 2;
    const viewportTop = this.centerWorldCoords.y + this.heightInWorldUnits / 2;
    if (
      chunkLeft > viewportRight ||
      chunkRight < viewportLeft ||
      chunkBottom > viewportTop ||
      chunkTop < viewportBottom
    ) {
      return false;
    }
    return true;
  }

  public focus(coords: WorldCoords, width?: number): void {
    if (width !== undefined) {
      this.setWorldWidth(width);
    }
    this.centerCoords(coords);
  }

  private clampWorldWidth(width: number): number {
    return Math.min(this.maxWorldWidth, Math.max(this.minWorldWidth, width));
  }

  private setWorldWidth(width: number): void {
    if (!Number.isFinite(width)) return;
    this.widthInWorldUnits = this.clampWorldWidth(width);
    this.scale = this.widthInWorldUnits / this.viewportWidth;
    this.heightInWorldUnits = this.scale * this.viewportHeight;
    this.centerCoords(this.centerWorldCoords);
    this.updateDiagnostics();
  }

  public setWorldHeight(height: number): void {
    this.setWorldWidth((height * this.viewportWidth) / this.viewportHeight);
  }

  private updateDiagnostics() {
    this.diagnosticUpdater?.updateDiagnostics(
      (d) => (d.width = Math.floor(this.widthInWorldUnits)),
    );
    this.diagnosticUpdater?.updateDiagnostics(
      (d) => (d.height = Math.floor(this.heightInWorldUnits)),
    );
  }
}

export default Viewport;
