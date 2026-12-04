/**
 * The 3D workbench: an original, procedurally modelled microcontroller board, a breadboard and the
 * lesson's parts, wired up and driven live by the sketch interpreter's BoardState.
 * No model files or textures are downloaded: everything is built from primitives and canvas
 * textures on the device, so the scene works offline.
 */
import * as THREE from 'three';
import type { SimPart } from '../../../shared/lessonPackage';
import { pinNumber, type BoardInputs, type BoardState } from '../interpreter';

/** Breadboard hole pitch (0.1 in), in scene units (1 unit = 1 cm). */
const P = 0.254;
const BOARD_X = -4.6;
const BB_X = 4.4;
const PCB_T = 0.16;
const BB_TOP = 0.9;
const HEADER_H = 0.85;
const HEADER_TOP = PCB_T + HEADER_H;
const DIG_Z = -2.38;
const POW_Z = 2.38;
/** Breadboard rows (z): a–e in front of the centre channel, f–j behind it. */
const ROW = { a: 1.37, b: 1.116, c: 0.862, d: 0.608, e: 0.354, f: -0.354, g: -0.608, h: -0.862, i: -1.116, j: -1.37 } as const;
const GND_RAIL = 2.02;
const V5_RAIL = 2.32;
const UP = new THREE.Vector3(0, 1, 0);

export const LED_HEX: Record<string, number> = { red: 0xff3b30, yellow: 0xffc400, green: 0x2fd158, blue: 0x2f7bff, white: 0xf4f4f0 };
const WIRE_HEX = [0xf28c28, 0xf2c12e, 0x3aa655, 0x7b5cd6, 0x2a9fd6, 0xe0567a];

export type CalloutKey =
  | 'usb'
  | 'mcu'
  | 'digital'
  | 'jack'
  | 'power'
  | 'analog'
  | 'reset'
  | 'builtin'
  | 'pin'
  | 'gnd'
  | 'led'
  | 'resistor'
  | 'rgb'
  | 'button'
  | 'pot'
  | 'ldr'
  | 'tmp36'
  | 'soil'
  | 'ultrasonic'
  | 'lcd'
  | 'buzzer'
  | 'servo'
  | 'unplugged';

export interface Callout {
  id: string;
  key: CalloutKey;
  vars: Record<string, string | number>;
  at: THREE.Vector3;
}

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export type SensorKind = 'ldr' | 'tmp36' | 'soil';
export const sensorKind = (p: Extract<SimPart, { kind: 'sensor' }>): SensorKind => (p.model === 'tmp36' ? 'tmp36' : /soil|moist/i.test(p.label) ? 'soil' : 'ldr');

/** Columns a part takes on the 30-column breadboard; parts beside the board take none. */
export const benchColumns = (p: SimPart) =>
  p.kind === 'led' || p.kind === 'button' || p.kind === 'pot' || p.kind === 'buzzer' ? 4 : p.kind === 'rgb' ? 6 : p.kind === 'sensor' ? (sensorKind(p) === 'soil' ? 0 : 5) : 0;
export const BENCH_COLUMNS = 28;

/** 'A0' → 'A0', 13 → 13: how a pin is written on the board. */
const pinName = (pin: number | string) => (typeof pin === 'string' ? pin : pin);

interface Flow {
  curve: THREE.Curve<THREE.Vector3>;
  /** Signal pin that drives it, or the supply it belongs to. */
  pin: number | 'gnd' | '5v';
  /** Current runs from the curve's end back to its start (ground return). */
  reverse: boolean;
  dots: THREE.Mesh[];
}

interface Pickable {
  object: THREE.Object3D;
  kind: 'button' | 'pot' | 'target';
  part: number;
  pin: number;
}

interface Opts {
  parts: SimPart[];
  inputs: BoardInputs;
  lite: boolean;
  /** A slider-style input changed from the 3D view (knob turned, target dragged). */
  onInput?: (part: number, value: number) => void;
  /** A button was pressed or released from the 3D view. */
  onPress?: (pin: number, down: boolean) => void;
  /** Parts (by index) whose signal wire is pulled out of the board: they get no signal and send none. */
  unplugged?: ReadonlySet<number>;
  /** Camera to start from (keeps the learner's view when the bench is rebuilt after a change). */
  view?: CameraView;
}

export interface CameraView {
  theta: number;
  phi: number;
  radius: number;
  target: [number, number, number];
}

// ---------- small builders ----------

const std = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...extra });
const metal = std(0xc9ccd2, { metalness: 0.85, roughness: 0.32 });
const leg = std(0xb8bcc4, { metalness: 0.7, roughness: 0.35 });
const blackPlastic = std(0x1b1c1f, { roughness: 0.55 });

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function cyl(r: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z);
  return m;
}

/** A cylinder from a to b. */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(len, 0.001), 8), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return m;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A soft round glow, tinted per LED. */
let glowTex: THREE.Texture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  glowTex = canvasTexture(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
  return glowTex;
}

