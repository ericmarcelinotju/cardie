import {
  DEFAULT_CARD_SIZE,
  type BoardCardView,
  type CardSize,
  type DeckView,
  type TableView,
  type Zone,
} from '@tabletop/engine';
import {
  Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  MOUSE,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CardImages } from '../../../shared/card-images';
import { zoneAccepts } from '../zone-hints';
import { CORNER_RADIUS_CM, roundedCardGeometry } from './card-shape';
import { roundedPlane } from './rounded-rect';
import { cardTexture, labelTexture } from './card-texture';

/** A poker card (6.3 cm wide) is one scene unit wide. */
const UNITS_PER_CM = 1 / DEFAULT_CARD_SIZE.width;
const CORNER_RADIUS = CORNER_RADIUS_CM * UNITS_PER_CM;
/** Space around the largest card in each grid cell, for the zone label and some breathing room. */
const CELL_MARGIN = { w: 0.6, d: 0.8 };
const CARD_THICKNESS = 0.012;
const DROP_HEIGHT = 1.2;
const DECK_COLUMN = 1.2; // decks sit this many cells left of the board
const DROP_SPEED = 0.15;
const CLICK_TOLERANCE_PX = 6;
const CASCADE_STEP = { faceUp: 0.32, faceDown: 0.14 };
const CASCADE_EXTRA_ROWS = 3; // room below the board for cascading piles to grow into
const SELECTED_LIFT = 0.08;
const FIT_MARGIN = 1.06;
const GLIDE_FRAMES = 15; // about the panels' 0.25 s slide at 60 fps
const TABLE_BORDER = 0.15;
const TABLE_RADIUS = 0.4;
const ZONE_RADIUS = 0.12;
const COLORS = {
  table: 0xffffff,
  tableBorder: 0x3a3a3a,
  zone: 0xf2f2f2,
  zoneOutline: 0xb5b5b5,
  zoneAccepts: 0xfff2c2,
  cardEdge: 0xcfcfcf,
  selected: 0xffe08a,
  background: 0x15121c,
};

export type Selection = { from: 'hand'; cardIds: string[] } | { from: 'board'; cardId: string; zoneId: string };

export interface SceneHandlers {
  onZoneClick(zoneId: string): void;
  onCardClick(cardId: string, zoneId: string): void;
}

type Pickable = Object3D & { userData: { zoneId?: string; cardId?: string } };

export class TableScene {
  private readonly renderer = new WebGLRenderer({ antialias: true });
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(45, 1, 0.1, 100);
  private readonly controls: OrbitControls;
  private readonly content = new Group();
  /** Shared by every card of the same size; never disposed while the scene lives. */
  private readonly cardGeometries = new Map<string, BufferGeometry>();
  private readonly seenCards = new Set<string>();
  private pickables: Pickable[] = [];
  private fittedLayout = '';
  private lastFit: { zones: Zone[]; grid: Grid } | null = null;
  private pointerDown = new Vector2();
  /** Pixels on the right covered by the side panel; the board is framed in the space left of it. */
  private coveredRight = 0;
  private cameraGlide: { from: Vector3; to: Vector3; frame: number } | null = null;
  private readonly resizeObserver: ResizeObserver;

