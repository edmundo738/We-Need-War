import * as THREE from 'three';
import backUrl from '../art/card-back.webp';
import namiAtlas from '../art/nami/atlas.webp';
import namiRig from '../art/nami/rig.json';
import starRig from '../art/star-rig.png';
import starSkin from '../art/star.webp';
import zuleikaAtlas from '../art/zuleika/atlas.webp';
import zuleikaRig from '../art/zuleika/rig.json';
import { NAMI_MANNER, ZULEIKA_MANNER, type Manner } from '../cast/acting.ts';
import { CHARACTERS, isPainted, type CharacterId, type LayeredId, type Mood, type PaintedId } from '../cast/characters.ts';
import type { Actor, Crop } from './actor.ts';
import { CameraRig } from './camera.ts';
import { CardLibrary, CardToken } from './cards.ts';
import { Darkroom } from './darkroom.ts';
import { Figure, type FigureArt } from './figure/figure.ts';
import type { FigureRig } from './figure/geometry.ts';
import { Effects } from './fx.ts';
import type { Guest } from './guest.ts';
import { layoutFor, type Layout } from './layout.ts';
import { lerp, Timeline } from './motion.ts';
import type { Pile } from './pile.ts';
import { Puppet } from './puppet.ts';
import { Room } from './room.ts';
import { Tabletop } from './tabletop.ts';
import { THEMES, type Theme, type ThemeId } from './themes.ts';

/** Figuras em camadas: a folha das peças, as medidas e a maneira de ser. */
const LAYERED: Readonly<Record<LayeredId, { readonly atlas: string; readonly rig: FigureRig; readonly manner: Manner }>> = {
  zuleika: { atlas: zuleikaAtlas, rig: zuleikaRig as unknown as FigureRig, manner: ZULEIKA_MANNER },
  nami: { atlas: namiAtlas, rig: namiRig as unknown as FigureRig, manner: NAMI_MANNER },
};
/** Figuras de uma pintura só. */
const SKINS: Readonly<Record<PaintedId, readonly [string, string]>> = { star: [starSkin, starRig] };

export interface StageArt {
  readonly back: HTMLImageElement;
  /** Uma imagem por personagem: a folha das peças, ou a pintura inteira. */
  readonly skins: Readonly<Record<CharacterId, HTMLImageElement>>;
  readonly rigs: Readonly<Record<PaintedId, HTMLImageElement>>;
}