function glow(color: number, size: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

/** Board pin → world position at the top of its header socket. */
function boardPin(pin: number | 'gnd' | '5v' | 'gnd2' | '3v3'): THREE.Vector3 {
  if (pin === '5v') return new THREE.Vector3(BOARD_X - 1.5 + 4 * P, HEADER_TOP, POW_Z);
  if (pin === 'gnd') return new THREE.Vector3(BOARD_X - 1.5 + 5 * P, HEADER_TOP, POW_Z);
  if (pin === 'gnd2') return new THREE.Vector3(BOARD_X - 1.5 + 6 * P, HEADER_TOP, POW_Z);
  if (pin === '3v3') return new THREE.Vector3(BOARD_X - 1.5 + 3 * P, HEADER_TOP, POW_Z);
  if (pin >= 14) return new THREE.Vector3(BOARD_X + 0.95 + (pin - 14) * P, HEADER_TOP, POW_Z);
  const x = pin <= 7 ? 0.62 + (7 - pin) * P : -2.0 + 4 * P + (13 - pin) * P;
  return new THREE.Vector3(BOARD_X + x, HEADER_TOP, DIG_Z);
}

/** Breadboard hole (column 0–29, row z) → world position on the top surface. */
const hole = (col: number, z: number) => new THREE.Vector3(BB_X + (col - 14.5) * P, BB_TOP, z);

// ---------- the scene ----------

export class BenchScene {
  readonly callouts: Callout[] = [];
  board: BoardState | null = null;
  running = false;
  flow = false;
  /** Called every frame before rendering, with the real time passed (ms). */
  tick?: (dt: number) => void;
  /** Called every frame after rendering (callout layout). */
  afterRender?: () => void;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(27, 1, 0.1, 200);
  private target = new THREE.Vector3(0, 0.4, 0.4);
  private view = { theta: -0.16, phi: 0.86, radius: 27 };
  private goal = { theta: -0.16, phi: 0.86, radius: 27, target: new THREE.Vector3(0, 0.4, 0.4) };
  private home = { theta: -0.16, phi: 0.86, radius: 27, target: new THREE.Vector3(0, 0.4, 0.4) };
  private frame = 0;
  private last = 0;
  private visible = true;
  private disposed = false;
  private clock = 0;
  private observer: IntersectionObserver;
  private resizeObs: ResizeObserver;
  private ray = new THREE.Raycaster();
  private pickables: Pickable[] = [];
  private flows: Flow[] = [];
  private updaters: Array<(b: BoardState | null, t: number) => void> = [];
  private drag: { mode: 'pan' | 'orbit' | 'pot' | 'target'; x: number; y: number; pick?: Pickable; value: number } | null = null;
  private heldButton: number | null = null;
  private keys = new Set<string>();

  constructor(
    private container: HTMLElement,
    private opts: Opts,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !opts.lite, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lite ? 1 : 2));
    this.renderer.shadowMap.enabled = !opts.lite;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    this.lights();
    this.buildBoard();
    this.buildBreadboard();
    this.buildParts();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && !(o.material instanceof THREE.ShadowMaterial)) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.frameScene();
    const v = opts.view;
    if (v) {
      this.goal.theta = this.view.theta = v.theta;
      this.goal.phi = this.view.phi = v.phi;
      this.goal.radius = this.view.radius = v.radius;
      this.goal.target.set(...v.target);
      this.target.set(...v.target);
    }

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onHover);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    container.addEventListener('keydown', this.onKey);
    container.addEventListener('keyup', this.onKeyUp);
    container.addEventListener('blur', () => this.keys.clear(), true);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
    this.observer = new IntersectionObserver((entries) => {
      this.visible = entries.some((e) => e.isIntersecting);
      if (this.visible) this.start();
    });
    this.observer.observe(container);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.start();
  }

  // ---------- public controls ----------

  rotate(steps: number) {
    this.goal.theta += steps * (Math.PI / 8);
  }
  zoom(factor: number) {
    this.goal.radius = THREE.MathUtils.clamp(this.goal.radius * factor, 4, 60);
  }
  /** Tilt between looking straight down and looking along the bench. */
  tilt(steps: number) {
    this.goal.phi = THREE.MathUtils.clamp(this.goal.phi + steps * 0.2, 0.08, 1.5);
  }
  getView(): CameraView {
    const t = this.goal.target;
    return { theta: this.goal.theta, phi: this.goal.phi, radius: this.goal.radius, target: [t.x, t.y, t.z] };
  }
  resetView() {
    this.goal.theta = this.home.theta;
    this.goal.phi = this.home.phi;
    this.goal.radius = this.home.radius;
    this.goal.target.copy(this.home.target);
  }
  setFlow(on: boolean) {
    this.flow = on;
  }

  /** Where a callout's anchor is on screen, in CSS pixels relative to the container. */
  project(at: THREE.Vector3): ScreenPoint {
    const v = at.clone().project(this.camera);
    const { clientWidth: w, clientHeight: h } = this.container;
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, visible: v.z < 1 && v.z > -1 };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.resizeObs.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pointermove', this.onDragMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    this.container.removeEventListener('keydown', this.onKey);
    this.container.removeEventListener('keyup', this.onKeyUp);
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
        o.geometry?.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          (m as THREE.MeshStandardMaterial).map?.dispose();
          m.dispose();
        }
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------- loop ----------

  private onVisibility = () => {
    if (!document.hidden) this.start();
  };

  private start() {
    if (this.frame || this.disposed) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.loop);
  }

  private loop = (now: number) => {
    this.frame = 0;
    if (this.disposed || document.hidden || !this.visible) return; // paused until visible again
    const dt = this.last ? Math.min(100, now - this.last) : 16;
    this.last = now;
    this.clock += dt / 1000;
    this.tick?.(dt);
    this.keyPan(dt);
    this.updateCamera();
    for (const u of this.updaters) u(this.board, this.clock);
    this.updateFlow(dt);
    this.renderer.render(this.scene, this.camera);
    this.afterRender?.();
    this.frame = requestAnimationFrame(this.loop);
  };

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Narrow stages need more distance to fit the bench.
    const fit = w / h < 1 ? 1.55 : w / h < 1.4 ? 1.18 : 1;
    this.home.radius = (this.opts.parts.length ? 27 : 15) * fit;
    if (!this.started) {
      if (!this.opts.view) this.goal.radius = this.view.radius = this.home.radius;
      this.started = true;
    }
    this.camera.updateProjectionMatrix();
  }
  private started = false;

  private updateCamera() {
    const k = 0.16;
    this.view.theta += (this.goal.theta - this.view.theta) * k;
    this.view.phi += (this.goal.phi - this.view.phi) * k;
    this.view.radius += (this.goal.radius - this.view.radius) * k;
    this.target.lerp(this.goal.target, k);
    const offset = new THREE.Vector3().setFromSphericalCoords(this.view.radius, this.view.phi, this.view.theta);
    this.camera.position.copy(this.target).add(offset);
    this.camera.lookAt(this.target);
  }

  // ---------- input ----------

  private pointer(e: PointerEvent | WheelEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  private pick(e: PointerEvent): Pickable | null {
    this.ray.setFromCamera(this.pointer(e), this.camera);
    const hits = this.ray.intersectObjects(
      this.pickables.map((p) => p.object),
      true,
    );
    if (!hits.length) return null;
    for (let o: THREE.Object3D | null = hits[0].object; o; o = o.parent) {
      const p = this.pickables.find((x) => x.object === o);
      if (p) return p;
    }
    return null;
  }

  private onHover = (e: PointerEvent) => {
    if (this.drag) return;
    this.renderer.domElement.style.cursor = this.pick(e) ? 'pointer' : 'grab';
  };

  /** Pointers down on the stage (touch: one finger orbits, two pinch to zoom and move). */
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number; mid: { x: number; y: number }; radius: number } | null = null;
  private twoPoints() {
    const [a, b] = [...this.touches.values()];
    return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }
  private releaseButton() {
    if (this.heldButton === null) return;
    this.opts.inputs.pressed.delete(this.heldButton);
    this.opts.onPress?.(this.heldButton, false);
    this.heldButton = null;
  }

  private onDown = (e: PointerEvent) => {
    this.container.focus({ preventScroll: true });
    if (!this.touches.size) {
      window.addEventListener('pointermove', this.onDragMove);
      window.addEventListener('pointerup', this.onUp);
      window.addEventListener('pointercancel', this.onUp);
    }
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size === 2) {
      // A second finger: stop what the first was doing and pinch instead.
      this.releaseButton();
      this.drag = null;
      this.pinch = { ...this.twoPoints(), radius: this.goal.radius };
      return;
    }
    if (this.touches.size > 2) return;
    const hit = e.button === 0 ? this.pick(e) : null;
    if (hit?.kind === 'button') {
      this.heldButton = hit.pin;
      this.opts.inputs.pressed.add(hit.pin);
      this.opts.onPress?.(hit.pin, true);
    } else if (hit?.kind === 'pot') {
      this.drag = { mode: 'pot', x: e.clientX, y: e.clientY, pick: hit, value: this.opts.inputs.analog[hit.pin] ?? 512 };
    } else if (hit?.kind === 'target') {
      this.drag = { mode: 'target', x: e.clientX, y: e.clientY, pick: hit, value: this.opts.inputs.distanceCm[hit.pin] ?? 100 };
    } else {
      // Drag orbits freely; right/middle button or Shift + drag moves the view across the bench.
      this.drag = { mode: e.button === 1 || e.button === 2 || e.shiftKey ? 'pan' : 'orbit', x: e.clientX, y: e.clientY, value: 0 };
      this.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private onDragMove = (e: PointerEvent) => {
    if (!this.touches.has(e.pointerId)) return;
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch) {
      if (this.touches.size < 2) return;
      const { dist, mid } = this.twoPoints();
      this.goal.radius = THREE.MathUtils.clamp((this.pinch.radius * this.pinch.dist) / dist, 4, 60);
      this.panBy(-(mid.x - this.pinch.mid.x), -(mid.y - this.pinch.mid.y));
      this.pinch.mid = mid;
      return;
    }
    const d = this.drag;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (d.mode === 'pan' || d.mode === 'orbit') {
      d.x = e.clientX;
      d.y = e.clientY;
      if (d.mode === 'orbit') {
        this.goal.theta -= dx * 0.008;
        this.goal.phi = THREE.MathUtils.clamp(this.goal.phi - dy * 0.006, 0.08, 1.5);
      } else this.panBy(-dx, -dy);
    } else if (d.mode === 'pot' && d.pick) {
      const v = Math.round(THREE.MathUtils.clamp(d.value + dx * 4 - dy * 4, 0, 1023));
      this.opts.inputs.analog[d.pick.pin] = v;
      this.opts.onInput?.(d.pick.part, v);
    } else if (d.mode === 'target' && d.pick) {
      const v = Math.round(THREE.MathUtils.clamp(d.value + dx * 1.2, 2, 400));
      this.opts.inputs.distanceCm[d.pick.pin] = v;
      this.opts.onInput?.(d.pick.part, v);
    }
  };

  private onUp = (e: PointerEvent) => {
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch = null;
    if (this.touches.size) {
      // One finger left after a pinch: it does nothing until lifted (no jump into an orbit).
      this.drag = null;
      return;
    }
    this.releaseButton();
    this.drag = null;
    this.renderer.domElement.style.cursor = 'grab';
    window.removeEventListener('pointermove', this.onDragMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoom(1 + THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0012);
  };

  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if ((e.target as HTMLElement) !== this.container) return; // only when the stage itself has focus
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      this.keys.add(k);
      e.preventDefault();
    } else if (k === 'q') this.rotate(-1);
    else if (k === 'e') this.rotate(1);
    else if (k === '+' || k === '=') this.zoom(0.85);
    else if (k === '-') this.zoom(1.18);
    else if (k === '0') this.resetView();
    else if (k === 'r') this.tilt(-1);
    else if (k === 'f') this.tilt(1);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private keyPan(dt: number) {
    if (!this.keys.size) return;
    const s = dt * 0.5;
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= s;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += s;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= s;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += s;
    this.panBy(x, y);
  }

  /** Pan the target across the ground plane by screen pixels. */
  private panBy(px: number, py: number) {
    const scale = this.view.radius * 0.0016;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize();
    const fwd = new THREE.Vector3().crossVectors(UP, right).normalize();
    this.goal.target.addScaledVector(right, px * scale).addScaledVector(fwd, py * scale);
    this.goal.target.x = THREE.MathUtils.clamp(this.goal.target.x, -18, 20);
    this.goal.target.z = THREE.MathUtils.clamp(this.goal.target.z, -14, 16);
  }

  // ---------- building ----------

  private lights() {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c8a8, 1.7));
    const sun = new THREE.DirectionalLight(0xfff6e8, 2.4);
    sun.position.set(-8, 18, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 4;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.6);
    fill.position.set(10, 8, -6);
    this.scene.add(fill);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.16 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  /** Keep everything in view: aim at the middle of what was built. */
  private frameScene() {
    const hasFront = this.opts.parts.some((p) => p.kind === 'servo' || (p.kind === 'sensor' && sensorKind(p) === 'soil'));
    const hasBack = this.opts.parts.some((p) => p.kind === 'lcd');
    const hasRight = this.opts.parts.some((p) => p.kind === 'ultrasonic');
    const t = new THREE.Vector3(hasRight ? 1.4 : -0.1, 0.4, hasFront ? 1.1 : hasBack ? -0.8 : 0.3);
    if (!this.opts.parts.length) t.set(BOARD_X + 0.6, 0.3, 0.2);
    this.home.target.copy(t);
    this.goal.target.copy(t);
    this.target.copy(t);
    if (!this.opts.parts.length) {
      this.home.theta = this.goal.theta = this.view.theta = -0.25;
    }
  }

  private buildBoard() {
    const g = new THREE.Group();
    g.position.set(BOARD_X, 0, 0);
    this.scene.add(g);
    const W = 6.86;
    const D = 5.33;

    // PCB with rounded-ish corners: a slab plus a silkscreen layer drawn on a canvas.
    const pcbMat = std(0x175e78, { roughness: 0.45 });
    g.add(box(W, PCB_T, D, pcbMat, 0, PCB_T / 2, 0));
    const silk = canvasTexture(1372, 1066, (c) => drawSilkscreen(c, 1372 / W, W, D));
    const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: silk, transparent: true, roughness: 0.5 }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = PCB_T + 0.002;
    top.receiveShadow = true;
    g.add(top);

    // USB-B socket and DC barrel jack on the left edge.
    const usb = box(1.6, 1.1, 1.2, metal, -W / 2 + 0.55, PCB_T + 0.55, -1.1);
    g.add(usb);
    g.add(box(0.05, 0.55, 0.6, blackPlastic, -W / 2 - 0.26, PCB_T + 0.55, -1.1));
    const jack = box(1.45, 1.1, 0.9, blackPlastic, -W / 2 + 0.6, PCB_T + 0.55, 1.6);
    g.add(jack);
    g.add(cyl(0.18, 0.05, metal, -W / 2 - 0.13, PCB_T + 0.55, 1.6).rotateZ(Math.PI / 2));

    // Microcontroller (28-pin DIP) in its place on the right.
    const chip = box(3.55, 0.32, 0.95, std(0x1d1d21, { roughness: 0.4 }), 0.95, PCB_T + 0.36, 0.95);
    g.add(chip);
    g.add(cyl(0.07, 0.01, std(0x3a3a40), -0.62, PCB_T + 0.525, 0.95));
    for (let i = 0; i < 14; i++) {
      const x = 0.95 - 1.65 + i * P;
      g.add(box(0.07, 0.3, 0.05, leg, x, PCB_T + 0.15, 0.95 - 0.5));
      g.add(box(0.07, 0.3, 0.05, leg, x, PCB_T + 0.15, 0.95 + 0.5));
    }
    const socket = box(3.7, 0.18, 1.15, std(0x2a2a2e), 0.95, PCB_T + 0.09, 0.95);
    g.add(socket);

    // Supporting parts: crystal, regulator, capacitors, USB interface chip, reset button, ICSP.
    g.add(box(0.55, 0.22, 0.2, metal, -1.0, PCB_T + 0.11, 0.35));
    g.add(box(0.55, 0.32, 0.45, blackPlastic, -2.65, PCB_T + 0.16, 2.15));
    g.add(box(0.55, 0.05, 0.3, metal, -2.65, PCB_T + 0.03, 1.85));
    for (const x of [-2.15, -1.55]) {
      g.add(cyl(0.27, 0.55, std(0x24252a, { roughness: 0.35 }), x, PCB_T + 0.28, 1.75));
      g.add(cyl(0.272, 0.02, metal, x, PCB_T + 0.555, 1.75));
    }
    g.add(box(0.55, 0.1, 0.55, blackPlastic, -1.85, PCB_T + 0.05, -1.25));
    const reset = new THREE.Group();
    reset.position.set(-2.85, PCB_T, -2.05);
    reset.add(box(0.52, 0.18, 0.52, metal, 0, 0.09, 0));
    reset.add(cyl(0.15, 0.12, std(0xd9473f), 0, 0.24, 0));
    g.add(reset);
    const icsp = box(0.55, 0.85, 0.8, blackPlastic, 3.0, PCB_T + 0.43, 0.95);
    g.add(icsp);

    // Status LEDs: L (pin 13), TX, RX, ON.
    const smd = (color: number, x: number, z: number) => {
      const mat = std(color, { emissive: color, emissiveIntensity: 0, roughness: 0.3 });
      g.add(box(0.18, 0.08, 0.11, mat, x, PCB_T + 0.04, z));
      const halo = glow(color, 0.9);
      halo.position.set(x, PCB_T + 0.15, z);
      g.add(halo);
      return { mat, halo };
    };
    const ledL = smd(0xffa31a, -1.05, -1.72);
    const ledTX = smd(0xffd21a, -1.05, -1.42);
    const ledRX = smd(0xffd21a, -1.05, -1.12);
    const ledOn = smd(0x35e06b, 2.4, -1.55);
    let serialSeen = 0;
    let rxUntil = 0;
    this.updaters.push((b, t) => {
      const l = b ? (b.pwm[13] !== undefined ? b.pwm[13] / 255 : (b.digital[13] ?? 0)) : 0;
      ledL.mat.emissiveIntensity = 2.4 * l;
      ledL.halo.material.opacity = 0.9 * l;
      ledOn.mat.emissiveIntensity = 2;
      ledOn.halo.material.opacity = 0.55;
      if (b && b.printed !== serialSeen) {
        serialSeen = b.printed;
        rxUntil = t + 0.06;
      }
      const tx = t < rxUntil ? 1 : 0;
      ledTX.mat.emissiveIntensity = 2.4 * tx;
      ledTX.halo.material.opacity = 0.8 * tx;
      ledRX.mat.emissiveIntensity = 0;
    });
    void ledRX;

    // Female headers: digital (two strips), power and analog, with their holes.
    const header = (n: number, x0: number, z: number) => {
      const len = n * P;
      g.add(box(len, HEADER_H, 0.26, blackPlastic, x0 + (len - P) / 2, PCB_T + HEADER_H / 2, z));
      const holes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.01, 0.1), std(0x050505), n);
      const m = new THREE.Matrix4();
      for (let i = 0; i < n; i++) holes.setMatrixAt(i, m.makeTranslation(x0 + i * P, HEADER_TOP + 0.002, z));
      g.add(holes);
    };
    header(10, -2.0, DIG_Z);
    header(8, 0.62, DIG_Z);
    header(8, -1.5, POW_Z);
    header(6, 0.95, POW_Z);

    // Mounting holes.
    const ring = std(0xd6b66a, { metalness: 0.7, roughness: 0.35 });
    for (const [x, z] of [
      [-2.6, -2.2],
      [3.0, -2.2],
      [2.9, 2.2],
      [-3.0, 0.4],
    ])
      g.add(cyl(0.17, 0.01, ring, x, PCB_T + 0.006, z));

    if (!this.opts.parts.length) {
      const at = (x: number, y: number, z: number) => new THREE.Vector3(BOARD_X + x, y, z);
      this.callouts.push(
        { id: 'usb', key: 'usb', vars: {}, at: at(-W / 2 + 0.2, PCB_T + 1.1, -1.1) },
        { id: 'jack', key: 'jack', vars: {}, at: at(-W / 2 + 0.3, PCB_T + 1.1, 1.6) },
        { id: 'digital', key: 'digital', vars: {}, at: at(0.3, HEADER_TOP, DIG_Z) },
        { id: 'mcu', key: 'mcu', vars: {}, at: at(1.4, PCB_T + 0.52, 0.95) },
        { id: 'power', key: 'power', vars: {}, at: at(-1.5 + 4.5 * P, HEADER_TOP, POW_Z) },
        { id: 'analog', key: 'analog', vars: {}, at: at(0.95 + 2.5 * P, HEADER_TOP, POW_Z) },
        { id: 'builtin', key: 'builtin', vars: {}, at: at(-1.05, PCB_T + 0.1, -1.72) },
        { id: 'reset', key: 'reset', vars: {}, at: at(-2.85, PCB_T + 0.32, -2.05) },
      );
    }
  }

  private buildBreadboard() {
    if (!this.opts.parts.length) return;
    const g = new THREE.Group();
    g.position.set(BB_X, 0, 0);
    this.scene.add(g);
    const W = 8.4;
    const D = 5.4;
    g.add(box(W, BB_TOP - 0.01, D, std(0xf1ede4, { roughness: 0.8 }), 0, (BB_TOP - 0.01) / 2, 0));
    const tex = canvasTexture(1680, 1080, (c) => drawBreadboard(c, 200, W, D));
    const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = BB_TOP;
    g.add(top);
  }

  /** Building an unplugged part: its signal wires hang loose and nothing flows through it. */
  private loose = false;
  private looseEnds: THREE.Vector3[] = [];

  /** A wire from the board (a) to a part (b). `signal`: it carries the part's signal (pulled out when unplugged). */
  private wire(a: THREE.Vector3, b: THREE.Vector3, color: number, pin: Flow['pin'], reverse = false, lift = 1, signal = typeof pin === 'number') {
    if (this.loose && signal) return this.looseWire(b, color);
    const d = a.distanceTo(b);
    const mid = a.clone().lerp(b, 0.5);
    mid.y = Math.max(a.y, b.y) + lift + d * 0.1;
    const pts = [a, a.clone().add(new THREE.Vector3(0, 0.45, 0)), mid, b.clone().add(new THREE.Vector3(0, 0.45, 0)), b];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const mat = std(color, { roughness: 0.45 });
    this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.05, 8, false), mat));
    for (const end of [a, b]) this.scene.add(cyl(0.06, 0.22, metal, end.x, end.y + 0.06, end.z, 10));
    this.addFlow(curve, pin, reverse);
  }

  /** A wire pulled out of the board: still plugged into the part, its free end in the air. */
  private looseWire(b: THREE.Vector3, color: number) {
    const towards = new THREE.Vector3(BOARD_X - b.x, 0, -b.z * 0.3).normalize();
    const end = b
      .clone()
      .addScaledVector(towards, 1.4)
      .setY(b.y + 0.75);
    const pts = [
      b,
      b.clone().setY(b.y + 0.45),
      b
        .clone()
        .addScaledVector(towards, 0.7)
        .setY(b.y + 1.3),
      end,
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.05, 8, false), std(color, { roughness: 0.45 })));
    this.scene.add(cyl(0.06, 0.22, metal, b.x, b.y + 0.06, b.z, 10));
    const tip = cyl(0.045, 0.26, metal, end.x, end.y - 0.12, end.z, 10);
    this.scene.add(tip);
    this.looseEnds.push(end);
  }

  /** A short, flat jumper on the breadboard (like pre-cut jumper wire). */
  private jumper(a: THREE.Vector3, b: THREE.Vector3, color: number, pin: Flow['pin'], reverse = false) {
    const h = 0.12;
    const pts = [a.clone().setY(a.y - 0.05), a.clone().setY(a.y + h), b.clone().setY(b.y + h), b.clone().setY(b.y - 0.05)];
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(path, 24, 0.04, 6, false), std(color, { roughness: 0.5 })));
    this.addFlow(path, pin, reverse);
  }

  private addFlow(curve: THREE.Curve<THREE.Vector3>, pin: Flow['pin'], reverse: boolean) {
    if (this.loose) return; // no current through an unplugged part
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffe066, toneMapped: false });
    const n = Math.max(3, Math.round(curve.getLength() * 1.6));
    const dots: THREE.Mesh[] = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), dotMat);
      m.visible = false;
      m.castShadow = false;
      this.scene.add(m);
      dots.push(m);
    }
    this.flows.push({ curve, pin, reverse, dots });
  }

  private pinLevel(pin: number) {
    const b = this.board;
    if (!b) return 0;
    if (b.pwm[pin] !== undefined) return b.pwm[pin] / 255;
    if (b.tone && b.tone.pin === pin) return 1;
    if (b.servo[pin] !== undefined) return 1;
    return b.digital[pin] ?? 0;
  }

  private updateFlow(dt: number) {
    const anyOut = this.flows.some((f) => typeof f.pin === 'number' && this.pinLevel(f.pin) > 0);
    for (const f of this.flows) {
      const level = !this.flow || !this.running ? 0 : f.pin === '5v' ? 1 : f.pin === 'gnd' ? (anyOut || this.hasSupply ? 1 : 0) : this.pinLevel(f.pin);
      const n = f.dots.length;
      const speed = (0.25 + 0.35 * level) / Math.max(1, f.curve.getLength() / 4);
      const phase = (this.clock * speed) % 1;
      for (let i = 0; i < n; i++) {
        const dot = f.dots[i];
        dot.visible = level > 0.02;
        if (!dot.visible) continue;
        let u = (phase + i / n) % 1;
        if (f.reverse) u = 1 - u;
        dot.position.copy(f.curve.getPointAt(u));
      }
    }
    void dt;
  }
  private hasSupply = false;

  private buildParts() {
    const parts = this.opts.parts;
    if (!parts.length) return;
    const width = benchColumns;
    const total = parts.reduce((s, p) => s + width(p), 0);
    let col = Math.max(2, Math.floor((30 - total) / 2));
    let wireN = 0;
    const nextColor = () => WIRE_HEX[wireN++ % WIRE_HEX.length];
    const needs5v = parts.some((p) => p.kind === 'pot' || p.kind === 'sensor' || p.kind === 'ultrasonic' || p.kind === 'lcd' || p.kind === 'servo');
    this.hasSupply = needs5v;

    // Supply rails, fed from the board's GND and 5V pins.
    const railGnd = hole(0, GND_RAIL);
    this.wire(boardPin('gnd'), railGnd, 0x222326, 'gnd', true, 0.7);
    this.callouts.push({ id: 'gnd', key: 'gnd', vars: {}, at: railGnd.clone().setY(BB_TOP + 0.1) });
    if (needs5v) this.wire(boardPin('5v'), hole(1, V5_RAIL), 0xd93b30, '5v', false, 0.9);

    let firstResistor = true;
    let firstPinCallout = true;
    const firstPin = (pin: number | string) => {
      if (!firstPinCallout) return;
      firstPinCallout = false;
      const n = pinNumber(pin);
      this.callouts.push({ id: `pin-${n}`, key: 'pin', vars: { pin: pinName(pin) }, at: boardPin(n) });
      if (n === 13) this.callouts.push({ id: 'builtin', key: 'builtin', vars: {}, at: new THREE.Vector3(BOARD_X - 1.05, PCB_T + 0.1, -1.72) });
    };
    const resistor = (a: THREE.Vector3, b: THREE.Vector3, bands: number[], ohms: string, pin: Flow['pin']) => {
      const lift = 0.28;
      const a2 = a.clone().setY(a.y + lift);
      const b2 = b.clone().setY(b.y + lift);
      this.scene.add(rod(a, a2, 0.022, leg), rod(b, b2, 0.022, leg));
      const len = a2.distanceTo(b2);
      const body = Math.min(0.62, len * 0.62);
      const dir = b2.clone().sub(a2).normalize();
      const s = a2.clone().addScaledVector(dir, (len - body) / 2);
      const e = s.clone().addScaledVector(dir, body);
      this.scene.add(rod(a2, s, 0.022, leg), rod(e, b2, 0.022, leg), rod(s, e, 0.09, std(0xd8c49a, { roughness: 0.55 })));
      bands.forEach((c, i) => {
        const t0 = 0.16 + i * 0.19;
        const p0 = s.clone().addScaledVector(dir, body * t0);
        const p1 = s.clone().addScaledVector(dir, body * (t0 + 0.08));
        this.scene.add(rod(p0, p1, 0.094, std(c, { roughness: 0.5, metalness: c === 0xc9a227 ? 0.6 : 0 })));
      });
      this.addFlow(new THREE.LineCurve3(a2, b2), pin, false);
      if (firstResistor) {
        firstResistor = false;
        this.callouts.push({
          id: `res-${ohms}`,
          key: 'resistor',
          vars: { ohms },
          at: s
            .clone()
            .lerp(e, 0.5)
            .setY(s.y + 0.1),
        });
      }
    };
    const R220 = [0xd0302a, 0xd0302a, 0x6b3a1e, 0xc9a227];
    const R10K = [0x6b3a1e, 0x111111, 0xf08a24, 0xc9a227];

    const led = (anode: THREE.Vector3, cathode: THREE.Vector3, color: number, levelOf: () => number, big = false) => {
      const h = big ? 0.55 : 0.5;
      const top = anode
        .clone()
        .lerp(cathode, 0.5)
        .setY(BB_TOP + h);
      this.scene.add(rod(anode, anode.clone().setY(BB_TOP + h), 0.022, leg), rod(cathode, cathode.clone().setY(BB_TOP + h), 0.022, leg));
      const r = big ? 0.26 : 0.23;
      const mat = new THREE.MeshPhysicalMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0,
        roughness: 0.15,
        transmission: 0.35,
        thickness: 0.3,
        transparent: true,
        opacity: 0.92,
      });
      const body = cyl(r, 0.36, mat, top.x, top.y + 0.18, top.z);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      dome.position.set(top.x, top.y + 0.36, top.z);
      const rim = cyl(r + 0.03, 0.05, mat, top.x, top.y + 0.02, top.z);
      const halo = glow(color, big ? 2.2 : 2);
      halo.position.set(top.x, top.y + 0.4, top.z);
      this.scene.add(body, dome, rim, halo);
      this.updaters.push(() => {
        const l = levelOf();
        mat.emissiveIntensity = 0.05 + 3.2 * l;
        halo.material.opacity = Math.min(1, 1.1 * l);
      });
      return top.clone().setY(top.y + 0.62);
    };

    parts.forEach((p, idx) => {
      const s = col;
      col += width(p);
      const off = this.opts.unplugged?.has(idx) ?? false;
      this.loose = off;
      this.looseEnds = [];
      const pinCallout = (pin: number | string) => !off && firstPin(pin);
      this.buildPart(p, idx, s, off, { resistor, led, nextColor, pinCallout, R220, R10K });
      this.loose = false;
      if (off && this.looseEnds.length) this.callouts.push({ id: `unplugged-${idx}`, key: 'unplugged', vars: {}, at: this.looseEnds[0] });
    });
  }

  private buildPart(
    p: SimPart,
    idx: number,
    s: number,
    off: boolean,
    h: {
      resistor: (a: THREE.Vector3, b: THREE.Vector3, bands: number[], ohms: string, pin: Flow['pin']) => void;
      led: (anode: THREE.Vector3, cathode: THREE.Vector3, color: number, levelOf: () => number, big?: boolean) => THREE.Vector3;
      nextColor: () => number;
      pinCallout: (pin: number | string) => void;
      R220: number[];
      R10K: number[];
    },
  ) {
    const { resistor, led, nextColor, pinCallout, R220, R10K } = h;
    {
      switch (p.kind) {
        case 'led': {
          const c = LED_HEX[p.color] ?? LED_HEX.red;
          this.wire(boardPin(p.pin), hole(s + 1, ROW.j), nextColor(), p.pin);
          resistor(hole(s + 1, ROW.g), hole(s + 1, ROW.d), R220, '220 Ω', p.pin);
          const top = led(hole(s + 1, ROW.b), hole(s + 2, ROW.b), c, () => (off ? 0 : this.pinLevel(p.pin)));
          this.jumper(hole(s + 2, ROW.a), hole(s + 2, GND_RAIL), 0x222326, p.pin, false);
          this.callouts.push({ id: `led-${idx}`, key: 'led', vars: { pin: p.pin }, at: top });
          pinCallout(p.pin);
          break;
        }
        case 'rgb': {
          const legs = [s + 1, s + 3, s + 4];
          p.pins.forEach((pin, i) => {
            this.wire(boardPin(pin), hole(legs[i], ROW.j), [0xd93b30, 0x3aa655, 0x2f6fe0][i], pin);
            resistor(hole(legs[i], ROW.g), hole(legs[i], ROW.d), R220, '220 Ω', pin);
          });
          const anodes = [hole(s + 1, ROW.b), hole(s + 3, ROW.b), hole(s + 4, ROW.b)];
          const cathode = hole(s + 2, ROW.b);
          const mix = () => {
            const [r, g, b] = p.pins.map((pin) => (off ? 0 : this.pinLevel(pin)));
            return { r, g, b };
          };
          const colour = new THREE.Color();
          const centre = anodes[0].clone().lerp(anodes[2], 0.5);
          const h = BB_TOP + 0.6;
          for (const a of [...anodes, cathode]) this.scene.add(rod(a, a.clone().setY(h), 0.022, leg));
          const mat = new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, emissive: 0x000000, roughness: 0.25, transmission: 0.2, transparent: true, opacity: 0.95 });
          const r = 0.24;
          const body = cyl(r, 0.32, mat, centre.x, h + 0.16, centre.z);
          const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat);
          dome.position.set(centre.x, h + 0.32, centre.z);
          const halo = glow(0xffffff, 2.2);
          halo.position.set(centre.x, h + 0.35, centre.z);
          this.scene.add(body, dome, halo);
          this.updaters.push(() => {
            const { r: rr, g, b } = mix();
            colour.setRGB(rr, g, b);
            mat.emissive.copy(colour);
            mat.emissiveIntensity = 2.6;
            halo.material.color.copy(colour);
            halo.material.opacity = Math.min(1, Math.max(rr, g, b));
          });
          this.jumper(hole(s + 2, ROW.a), hole(s + 2, GND_RAIL), 0x222326, p.pins[0]);
          this.callouts.push({ id: `rgb-${idx}`, key: 'rgb', vars: { r: p.pins[0], g: p.pins[1], b: p.pins[2] }, at: new THREE.Vector3(centre.x, h + 0.6, centre.z) });
          pinCallout(p.pins[0]);
          break;
        }
        case 'button': {
          const bg = new THREE.Group();
          const c = hole(s + 2, 0);
          bg.position.set(c.x, BB_TOP, 0);
          bg.add(box(0.62, 0.22, 0.62, std(0x2b2c30), 0, 0.11, 0));
          bg.add(box(0.64, 0.02, 0.64, metal, 0, 0.23, 0));
          const capMat = std([0xd9473f, 0xf2b630, 0x2f6fe0, 0x3aa655][idx % 4], { roughness: 0.45 });
          const cap = cyl(0.19, 0.18, capMat, 0, 0.33, 0);
          bg.add(cap);
          for (const [x, z] of [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ])
            bg.add(box(0.05, 0.1, 0.05, leg, x * P, 0.02, z * 0.35));
          this.scene.add(bg);
          if (!off) this.pickables.push({ object: bg, kind: 'button', part: idx, pin: p.pin });
          this.updaters.push(() => {
            const down = this.opts.inputs.pressed.has(p.pin);
            cap.position.y = down ? 0.27 : 0.33;
            capMat.emissive.setHex(down ? 0x331100 : 0x000000);
          });
          this.wire(boardPin(p.pin), hole(s + 1, ROW.j), nextColor(), p.pin);
          this.jumper(hole(s + 3, ROW.a), hole(s + 3, GND_RAIL), 0x222326, p.pin, true);
          this.callouts.push({ id: `button-${idx}`, key: 'button', vars: { pin: p.pin }, at: new THREE.Vector3(c.x, BB_TOP + 0.45, 0) });
          pinCallout(p.pin);
          break;
        }
        case 'pot': {
          const a = pinNumber(p.pin);
          const c = hole(s + 2, ROW.c);
          const pg = new THREE.Group();
          pg.position.set(c.x, BB_TOP, ROW.c - 0.05);
          pg.add(box(0.95, 0.45, 0.85, std(0x2d68d8, { roughness: 0.5 }), 0, 0.3, 0));
          const knob = new THREE.Group();
          knob.position.y = 0.52;
          knob.add(cyl(0.33, 0.34, std(0xefe8d8, { roughness: 0.5 }), 0, 0.17, 0, 28));
          knob.add(box(0.07, 0.04, 0.3, std(0x2b2c30), 0, 0.35, -0.14));
          pg.add(knob);
          for (const x of [-1, 0, 1]) pg.add(box(0.05, 0.12, 0.05, leg, x * P, 0.03, 0.05));
          this.scene.add(pg);
          if (!off) this.pickables.push({ object: pg, kind: 'pot', part: idx, pin: a });
          this.updaters.push(() => {
            const v = this.opts.inputs.analog[a] ?? 512;
            knob.rotation.y = THREE.MathUtils.degToRad(135 - (270 * v) / 1023);
          });
          this.wire(boardPin(a), hole(s + 2, ROW.e), nextColor(), a);
          this.jumper(hole(s + 1, ROW.a), hole(s + 1, V5_RAIL), 0xd93b30, '5v');
          this.jumper(hole(s + 3, ROW.a), hole(s + 3, GND_RAIL), 0x222326, 'gnd', true);
          this.callouts.push({ id: `pot-${idx}`, key: 'pot', vars: { pin: p.pin }, at: new THREE.Vector3(c.x, BB_TOP + 0.95, ROW.c) });
          pinCallout(p.pin);
          break;
        }
        case 'sensor': {
          const a = pinNumber(p.pin);
          const kind = sensorKind(p);
          if (kind === 'soil') {
            this.buildSoil(idx, a, p.pin, nextColor());
            break;
          }
          if (kind === 'tmp36') {
            const c = hole(s + 2, ROW.c);
            for (const dc of [-1, 0, 1]) this.scene.add(rod(hole(s + 2 + dc, ROW.c), hole(s + 2 + dc, ROW.c).setY(BB_TOP + 0.45), 0.022, leg));
            const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 20, 1, false, Math.PI / 2, Math.PI), std(0x1d1d21, { roughness: 0.4 }));
            body.position.set(c.x, BB_TOP + 0.7, ROW.c);
            const flat = box(0.52, 0.5, 0.02, std(0x26262b), c.x, BB_TOP + 0.7, ROW.c);
            this.scene.add(body, flat);
            this.wire(boardPin(a), hole(s + 2, ROW.e), nextColor(), a);
            this.jumper(hole(s + 1, ROW.a), hole(s + 1, V5_RAIL), 0xd93b30, '5v');
            this.jumper(hole(s + 3, ROW.a), hole(s + 3, GND_RAIL), 0x222326, 'gnd', true);
            this.callouts.push({ id: `tmp-${idx}`, key: 'tmp36', vars: { pin: p.pin }, at: new THREE.Vector3(c.x, BB_TOP + 1.0, ROW.c) });
          } else {
            // Light-dependent resistor in a divider with a 10 kΩ resistor to GND.
            const l1 = hole(s + 1, ROW.c);
            const l2 = hole(s + 3, ROW.c);
            const head = l1
              .clone()
              .lerp(l2, 0.5)
              .setY(BB_TOP + 0.62);
            this.scene.add(rod(l1, head.clone().setX(head.x - 0.12), 0.022, leg), rod(l2, head.clone().setX(head.x + 0.12), 0.022, leg));
            const ldr = new THREE.Group();
            ldr.position.copy(head);
            ldr.rotation.x = -0.5;
            ldr.add(cyl(0.26, 0.12, std(0xf3efe6, { roughness: 0.3 }), 0, 0.06, 0, 24));
            const face = canvasTexture(128, 128, drawLdrFace);
            const disc = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), new THREE.MeshStandardMaterial({ map: face, roughness: 0.4 }));
            disc.rotation.x = -Math.PI / 2;
            disc.position.y = 0.122;
            ldr.add(disc);
            this.scene.add(ldr);
            this.wire(boardPin(a), hole(s + 1, ROW.e), nextColor(), a);
            this.jumper(hole(s + 3, ROW.a), hole(s + 3, V5_RAIL), 0xd93b30, '5v');
            resistor(hole(s + 1, ROW.a), hole(s + 1, GND_RAIL), R10K, '10 kΩ', 'gnd');
            this.callouts.push({ id: `ldr-${idx}`, key: 'ldr', vars: { pin: p.pin }, at: head.clone().setY(head.y + 0.3) });
          }
          pinCallout(p.pin);
          break;
        }
        case 'buzzer': {
          const c = hole(s + 1.5, ROW.c);
          const bz = new THREE.Group();
          bz.position.set(c.x, BB_TOP, ROW.c);
          const shell = cyl(0.42, 0.38, std(0x1d1d21, { roughness: 0.35 }), 0, 0.22, 0, 28);
          bz.add(shell);
          bz.add(cyl(0.07, 0.02, std(0x050505), 0, 0.42, 0));
          const halo = glow(0xffb347, 2.2);
          halo.position.y = 0.6;
          bz.add(halo);
          this.scene.add(bz);
          this.updaters.push((b, t) => {
            const on = !off && !!b?.tone && b.tone.pin === p.pin;
            const k = on ? 1 + 0.04 * Math.sin(t * 40) : 1;
            shell.scale.set(k, 1, k);
            halo.material.opacity = on ? 0.6 + 0.3 * Math.sin(t * 12) : 0;
          });
          this.wire(boardPin(p.pin), hole(s + 1, ROW.e), nextColor(), p.pin);
          this.jumper(hole(s + 2, ROW.a), hole(s + 2, GND_RAIL), 0x222326, p.pin, true);
          this.callouts.push({ id: `buzzer-${idx}`, key: 'buzzer', vars: { pin: p.pin }, at: new THREE.Vector3(c.x, BB_TOP + 0.5, ROW.c) });
          pinCallout(p.pin);
          break;
        }
        case 'ultrasonic':
          this.buildUltrasonic(idx, p.trig, p.echo);
          pinCallout(p.trig);
          break;
        case 'lcd':
          this.buildLcd(idx);
          break;
        case 'servo':
          this.buildServo(idx, p.pin);
          pinCallout(p.pin);
          break;
      }
    }
  }

  private buildSoil(idx: number, a: number, pin: string, color: number) {
    const x = BB_X - 2.6;
    const z = 4.4;
    const pot = cyl(0.95, 1.0, std(0xc2683f, { roughness: 0.8 }), x, 0.5, z, 32);
    const soil = cyl(0.88, 0.04, std(0x5a3c24, { roughness: 1 }), x, 0.98, z, 32);
    const probe = new THREE.Group();
    probe.position.set(x, 1.0, z);
    probe.add(box(0.7, 0.55, 0.06, std(0x2f7d3b), 0, 0.55, 0));
    const gold = std(0xd8b24a, { metalness: 0.75, roughness: 0.3 });
    probe.add(box(0.16, 0.9, 0.05, gold, -0.2, -0.15, 0), box(0.16, 0.9, 0.05, gold, 0.2, -0.15, 0));
    this.scene.add(pot, soil, probe);
    const pinTop = new THREE.Vector3(x - 0.2, 1.8, z);
    this.wire(boardPin(a), pinTop, color, a, false, 0.8);
    this.wire(boardPin('gnd2'), pinTop.clone().setX(x + 0.2), 0x222326, 'gnd', true, 0.6);
    this.wire(boardPin('3v3'), pinTop.clone().setX(x), 0xd93b30, '5v', false, 0.7);
    this.callouts.push({ id: `soil-${idx}`, key: 'soil', vars: { pin }, at: new THREE.Vector3(x, 1.9, z) });
  }

  private buildUltrasonic(idx: number, trig: number, echo: number) {
    const x = BB_X + 3.1;
    const z = -0.9;
    const m = new THREE.Group();
    m.position.set(x, BB_TOP, z);
    m.rotation.y = Math.PI / 2; // eyes face +x, along the bench
    const pcb = box(1.95, 0.85, 0.07, std(0x1d5fae, { roughness: 0.5 }), 0, 0.62, 0);
    m.add(pcb);
    for (const dx of [-0.5, 0.5]) {
      const eye = cyl(0.33, 0.36, metal, dx, 0.62, 0.2, 28);
      eye.rotation.x = Math.PI / 2;
      const mesh = cyl(0.27, 0.02, std(0x2a2a2e, { roughness: 0.9 }), dx, 0.62, 0.385, 24);
      mesh.rotation.x = Math.PI / 2;
      m.add(eye, mesh);
    }
    m.add(box(0.5, 0.18, 0.1, std(0xc0c0c0, { metalness: 0.6, roughness: 0.3 }), 0, 0.95, 0.06));
    for (let i = 0; i < 4; i++) m.add(box(0.05, 0.25, 0.05, leg, (i - 1.5) * P, 0.12, -0.02));
    this.scene.add(m);
    // Module pins are along the bottom edge; wires plug in behind.
    const pinAt = (i: number) => new THREE.Vector3(x - 0.1, BB_TOP + 0.25, z + (i - 1.5) * P);
    this.wire(boardPin('5v'), pinAt(0), 0xd93b30, '5v', false, 1.0);
    this.wire(boardPin(trig), pinAt(1), 0xf2c12e, trig, false, 1.2);
    this.wire(boardPin(echo), pinAt(2), 0x3aa655, echo, true, 1.4);
    this.wire(boardPin('gnd2'), pinAt(3), 0x222326, 'gnd', true, 0.8);

    // The object being measured: drag it along the bench.
    const target = new THREE.Group();
    target.add(box(0.18, 1.5, 1.7, std(0xe07a4f, { roughness: 0.55 }), 0, 0.75, 0));
    target.add(box(0.5, 0.06, 1.2, std(0xb85e3a), 0.1, 0.03, 0));
    this.scene.add(target);
    const off = this.loose;
    if (!off) this.pickables.push({ object: target, kind: 'target', part: idx, pin: echo });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x5ab0ff, transparent: true, opacity: 0, depthWrite: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.5, 1, 20, 1, true), beamMat);
    beam.rotation.z = -Math.PI / 2;
    beam.castShadow = false;
    this.scene.add(beam);
    this.updaters.push((_b, t) => {
      const cm = this.opts.inputs.distanceCm[echo] ?? 100;
      const tx = BB_X + 4.45 + (cm / 400) * 8;
      target.position.set(tx, 0, z);
      const len = tx - (x + 0.45);
      beam.scale.set(1, len, 1);
      beam.position.set(x + 0.45 + len / 2, BB_TOP + 0.62, z);
      beamMat.opacity = this.running && !off ? 0.08 + 0.06 * Math.sin(t * 8) : 0;
    });
    this.callouts.push({ id: `ultra-${idx}`, key: 'ultrasonic', vars: { trig, echo }, at: new THREE.Vector3(x, BB_TOP + 1.15, z) });
  }

  private buildLcd(idx: number) {
    const g = new THREE.Group();
    g.position.set(BB_X - 0.2, 0, -4.2);
    g.rotation.x = -0.32;
    g.add(box(4.1, 1.75, 0.1, std(0x2f7d3b, { roughness: 0.55 }), 0, 1.25, 0));
    g.add(box(3.4, 1.05, 0.12, std(0x18191b), 0, 1.25, 0.08));
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 160;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 0.78),
      new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35, roughness: 0.4 }),
    );
    screen.position.set(0, 1.25, 0.145);
    g.add(screen);
    for (let i = 0; i < 16; i++) g.add(box(0.06, 0.06, 0.08, metal, -1.9 + i * P, 2.0, 0.06));
    g.add(box(0.12, 1.1, 0.5, std(0x2b2c30), -1.6, 0.55, -0.1), box(0.12, 1.1, 0.5, std(0x2b2c30), 1.6, 0.55, -0.1));
    this.scene.add(g);
    let shown = '';
    const off = this.loose;
    this.updaters.push((b) => {
      const lcd = off ? null : b?.lcd;
      const key = lcd ? `${lcd.backlight ? 1 : 0}|${lcd.lines[0]}|${lcd.lines[1]}` : 'off';
      if (key === shown) return;
      shown = key;
      drawLcd(c.getContext('2d')!, lcd ? lcd.lines : null, lcd?.backlight ?? false);
      tex.needsUpdate = true;
    });
    const back = (i: number) => new THREE.Vector3(BB_X - 0.2 - 1.9 + i * 0.35, 1.0, -4.55);
    this.wire(boardPin('gnd2'), back(0), 0x222326, 'gnd', true, 0.6);
    this.wire(boardPin('5v'), back(1), 0xd93b30, '5v', false, 0.7);
    this.wire(boardPin(18), back(2), 0x2a9fd6, '5v', false, 0.8, true);
    this.wire(boardPin(19), back(3), 0x7b5cd6, '5v', false, 0.9, true);
    this.callouts.push({ id: `lcd-${idx}`, key: 'lcd', vars: {}, at: new THREE.Vector3(BB_X - 0.2, 2.25, -4.0) });
  }

  private buildServo(idx: number, pin: number) {
    const x = BB_X + 2.4;
    const z = 4.5;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(box(1.25, 1.0, 0.62, std(0x2b5fd9, { roughness: 0.5 }), 0, 0.5, 0));
    g.add(box(1.75, 0.08, 0.62, std(0x2b5fd9, { roughness: 0.5 }), 0, 0.78, 0));
    g.add(cyl(0.3, 0.12, std(0x2b5fd9), 0.3, 1.06, 0));
    const horn = new THREE.Group();
    horn.position.set(0.3, 1.16, 0);
    horn.add(cyl(0.16, 0.08, std(0xf2f2ee), 0, 0.04, 0));
    horn.add(box(1.15, 0.06, 0.18, std(0xf2f2ee, { roughness: 0.5 }), 0.45, 0.05, 0));
    g.add(horn);
    this.scene.add(g);
    const off = this.loose;
    this.updaters.push((b) => {
      const angle = off ? 90 : (b?.servo[pin] ?? 90);
      horn.rotation.y = THREE.MathUtils.degToRad(angle - 90);
    });
    const plug = (i: number) => new THREE.Vector3(x - 0.75, 0.45, z - 0.1 + i * 0.1);
    this.wire(boardPin(pin), plug(0), 0xf28c28, pin, false, 1.0);
    this.wire(boardPin('5v'), plug(1), 0xd93b30, '5v', false, 0.9);
    this.wire(boardPin('gnd2'), plug(2), 0x6b3a1e, 'gnd', true, 0.8);
    this.callouts.push({ id: `servo-${idx}`, key: 'servo', vars: { pin }, at: new THREE.Vector3(x + 0.3, 1.5, z) });
  }
}