  constructor(
    private readonly container: HTMLElement,
    private readonly handlers: SceneHandlers,
    private readonly images: CardImages,
  ) {
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.append(this.renderer.domElement);
    this.scene.background = new Color(COLORS.background);
    this.scene.add(this.content);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    // Top-down view: dragging pans the table, the wheel zooms; no tilting.
    this.controls.enableRotate = false;
    this.controls.screenSpacePanning = false;
    this.controls.mouseButtons.LEFT = MOUSE.PAN;
    this.controls.touches.ONE = TOUCH.PAN;
    this.renderer.domElement.addEventListener('pointerdown', (e) => this.pointerDown.set(e.clientX, e.clientY));
    this.renderer.domElement.addEventListener('pointerup', (e) => this.handleClick(e));
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  update(view: TableView, selection: Selection | null): void {
    this.clearContent();
    const board = view.board;
    const zones = board?.layout.zones ?? [];
    const grid = gridOf(zones, largestCard(view));
    this.addTable(grid);
    const isHost = view.players.some((p) => p.id === view.you && p.isHost);
    const moving = movingCards(view, selection);
    for (const zone of zones) {
      const sourceZone = selection?.from === 'board' && selection.zoneId === zone.id;
      const accepts =
        moving[0] !== undefined && board !== null && !sourceZone && zoneAccepts(zone, board, moving[0], isHost);
      this.addZone(zone, grid, accepts, board?.cards[zone.id] ?? [], new Set(moving.map((card) => card.id)));
    }
    view.decks.forEach((deck, index) => this.addDeck(deck, index, grid));
    this.fitCamera(zones, grid);
  }

  /** Called when a panel slides over the right of the table, so the board is framed beside it. */
  setCoveredRight(pixels: number): void {
    if (pixels === this.coveredRight) return;
    this.coveredRight = pixels;
    if (this.lastFit) this.fitCamera(this.lastFit.zones, this.lastFit.grid, true);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.clearContent();
    this.cardGeometries.forEach((geometry) => geometry.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private addTable(grid: Grid): void {
    const { width, depth } = tableSize(grid);
    const flat = (w: number, d: number, radius: number, color: number, y: number) => {
      const plane = new Mesh(roundedPlane(w, d, radius), new MeshBasicMaterial({ color }));
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(-(DECK_COLUMN * grid.cellW) / 2, y, 0);
      return plane;
    };
    this.content.add(
      // The border's corners curve around the table's, so it keeps the same width all round.
      flat(width + TABLE_BORDER * 2, depth + TABLE_BORDER * 2, TABLE_RADIUS + TABLE_BORDER, COLORS.tableBorder, -0.02),
      flat(width, depth, TABLE_RADIUS, COLORS.table, -0.01),
    );
  }

  private addZone(zone: Zone, grid: Grid, accepts: boolean, cards: BoardCardView[], selected: Set<string>): void {
    const { x, z } = grid.position(zone.col, zone.row);
    const mat = new Mesh(
      roundedPlane(grid.cellW - 0.2, grid.cellD - 0.5, ZONE_RADIUS),
      new MeshBasicMaterial({ color: accepts ? COLORS.zoneAccepts : COLORS.zone }),
    );
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(x, 0, z);
    mat.userData = { zoneId: zone.id };
    const outline = new LineSegments(
      new EdgesGeometry(mat.geometry),
      new LineBasicMaterial({ color: COLORS.zoneOutline }),
    );
    outline.rotation.x = -Math.PI / 2;
    outline.position.set(x, 0.001, z);
    this.content.add(outline);
    this.content.add(mat, this.label([zone.name, zoneRules(zone)], x, z - grid.cellD / 2 + 0.12, accepts));
    this.pickables.push(mat);
    const offsets = cardOffsets(zone, cards, grid);
    cards.forEach((card, index) => {
      const offset = offsets[index] ?? { dx: 0, dz: 0 };
      this.addCard(card, zone.id, x + offset.dx, z + offset.dz, index, selected.has(card.id));
    });
  }

  private addCard(card: BoardCardView, zoneId: string, x: number, z: number, stackIndex: number, selected: boolean) {
    const edge = new MeshBasicMaterial({ color: COLORS.cardEdge });
    const top = new MeshBasicMaterial({ map: cardTexture(card, !card.faceUp, this.images, card.counters) });
    if (selected) top.color.setHex(COLORS.selected);
    const mesh = new Mesh(this.cardGeometry(card.size), [top, edge]);
    const restingY = CARD_THICKNESS * (stackIndex + 1) + (selected ? SELECTED_LIFT : 0);
    const isNew = !this.seenCards.has(card.id);
    mesh.position.set(x, isNew ? restingY + DROP_HEIGHT : restingY, z);
    // Seen from above, a negative turn about the vertical axis is clockwise.
    mesh.rotation.y = -MathUtils.degToRad(card.rotation);
    mesh.userData = { cardId: card.id, zoneId, restingY };
    this.seenCards.add(card.id);
    this.content.add(mesh);
    this.pickables.push(mesh);
  }

  private cardGeometry(size: CardSize): BufferGeometry {
    const key = `${size.width}x${size.height}`;
    let geometry = this.cardGeometries.get(key);
    if (!geometry) {
      const { w, d } = footprint(size);
      geometry = roundedCardGeometry(w, d, CARD_THICKNESS, CORNER_RADIUS);
      this.cardGeometries.set(key, geometry);
    }
    return geometry;
  }

  private addDeck(deck: DeckView, index: number, grid: Grid): void {
    const { x, z } = grid.position(-DECK_COLUMN, index);
    const height = Math.max(CARD_THICKNESS, deck.count * 0.006);
    const edge = new MeshBasicMaterial({ color: COLORS.cardEdge });
    const top = new MeshBasicMaterial({
      map: cardTexture(
        {
          id: deck.id,
          back: deck.topBack ?? { title: deck.name, text: '', tags: [], attributes: {} },
          face: null,
          size: deck.cardSize,
        },
        true,
        this.images,
      ),
    });
    const { w, d } = footprint(deck.cardSize);
    const stack = new Mesh(roundedCardGeometry(w, d, height, CORNER_RADIUS), [top, edge]);
    stack.position.set(x, height / 2, z);
    this.content.add(stack, this.label([deck.name, `${deck.count}`], x, z + d / 2 + 0.25, false));
  }

  private label(lines: string[], x: number, z: number, highlight: boolean): Mesh {
    const plane = new Mesh(
      new PlaneGeometry(1.5, 0.375),
      new MeshBasicMaterial({ map: labelTexture(lines, highlight), transparent: true }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, 0.005, z);
    return plane;
  }

  /** Frames the whole board in the uncovered part of the viewport; skipped while nothing it depends on changed. */
  private fitCamera(zones: Zone[], grid: Grid, glide = false): void {
    this.lastFit = { zones, grid };
    const { clientWidth, clientHeight } = this.container;
    const layoutKey = JSON.stringify([zones, clientWidth, clientHeight, this.coveredRight, grid.cellW, grid.cellD]);
    if (layoutKey === this.fittedLayout || !clientWidth || !clientHeight) return;
    this.fittedLayout = layoutKey;
    const visibleWidth = Math.max(clientWidth - this.coveredRight, clientWidth / 3);
    const { width, depth } = tableSize(grid);
    const halfFov = Math.tan(((this.camera.fov / 2) * Math.PI) / 180);
    const visibleAspect = visibleWidth / clientHeight;
    const height = (Math.max(depth / 2, width / 2 / visibleAspect) / halfFov) * FIT_MARGIN;
    // Slide the camera right so the board's centre lands in the middle of the uncovered area.
    const unitsPerPixel = (2 * height * halfFov) / clientHeight;
    const centerX = -(DECK_COLUMN * grid.cellW) / 2 + ((clientWidth - visibleWidth) / 2) * unitsPerPixel;
    // A tiny z offset keeps OrbitControls from flipping when looking straight down.
    const goal = new Vector3(centerX, height, 0.001);
    this.cameraGlide = glide ? { from: this.camera.position.clone(), to: goal, frame: 0 } : null;
    if (!glide) this.camera.position.copy(goal);
    this.controls.target.set(glide ? this.controls.target.x : centerX, 0, 0);
    if (!glide) this.controls.update();
  }

  /** Moves the camera a step along a running glide, which keeps pace with the panel's slide. */
  private stepGlide(): void {
    const glide = this.cameraGlide;
    if (!glide) return;
    glide.frame += 1;
    const progress = Math.min(1, glide.frame / GLIDE_FRAMES);
    const eased = 1 - (1 - progress) ** 3;
    this.camera.position.lerpVectors(glide.from, glide.to, eased);
    this.controls.target.set(this.camera.position.x, 0, 0);
    if (progress === 1) this.cameraGlide = null;
  }

  private clearContent(): void {
    for (const child of [...this.content.children]) {
      this.content.remove(child);
      const mesh = child as Mesh;
      const shared = [...this.cardGeometries.values()].includes(mesh.geometry);
      if (!shared) mesh.geometry?.dispose();
    }
    this.pickables = [];
  }

  private handleClick(event: PointerEvent): void {
    if (this.pointerDown.distanceTo(new Vector2(event.clientX, event.clientY)) > CLICK_TOLERANCE_PX) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pointer = new Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new Raycaster();
    raycaster.setFromCamera(pointer, this.camera);
    const hit = raycaster.intersectObjects(this.pickables, false)[0]?.object as Pickable | undefined;
    if (hit?.userData.cardId && hit.userData.zoneId)
      this.handlers.onCardClick(hit.userData.cardId, hit.userData.zoneId);
    else if (hit?.userData.zoneId) this.handlers.onZoneClick(hit.userData.zoneId);
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.container;
    if (!clientWidth || !clientHeight) return;
    this.renderer.setSize(clientWidth, clientHeight);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    if (this.lastFit) this.fitCamera(this.lastFit.zones, this.lastFit.grid);
  }

  private frame(): void {
    for (const child of this.content.children) {
      const restingY = child.userData.restingY as number | undefined;
      if (restingY !== undefined && child.position.y > restingY) {
        child.position.y = Math.max(restingY, child.position.y - DROP_SPEED);
      }
    }
    this.stepGlide();
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

function tableSize(grid: Grid): { width: number; depth: number } {
  return { width: grid.width + DECK_COLUMN * grid.cellW + 0.6, depth: grid.depth + 0.6 };
}

interface Grid {
  cellW: number;
  cellD: number;
  width: number;
  depth: number;
  position(col: number, row: number): { x: number; z: number };
}

const footprint = (size: CardSize) => ({ w: size.width * UNITS_PER_CM, d: size.height * UNITS_PER_CM });

/** Every card that could show on the table comes from a deck; hand and board cards cover decks removed later. */
function largestCard(view: TableView): { w: number; d: number } {
  const sizes = [
    DEFAULT_CARD_SIZE,
    ...view.decks.map((deck) => deck.cardSize),
    ...view.hand.map((card) => card.size),
    ...Object.values(view.board?.cards ?? {}).flatMap((cards) => cards.map((card) => card.size)),
  ].map(footprint);
  return { w: Math.max(...sizes.map((s) => s.w)), d: Math.max(...sizes.map((s) => s.d)) };
}

function gridOf(zones: Zone[], card: { w: number; d: number }): Grid {
  const cellW = card.w + CELL_MARGIN.w;
  const cellD = card.d + CELL_MARGIN.d;
  const cols = Math.max(1, ...zones.map((zone) => zone.col + 1));
  const zoneRows = Math.max(1, ...zones.map((zone) => zone.row + 1));
  const rows = zoneRows + (zones.some((zone) => zone.display === 'cascade') ? CASCADE_EXTRA_ROWS : 0);
  return {
    cellW,
    cellD,
    width: cols * cellW,
    depth: rows * cellD,
    position: (col, row) => ({ x: (col - (cols - 1) / 2) * cellW, z: (row - (rows - 1) / 2) * cellD }),
  };
}

function cardOffsets(zone: Zone, cards: BoardCardView[], grid: Grid): { dx: number; dz: number }[] {
  switch (zone.display) {
    case 'stack':
      return cards.map(() => ({ dx: 0, dz: 0 }));
    case 'fan': {
      const spread = Math.min(0.3, 0.9 / Math.max(1, cards.length - 1));
      return cards.map((_, index) => ({ dx: (index - (cards.length - 1) / 2) * spread, dz: 0 }));
    }
    case 'cascade': {
      const first = cards[0];
      let dz = -grid.cellD / 2 + (first ? footprint(first.size).d : 0) / 2 + 0.25;
      return cards.map((card) => {
        const offset = { dx: 0, dz };
        dz += card.faceUp ? CASCADE_STEP.faceUp : CASCADE_STEP.faceDown;
        return offset;
      });
    }
  }
}

/** The selected card plus, for a board card, every card on top of it (they move together). */
function movingCards(view: TableView, selection: Selection | null): BoardCardView[] {
  if (!selection) return [];
  if (selection.from === 'hand') {
    return view.hand
      .filter((card) => selection.cardIds.includes(card.id))
      .map((card) => ({ ...card, faceUp: true, placedBy: view.you, rotation: 0 as const, counters: {} }));
  }
  const pile = view.board?.cards[selection.zoneId] ?? [];
  const index = pile.findIndex((card) => card.id === selection.cardId);
  return index === -1 ? [] : pile.slice(index);
}

function zoneRules(zone: Zone): string {
  const parts = [zone.capacity === null ? '∞' : `max ${zone.capacity}`, zone.faceUp ? 'face up' : 'face down'];
  if (zone.placeableBy === 'host') parts.push('host');
  return parts.join(' · ');
}