async function image(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

let art: Promise<StageArt> | null = null;
const watching = new Set<(done: number) => void>();

/** Carrega as pinturas uma só vez. O progresso serve para o ecrã de entrada. */
export function loadArt(onProgress: (done: number) => void = () => {}): Promise<StageArt> {
  watching.add(onProgress);
  const report = (value: number) => watching.forEach((notify) => notify(value));
  art ??= (async () => {
    let done = 0;
    const skins = CHARACTERS.map((id) => (isPainted(id) ? SKINS[id][0] : LAYERED[id].atlas));
    const painted = CHARACTERS.filter(isPainted);
    const total = 2 + skins.length + painted.length;
    const step = <T>(value: T): T => {
      report(++done / total);
      return value;
    };
    const fonts = Promise.all([
      document.fonts.load('900 100px Cinzel', 'A7KQJ'),
      document.fonts.load('400 100px "Permanent Marker"', 'VS+8'),
    ]).then(step);
    const [back, ...rest] = await Promise.all([backUrl, ...skins, ...painted.map((id) => SKINS[id][1])].map((url) => image(url).then(step)));
    await fonts;
    report(1);
    watching.clear();
    const pick = <Id extends CharacterId>(ids: readonly Id[], from: number) =>
      Object.fromEntries(ids.map((id, i) => [id, rest[from + i]!])) as Record<Id, HTMLImageElement>;
    return { back: back!, skins: pick(CHARACTERS, 0), rigs: pick(painted, skins.length) };
  })().catch((error: unknown) => {
    // Falhou a rede: a próxima tentativa começa do zero.
    art = null;
    watching.clear();
    throw error;
  });
  return art;
}

/** O mundo em 3D: sala, mesa, luz, câmara, personagens e cartas. Não conhece as regras. */
export class Stage {
  readonly timeline = new Timeline();
  readonly camera = new CameraRig(this.timeline);
  readonly fx = new Effects(this.timeline);
  readonly table = new Tabletop();
  readonly room = new Room();
  readonly library: CardLibrary;
  readonly puppets: Readonly<Record<CharacterId, Actor>>;
  readonly tokens = new Set<CardToken>();
  readonly piles = new Set<Pile>();
  readonly guests = new Set<Guest>();
  /** Tudo o que está pousado na mesa. Salta com os impactos. */
  readonly board = new THREE.Group();
  readonly canvas: HTMLCanvasElement;
  layout: Layout;
  time = 0;
  readonly #renderer: THREE.WebGLRenderer;
  readonly #darkroom: Darkroom;
  readonly #scene = new THREE.Scene();
  readonly #lamp: THREE.SpotLight;
  readonly #ambient: THREE.HemisphereLight;
  readonly #left: THREE.PointLight;
  readonly #right: THREE.PointLight;
  readonly #ray = new THREE.Raycaster();
  readonly #observer: ResizeObserver;
  readonly #host: HTMLElement;
  readonly #hooks = new Set<(dt: number, time: number) => void>();
  readonly #layoutHooks = new Set<() => void>();
  #theme: Theme = THEMES.toquio;
  #close = 1;
  #closeGoal = 1;
  #frame = 0;
  #last = 0;
  /** Duração média de um quadro, em segundos. */
  #load = 0.016;
  #tunedAt = 0;
  #war = 0;
  #warGoal = 0;
  #star: CharacterId | null = null;
  readonly #level: Record<CharacterId, number> = { zuleika: 1, star: 1, nami: 1 };
  #spot = { x: 0, z: 0, goalX: 0, goalZ: 0 };
  #jolt = { y: 0, v: 0, tilt: 0, tiltV: 0 };

  constructor(host: HTMLElement, loaded: StageArt) {
    this.#host = host;
    this.#renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' });
    this.canvas = this.#renderer.domElement;
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = THREE.PCFShadowMap;
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.append(this.canvas);

    this.#darkroom = new Darkroom(this.#renderer);
    const texture = (source: HTMLImageElement) => {
      const map = new THREE.Texture(source);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      map.needsUpdate = true;
      return map;
    };
    const figures = new Map<CharacterId, FigureArt>();
    for (const id of CHARACTERS) {
      if (isPainted(id)) continue;
      const { rig, manner } = LAYERED[id];
      const atlas = texture(loaded.skins[id]);
      atlas.flipY = false;
      figures.set(id, { atlas, rig, manner });
    }
    this.puppets = Object.fromEntries(CHARACTERS.map((id) => [
      id, isPainted(id) ? new Puppet(id, { skin: texture(loaded.skins[id]), rig: loaded.rigs[id] }) : new Figure(id, figures.get(id)!),
    ])) as unknown as Record<CharacterId, Actor>;
    const bust = (who: CharacterId, mood: Mood) => {
      const actor = this.puppets[who];
      if (actor instanceof Puppet) return actor.still(mood);
      const model = new Figure(who, figures.get(who)!);
      model.freeze(mood);
      const still = this.#darkroom.still(model, actor.frames.bust, 640);
      model.dispose();
      return still;
    };
    this.library = new CardLibrary({ back: loaded.back, bust }, this.#renderer.capabilities.getMaxAnisotropy());

    this.#lamp = new THREE.SpotLight(0xffffff, 3.1, 0, 0.72, 0.85, 0);
    this.#lamp.position.set(1.6, 9.5, 2.4);
    this.#lamp.castShadow = true;
    this.#lamp.shadow.mapSize.set(2048, 2048);
    this.#lamp.shadow.camera.near = 3;
    this.#lamp.shadow.camera.far = 16;
    this.#lamp.shadow.bias = -0.0006;
    this.#lamp.shadow.radius = 5;
    this.#ambient = new THREE.HemisphereLight(0xffffff, 0x201028, 0.95);
    this.#left = new THREE.PointLight(0x8538c8, 5, 0, 1);
    this.#left.position.set(-7.5, 3.4, -3);
    this.#right = new THREE.PointLight(0xe52b50, 5, 0, 1);
    this.#right.position.set(7.5, 3.4, -3);
    this.board.add(this.table.root);
    this.#scene.add(this.room.root, this.board, this.fx.root, this.#lamp, this.#lamp.target, this.#ambient, this.#left, this.#right);
    for (const puppet of Object.values(this.puppets)) this.#scene.add(puppet.root);

    this.layout = layoutFor(1.6);
    this.#observer = new ResizeObserver(() => this.#resize());
    this.#observer.observe(host);
    this.#resize();
  }

  // ---------- Montagem ----------

  async setTheme(id: ThemeId): Promise<void> {
    const theme = THEMES[id];
    const backdrop = await this.room.load(theme);
    this.#theme = theme;
    this.room.show(theme, backdrop);
    this.table.shape(this.layout.rx, this.layout.rz);
    this.table.dress(theme, backdrop);
    this.fx.dust(theme.dust);
    this.#scene.fog = new THREE.Fog(theme.fog, 11, 34);
    this.#renderer.setClearColor(new THREE.Color(theme.fog).multiplyScalar(0.55));
    this.#relight();
  }

  get theme(): Theme {
    return this.#theme;
  }

  spawn(): CardToken {
    const token = new CardToken(this.library, this.timeline);
    this.tokens.add(token);
    this.board.add(token.root);
    return token;
  }

  release(token: CardToken): void {
    token.hold();
    this.tokens.delete(token);
    this.board.remove(token.root);
  }

  addPile(pile: Pile): void {
    this.piles.add(pile);
    this.board.add(pile.mesh);
  }

  removePile(pile: Pile): void {
    this.piles.delete(pile);
    this.board.remove(pile.mesh);
    pile.dispose();
  }

  addGuest(guest: Guest): void {
    this.guests.add(guest);
    this.#scene.add(guest.root);
  }

  /** Limpa a mesa entre partidas. */
  clear(): void {
    this.fx.clearCrowns();
    for (const token of [...this.tokens]) this.release(token);
    for (const pile of [...this.piles]) this.removePile(pile);
    for (const guest of this.guests) {
      this.#scene.remove(guest.root);
      guest.dispose();
    }
    this.guests.clear();
  }

  // ---------- Ambiente ----------

  /** 0 = noite normal; 1 = guerra: a sala escurece e tudo fica carmesim. */
  war(amount: number): void {
    this.#warGoal = amount;
    this.table.heat(amount);
    this.fx.heat = amount;
    this.room.mood(1 - amount * 0.62, amount > 0.3 ? 0xff8a96 : 0xffffff);
  }

  /** O candeeiro segue quem joga. */
  aim(x: number, z: number): void {
    this.#spot.goalX = x;
    this.#spot.goalZ = z;
  }

  /** No menu chegam-se à frente; à mesa voltam aos seus lugares. */
  gather(close: boolean): void {
    this.#closeGoal = close ? 1 : 0;
  }

  /** Foco numa delas: as outras ficam na penumbra. */
  feature(id: CharacterId | null): void {
    this.#star = id;
  }

  #seat(dt: number): void {
    this.#close += (this.#closeGoal - this.#close) * (1 - Math.exp(-dt * 2.6));
    const c = this.#close;
    for (const id of CHARACTERS) {
      const seat = this.layout.cast[id];
      const near = this.layout.lounge[id];
      const { root } = this.puppets[id];
      root.position.set(lerp(seat.x, near.x, c), 0, lerp(seat.z, near.z, c));
      root.rotation.set(root.rotation.x, lerp(seat.yaw, near.yaw, c), 0, 'YXZ');
      root.scale.setScalar(lerp(seat.scale, near.scale, c));
    }
  }

  /** Pancada no tampo: as cartas saltam, a madeira acende, a câmara treme. */
  impact(x: number, z: number, power: number, color: THREE.ColorRepresentation = this.#theme.inlay): void {
    this.#jolt.v -= power * 1.6;
    this.#jolt.tiltV += x * power * 0.09;
    this.table.shock(x, z, power * 1.5, color);
    this.camera.shake(power * 0.62);
    for (const token of this.tokens) token.hop(power * (0.5 + Math.random() * 0.8));
    for (const pile of this.piles) pile.bump(power * 2.4);
  }

  #relight(): void {
    const { lamp, left, right } = this.#theme;
    const w = this.#war;
    const l = new THREE.Color(left).lerp(new THREE.Color(0xff1f3d), w * 0.75);
    const r = new THREE.Color(right).lerp(new THREE.Color(0xff3a1a), w * 0.75);
    this.#lamp.color.set(lamp).lerp(new THREE.Color(0xffa08c), w * 0.55);
    this.#left.color.copy(l);
    this.#right.color.copy(r);
    this.#ambient.intensity = 0.95 - w * 0.4;
    this.#ambient.color.set(0xffffff).lerp(new THREE.Color(0xff9aa8), w * 0.6);
    const key = new THREE.Color(lamp).multiplyScalar(0.42).lerp(new THREE.Color(0.62, 0.2, 0.2), w * 0.6);
    for (const puppet of Object.values(this.puppets)) {
      const level = this.#level[puppet.id];
      const side = puppet.root.position.x > 0.5 ? -1 : 1;
      const rim = (side > 0 ? r : l).clone();
      const fill = (side > 0 ? l : r).clone().multiplyScalar(0.42);
      puppet.relight(key, fill, rim, side, level);
    }
  }

  /** Desenha num retrato da interface a cara que está sentada à mesa neste instante. */
  portrait(id: CharacterId, crop: Crop, canvas: HTMLCanvasElement): void {
    const actor = this.puppets[id];
    const [cx, cy, span] = actor.frames[crop];
    if (actor instanceof Figure) {
      // Se o contexto se perder a meio, o retrato fica como estava.
      void this.#darkroom.live(actor, [cx, cy, span], canvas).catch(() => {});
      return;
    }
    const pen = canvas.getContext('2d')!;
    const s = canvas.width / span;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(s, 0, 0, s, canvas.width / 2 - cx * s, canvas.height / 2 - cy * s);
    (actor as Puppet).sketch(pen);
  }

  // ---------- Ponteiro ----------

  #aimRay(clientX: number, clientY: number): void {
    const box = this.canvas.getBoundingClientRect();
    const point = new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
    this.#ray.setFromCamera(point, this.camera.camera);
  }

  hitToken(clientX: number, clientY: number, among: Iterable<CardToken>): CardToken | null {
    this.#aimRay(clientX, clientY);
    const [hit] = this.#ray.intersectObjects([...among].map((token) => token.mesh), false);
    return (hit?.object.userData['token'] as CardToken | undefined) ?? null;
  }

  /** Carta da pilha que está debaixo do ponteiro, a contar do fundo. */
  hitPile(clientX: number, clientY: number, pile: Pile): number | null {
    if (pile.count === 0) return null;
    this.#aimRay(clientX, clientY);
    return this.#ray.intersectObject(pile.mesh, false)[0]?.instanceId ?? null;
  }

  hitPuppet(clientX: number, clientY: number): CharacterId | null {
    this.#aimRay(clientX, clientY);
    for (const hit of this.#ray.intersectObjects(Object.values(this.puppets).map((puppet) => puppet.surface), false)) {
      const { x, y } = hit.uv!;
      // Só conta a zona do corpo, não os cantos vazios da pintura.
      if (Math.abs(x - 0.5) < 0.12 + (1 - y) * 0.34) return hit.object.userData['puppet'] as CharacterId;
    }
    return null;
  }

  /** Ponto do ponteiro à altura `y` da mesa. */
  ground(clientX: number, clientY: number, y = 0): THREE.Vector3 {
    this.#aimRay(clientX, clientY);
    const out = new THREE.Vector3();
    this.#ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), out);
    return out;
  }

  /** Posição no ecrã, em pixels do contentor. */
  project(point: THREE.Vector3): { x: number; y: number } {
    const p = point.clone().project(this.camera.camera);
    return { x: (p.x * 0.5 + 0.5) * this.#host.clientWidth, y: (0.5 - p.y * 0.5) * this.#host.clientHeight };
  }

  // ---------- Ciclo ----------

  onFrame(hook: (dt: number, time: number) => void): () => void {
    this.#hooks.add(hook);
    return () => this.#hooks.delete(hook);
  }

  /** Avisa quando a mesa muda de forma, por o ecrã ter rodado. */
  onLayout(hook: () => void): () => void {
    this.#layoutHooks.add(hook);
    return () => this.#layoutHooks.delete(hook);
  }

  start(): void {
    if (this.#frame) return;
    this.#last = performance.now();
    const loop = (now: number) => {
      this.#frame = requestAnimationFrame(loop);
      // Dois pedidos de quadro podem trazer o mesmo instante: um passo de zero segundos é válido, negativo não.
      const step = (now - this.#last) / 1000;
      const dt = Number.isFinite(step) ? Math.min(0.05, Math.max(0, step)) : 0;
      this.#last = now;
      this.#adapt(dt);
      this.step(dt);
    };
    this.#frame = requestAnimationFrame(loop);
  }

  /** Se o aparelho não aguenta, baixa a resolução antes de deixar cair o movimento. */
  #adapt(dt: number): void {
    this.#load += (dt - this.#load) * 0.03;
    if (this.#load < 0.027 || this.time - this.#tunedAt < 3) return;
    this.#tunedAt = this.time;
    const ratio = this.#renderer.getPixelRatio();
    if (ratio <= 0.8) return;
    this.#renderer.setPixelRatio(Math.max(0.8, ratio * 0.78));
    this.#resize();
  }

  step(dt: number, draw = true): void {
    this.time += dt;
    const { time } = this;
    this.timeline.update(dt);
    for (const hook of this.#hooks) hook(dt, time);

    // Mola da mesa.
    const j = this.#jolt;
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      j.v += (-j.y * 320 - j.v * 17) * h;
      j.y += j.v * h;
      j.tiltV += (-j.tilt * 260 - j.tiltV * 15) * h;
      j.tilt += j.tiltV * h;
    }
    this.board.position.y = j.y;
    this.board.rotation.z = -j.tilt * 0.12;

    this.#war += (this.#warGoal - this.#war) * (1 - Math.exp(-dt * 3.4));
    for (const id of CHARACTERS) {
      const goal = this.#star === null || this.#star === id ? 1 : 0.26;
      this.#level[id] += (goal - this.#level[id]) * (1 - Math.exp(-dt * 4.5));
    }
    this.#relight();
    const flicker = 1 + Math.sin(time * 9) * 0.015 + (this.#war > 0.2 ? Math.sin(time * 23) * 0.07 * this.#war : 0);
    this.#lamp.intensity = 3.1 * flicker * (1 - this.#war * 0.15);
    const s = this.#spot;
    s.x += (s.goalX - s.x) * (1 - Math.exp(-dt * 3));
    s.z += (s.goalZ - s.z) * (1 - Math.exp(-dt * 3));
    this.#lamp.position.set(1.4 + s.x * 0.45, 9.5, 2.2 + s.z * 0.4);
    this.#lamp.target.position.set(s.x * 0.4, 0, s.z * 0.4);

    this.camera.update(dt, time);
    this.#seat(dt);
    // As pinturas inclinam-se para a câmara quando ela sobe, sem perderem os braços da mesa.
    const eye = this.camera.camera.position;
    for (const puppet of Object.values(this.puppets)) {
      const { root } = puppet;
      const elevation = Math.atan2(eye.y - 2.4, Math.hypot(eye.x - root.position.x, eye.z - root.position.z));
      root.rotation.x = -Math.max(0, elevation) * 0.42;
      puppet.update(dt, time);
    }
    for (const guest of this.guests) guest.update(dt, time);
    for (const pile of this.piles) pile.update(dt);
    for (const token of this.tokens) token.update(dt, time);
    this.table.update(dt, time);
    this.room.update(dt);
    this.fx.update(dt, time);
    if (draw) this.#renderer.render(this.#scene, this.camera.camera);
  }

  #resize(): void {
    const { clientWidth: w, clientHeight: h } = this.#host;
    if (w === 0 || h === 0) return;
    this.#renderer.setSize(w, h);
    const aspect = w / h;
    this.camera.resize(aspect);
    this.fx.resize(h * this.#renderer.getPixelRatio(), this.camera.shot('round').fov);
    const layout = layoutFor(aspect);
    const changed = layout.tall !== this.layout.tall;
    this.layout = layout;
    this.table.shape(layout.rx, layout.rz);
    if (changed) {
      if (this.room.texture) this.table.dress(this.#theme, this.room.texture);
      for (const hook of this.#layoutHooks) hook();
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#observer.disconnect();
    this.clear();
    for (const puppet of Object.values(this.puppets)) puppet.dispose();
    this.#darkroom.dispose();
    this.#renderer.dispose();
    this.canvas.remove();
  }
}