// ---------- canvas drawings ----------

/** White silkscreen labels for the board: our own layout and names, no third-party marks. */
function drawSilkscreen(g: CanvasRenderingContext2D, ppu: number, W: number, D: number) {
  const u = (x: number) => (x + W / 2) * ppu;
  const v = (z: number) => (z + D / 2) * ppu;
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  // Faint copper traces.
  g.strokeStyle = 'rgba(120,190,215,0.22)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  const traces = [
    [-1.4, -1.9, -0.6, -1.3, 0.4, -1.3, 0.8, 0.4],
    [-2.4, 0.9, -1.2, 0.9, -0.9, 0.4],
    [1.9, -1.9, 2.1, -0.6, 2.6, 0.2],
    [-0.4, 1.9, -0.4, 1.5, 0.3, 1.5],
    [1.6, 2.0, 1.6, 1.6, 2.2, 1.5],
    [-3.0, -0.2, -2.2, -0.2, -1.5, -0.7],
  ];
  for (const t of traces) {
    g.beginPath();
    for (let i = 0; i < t.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, u(t[i]), v(t[i + 1]));
    g.stroke();
  }
  g.fillStyle = '#f4f7f8';
  g.strokeStyle = '#f4f7f8';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  const text = (s: string, x: number, z: number, size: number, weight = 600) => {
    g.font = `${weight} ${size}px ui-monospace, Menlo, Consolas, monospace`;
    g.fillText(s, u(x), v(z));
  };
  // Digital header labels.
  const dig = ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '~11', '~10', '~9', '8'];
  dig.forEach((s, i) => text(s, -2.0 + i * P, DIG_Z + 0.33, s.length > 3 ? 15 : 17));
  ['7', '~6', '~5', '4', '~3', '2', 'TX 1', 'RX 0'].forEach((s, i) => text(s, 0.62 + i * P, DIG_Z + 0.33, s.length > 2 ? 14 : 17));
  text('DIGITAL (PWM ~)', 0.2, DIG_Z + 0.62, 24, 700);
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(u(-2.1), v(DIG_Z + 0.5));
  g.lineTo(u(2.5), v(DIG_Z + 0.5));
  g.stroke();
  // Power and analog.
  ['', 'IOREF', 'RESET', '3.3V', '5V', 'GND', 'GND', 'VIN'].forEach((s, i) => text(s, -1.5 + i * P, POW_Z - 0.36, 13));
  ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].forEach((s, i) => text(s, 0.95 + i * P, POW_Z - 0.36, 17));
  text('POWER', -1.5 + 3.5 * P, POW_Z - 0.66, 24, 700);
  text('ANALOG IN', 0.95 + 2.5 * P, POW_Z - 0.66, 24, 700);
  // Status LEDs and parts.
  g.textAlign = 'left';
  text('L', -0.8, -1.72, 20, 700);
  text('TX', -0.75, -1.42, 18, 700);
  text('RX', -0.75, -1.12, 18, 700);
  text('ON', 2.67, -1.55, 18, 700);
  g.textAlign = 'center';
  text('RESET', -2.85, -1.6, 16, 700);
  text('ICSP', 3.0, 0.3, 16, 700);
  // Our own maker mark.
  g.font = `800 44px ui-sans-serif, system-ui, sans-serif`;
  g.fillText('LUMEN', u(1.0), v(-0.35));
  g.font = `600 22px ui-monospace, Menlo, Consolas, monospace`;
  g.fillText('MAKER BOARD · 5V', u(1.0), v(-0.02));
  g.lineWidth = 3;
  g.strokeRect(u(-0.15), v(-0.65), 2.3 * ppu, 0.86 * ppu);
}

function drawBreadboard(g: CanvasRenderingContext2D, ppu: number, W: number, D: number) {
  const u = (x: number) => (x + W / 2) * ppu;
  const v = (z: number) => (z + D / 2) * ppu;
  g.fillStyle = '#f4f0e7';
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  // Centre channel.
  g.fillStyle = '#e4dccd';
  g.fillRect(0, v(-0.16), g.canvas.width, 0.32 * ppu);
  // Rails: red (+) and blue (−) lines on both sides.
  const rail = (z: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(u(-3.9), v(z));
    g.lineTo(u(3.9), v(z));
    g.stroke();
  };
  rail(GND_RAIL - 0.2, '#3d6fd6');
  rail(V5_RAIL + 0.2, '#d6453d');
  rail(-GND_RAIL + 0.2, '#3d6fd6');
  rail(-V5_RAIL - 0.2, '#d6453d');
  const holeAt = (x: number, z: number) => {
    const s = 0.085 * ppu;
    g.fillStyle = '#3a352c';
    g.fillRect(u(x) - s / 2, v(z) - s / 2, s, s);
  };
  for (let c = 0; c < 30; c++) {
    const x = (c - 14.5) * P;
    for (const z of Object.values(ROW)) holeAt(x, z);
    if (c % 6 !== 5) for (const z of [GND_RAIL, V5_RAIL, -GND_RAIL, -V5_RAIL]) holeAt(x, z);
  }
  // Column numbers and row letters, faint.
  g.fillStyle = 'rgba(60,55,45,0.55)';
  g.font = '600 22px ui-monospace, Menlo, Consolas, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let c = 0; c < 30; c += 5) {
    g.fillText(String(c + 1), u((c - 14.5) * P), v(ROW.a + 0.2));
    g.fillText(String(c + 1), u((c - 14.5) * P), v(ROW.j - 0.2));
  }
  Object.entries(ROW).forEach(([name, z]) => g.fillText(name, u(-4.0), v(z)));
  g.fillStyle = '#d6453d';
  g.font = '700 28px ui-monospace, Menlo, Consolas, monospace';
  g.fillText('+', u(4.05), v(V5_RAIL));
  g.fillStyle = '#3d6fd6';
  g.fillText('−', u(4.05), v(GND_RAIL));
}

function drawLdrFace(g: CanvasRenderingContext2D) {
  g.fillStyle = '#e8a13a';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#7a3b12';
  g.lineWidth = 7;
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const y = 22 + i * 17;
    g.moveTo(i % 2 ? 100 : 28, y);
    g.lineTo(i % 2 ? 28 : 100, y);
    g.lineTo(i % 2 ? 28 : 100, y + 17);
  }
  g.stroke();
}

function drawLcd(g: CanvasRenderingContext2D, lines: [string, string] | null, backlight: boolean) {
  const { width: w, height: h } = g.canvas;
  g.fillStyle = !lines ? '#3e5a2c' : backlight ? '#9fd46c' : '#4d6b36';
  g.fillRect(0, 0, w, h);
  const cw = w / 16;
  const ch = h / 2;
  // Faint character cells, like a real character LCD.
  g.fillStyle = 'rgba(20,50,10,0.08)';
  for (let r = 0; r < 2; r++) for (let c = 0; c < 16; c++) g.fillRect(c * cw + 3, r * ch + 8, cw - 6, ch - 16);
  if (!lines) return;
  g.fillStyle = '#14320a';
  g.font = `700 ${Math.round(ch * 0.62)}px ui-monospace, Menlo, Consolas, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let r = 0; r < 2; r++) {
    const line = (lines[r] ?? '').padEnd(16).slice(0, 16);
    for (let c = 0; c < 16; c++) g.fillText(line[c], c * cw + cw / 2, r * ch + ch / 2 + 2);
  }
}
