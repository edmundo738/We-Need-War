import * as THREE from 'three';
import { CALM, type Expression, type Manner } from '../../cast/acting.ts';
import { CAST, type Character, type CharacterId, type Mood } from '../../cast/characters.ts';
import { approach, clamp, drift, Spring } from '../motion.ts';
import type { Actor, Gaze, Gesture } from '../actor.ts';
import { contactShadow } from '../actor.ts';
import { FIGURE_SIZE, FigureGeometry, restPose, type FigureRig, type Pose } from './geometry.ts';

const VERTEX = /* glsl */ `
  attribute vec4 extra, style;
  varying vec2 vUv, vNormal2;
  varying vec4 vExtra;
  varying vec2 vStyle;
  void main() {
    vUv = uv;
    vExtra = extra;
    vStyle = style.xy;
    vNormal2 = style.zw;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #ifdef FADES
      vNormal2.y = position.y;
    #endif
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec4 uIris, uSpark, uWhite, uCap;   // retângulos no atlas: x, y, largura, altura
  uniform vec4 uCapAt;                        // o cabelo na pintura
  uniform vec3 uShade;                        // a sombra dele na pele
  uniform vec3 uKey, uFill, uRim, uAmbient, uFlashColor;
  uniform vec2 uKeyDir, uRimDir;
  uniform float uGrey, uFlash, uOpacity, uEncode;
  varying vec2 vUv, vNormal2;
  varying vec4 vExtra;
  varying vec2 vStyle;

  void main() {
    int kind = int(vStyle.x + 0.5);
    vec4 skin = texture2D(uMap, kind == 2 ? vExtra.xy : vUv);
    if (kind == 1) {
      vec2 p = vExtra.xy;
      skin = texture2D(uMap, uWhite.xy + uWhite.zw * 0.5);
      if (max(abs(p.x), abs(p.y)) < 1.0) {
        vec4 iris = texture2D(uMap, uIris.xy + (p * 0.5 + 0.5) * uIris.zw);
        skin.rgb = mix(skin.rgb, iris.rgb, iris.a);
      }
      // Sombra da pálpebra: sem ela o olho parece colado por cima.
      skin.rgb *= mix(0.42, 1.0, smoothstep(0.0, 6.5, vExtra.w));
      if (max(abs(p.x), abs(p.y)) < 1.0) {
        float s = texture2D(uMap, uSpark.xy + (p * 0.5 + 0.5) * uSpark.zw).a;
        skin.rgb = mix(skin.rgb, vec3(1.0), s);
      }
    }
    skin.a *= vExtra.z;
    if (skin.a < 0.01) discard;
    if (kind == 3) {
      vec2 h = (vExtra.xy - uCapAt.xy) / uCapAt.zw;
      if (h.x > 0.0 && h.x < 1.0 && h.y > 0.0 && h.y < 1.0)
        skin.rgb *= mix(vec3(1.0), uShade, texture2D(uMap, uCap.xy + h * uCap.zw).a);
    }
    #ifdef FADES
      vec3 light = uAmbient + uKey * 0.6 + uFill * 0.4;
      vec3 color = skin.rgb * light;
      float fade = smoothstep(0.0, 1.0, 1.0 - vNormal2.y * 0.31);
    #else
      float key = 0.5 + 0.5 * dot(vNormal2, uKeyDir);
      vec3 light = uAmbient + uKey * key + uFill * (1.0 - key);
      vec3 color = skin.rgb * light;
      // Contraluz só na silhueta. O sinal diz se a peça está espelhada.
      float rim = abs(vStyle.y);
      if (rim > 0.02) {
        // Nas tranças soltas a linha é mais fina: com a largura das outras pintava-as inteiras.
        vec2 d = vec2(uRimDir.x * sign(vStyle.y), -uRimDir.y) * vec2(0.0042, 0.0074) * mix(0.34, 1.0, smoothstep(0.43, 0.53, rim));
        float edge = skin.a * (1.0 - texture2D(uMap, vUv + d).a);
        float back = skin.a * (1.0 - texture2D(uMap, vUv - d * 0.8).a);
        color += rim * (uRim * edge * 0.95 + uFill * back * 0.75);
      }
      float fade = 1.0;
    #endif
    float grey = dot(color, vec3(0.3, 0.55, 0.15));
    color = mix(color, vec3(grey) * vec3(0.62, 0.66, 0.86), uGrey);
    color = mix(color, uFlashColor, uFlash);
    gl_FragColor = vec4(color, skin.a * uOpacity * fade);
    // Os retratos saem para uma imagem, sem a conversão que o ecrã faz sozinho.
    if (uEncode > 0.5) gl_FragColor = sRGBTransferOETF(gl_FragColor);
    #include <colorspace_fragment>
  }
`;

/** Só marca a profundidade, para o que vier depois saber que ela está ali. */
const VEIL = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec4 vExtra;
  void main() {
    if (texture2D(uMap, vUv).a * vExtra.z < 0.5) discard;
    gl_FragColor = vec4(0.0);
  }
`;

export interface FigureArt {
  readonly rig: FigureRig;
  readonly atlas: THREE.Texture;
  readonly manner: Manner;
}

type Muscle = Exclude<keyof Expression, 'arm'>;
/** Rapidez de cada parte: primeiro os olhos, depois as sobrancelhas, a boca, e a cabeça no fim. */
const SPEED: Readonly<Record<Muscle, number>> = {
  lidL: 17, lidR: 15, squint: 13, lookX: 20, lookY: 20, iris: 12, browL: 13, browR: 11, tiltL: 13, tiltR: 12, arch: 11,
  open: 15, wide: 11, cornerL: 9, cornerR: 10, clench: 30, press: 9,
  yaw: 6, pitch: 6, roll: 5, lean: 5, shrug: 6, forward: 5, breath: 2,
};
const MUSCLES = Object.keys(SPEED) as Muscle[];

/** Personagem em camadas, com braços por pose, olhos vivos e cabelo com peso. */
export class Figure implements Actor {
  readonly id: CharacterId;
  readonly character: Character;
  readonly root = new THREE.Group();
  readonly surface: THREE.Mesh;
  /** A mesma malha com luz de estúdio, para os retratos. Vive fora do palco. */
  readonly print: THREE.Mesh;
  readonly frames: Actor['frames'];
  readonly geometry: FigureGeometry;
  readonly pose: Pose = restPose();
  readonly #art: FigureArt;
  readonly #mesh: THREE.BufferGeometry;
  readonly #uniforms: Record<string, THREE.IUniform>;
  readonly #materials: THREE.Material[] = [];
  readonly #contact: THREE.Mesh;
  readonly #seed: number;

  #mood: Mood = 'idle';
  #goal: Expression;
  readonly #now: Record<Muscle, number>;
  #arm: 0 | 1 | 2 = 0;
  /** Braço que está a chegar: enquanto troca, o velho sai e o novo entra. */
  #swap = 1;
  #from: 0 | 1 | 2 = 0;
  #armUntil = Infinity;
  readonly #settle = new Spring(0, 150, 17);

  readonly #yaw: Spring;
  readonly #pitch: Spring;
  /** Para onde a cabeça já se decidiu a ir. Os olhos vão sempre à frente. */
  readonly #heading = { x: 0, y: 0 };
  readonly #roll = new Spring(0, 70, 13);
  readonly #headY = new Spring(0, 90, 13);
  readonly #squash = new Spring(0, 210, 13);
  readonly #lean = new Spring(0, 60, 12);
  readonly #liftL = new Spring(0, 240, 19);
  readonly #liftR = new Spring(0, 240, 19);
  readonly #tip = new Spring(0, 42, 3.2);
  readonly #whip = new Spring(0, 120, 6);
  readonly #curtain = new Spring(0, 30, 4);
  readonly #earring = new Spring(0, 74, 3.1);
  readonly #grey = new Spring(0, 30, 11);
  readonly #flash = new Spring(0, 60, 15);

  #gaze: Gaze = { x: 0, y: 0 };
  #eyeX = 0;
  #eyeY = 0;
  #dart = { x: 0, y: 0, at: 0 };
  #blink = 0;
  /** Duração do piscar que está a acontecer. */
  #blinking = 0.2;
  #blinkAt = 2;
  #talkUntil = 0;
  #tap = 0;
  /** Segundos desde que levantou a mão para bater na mesa. */
  #strike = Infinity;
  #time = 0;
  #slumped = false;
  #before = { x: 0, roll: 0 };

  constructor(id: CharacterId, art: FigureArt) {
    this.id = id;
    this.character = CAST[id];
    this.#art = art;
    this.#seed = { zuleika: 1, star: 2, nami: 3 }[id];
    const { moods, frames, neck } = art.manner;
    this.frames = frames;
    this.#yaw = new Spring(0, ...neck);
    this.#pitch = new Spring(0, ...neck);
    this.#goal = moods.idle;
    const { arm: _, ...now } = { ...CALM, ...moods.idle };
    this.#now = now;
    this.geometry = new FigureGeometry(art.rig);

    const { geometry } = this;
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute('position', new THREE.BufferAttribute(geometry.position, 3).setUsage(THREE.DynamicDrawUsage));
    mesh.setAttribute('extra', new THREE.BufferAttribute(geometry.extra, 4).setUsage(THREE.DynamicDrawUsage));
    mesh.setAttribute('uv', new THREE.BufferAttribute(geometry.uv, 2));
    mesh.setAttribute('style', new THREE.BufferAttribute(geometry.style, 4));
    mesh.setIndex(new THREE.BufferAttribute(geometry.index, 1));
    this.#mesh = mesh;

    const [W, H] = art.rig.atlas;
    const patch = (name: string) => {
      const [x, y, w, h] = art.rig.pieces[name]!.uv;
      return { value: new THREE.Vector4(x / W, y / H, w / W, h / H) };
    };
    this.#uniforms = {
      uMap: { value: art.atlas }, uIris: patch('iris'), uSpark: patch('spark'), uWhite: patch('white'), uCap: patch('cap'),
      uCapAt: { value: new THREE.Vector4(...art.rig.pieces['cap']!.at!) }, uShade: { value: new THREE.Vector3().fromArray(art.rig.hair.shade) },
      uKey: { value: new THREE.Color(0.42, 0.36, 0.34) }, uFill: { value: new THREE.Color(0.3, 0.16, 0.42) },
      uRim: { value: new THREE.Color(1, 0.35, 0.5) }, uAmbient: { value: new THREE.Color(0.66, 0.62, 0.66) },
      uKeyDir: { value: new THREE.Vector2(0.4, 0.9) }, uRimDir: { value: new THREE.Vector2(0.8, 0.6) },
      uGrey: { value: 0 }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 1, 1) },
      uOpacity: { value: 1 }, uEncode: { value: 0 },
    };
    // As camadas tapam-se pela ordem do índice; a profundidade só conta contra o resto da sala.
    const paint = this.#material({ uniforms: this.#uniforms, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
    const veil = this.#material({ uniforms: this.#uniforms, fragmentShader: VEIL, transparent: true, colorWrite: false });
    const mirrored = this.#material({
      uniforms: { ...this.#uniforms, uOpacity: { value: 0.34 } }, fragmentShader: FRAGMENT, transparent: true, defines: { FADES: 1 },
      depthWrite: false, depthTest: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc,
    });
    const layer = (material: THREE.Material, order: number) => {
      const object = new THREE.Mesh(mesh, material);
      object.frustumCulled = false;
      object.renderOrder = order;
      this.root.add(object);
      return object;
    };
    layer(paint, 4);
    layer(veil, 4.1);
    layer(mirrored, 2).scale.y = -1;

    const studio = this.#material({
      uniforms: {
        ...this.#uniforms, uEncode: { value: 1 }, uOpacity: { value: 1 }, uFlash: { value: 0 },
        uKey: { value: new THREE.Color(0.3, 0.27, 0.24) }, uFill: { value: new THREE.Color(0.12, 0.08, 0.16) }, uAmbient: { value: new THREE.Color(0.82, 0.8, 0.82) },
        uRim: { value: new THREE.Color(this.character.color).multiplyScalar(0.5) }, uRimDir: { value: new THREE.Vector2(0.8, 0.5) },
      },
      fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: false,
    });
    this.print = new THREE.Mesh(mesh, studio);
    this.print.frustumCulled = false;

    // Superfície invisível que apanha o clique, com o UV da pintura inteira.
    this.surface = new THREE.Mesh(new THREE.PlaneGeometry(FIGURE_SIZE, FIGURE_SIZE).translate(0, FIGURE_SIZE / 2, 0), new THREE.MeshBasicMaterial());
    this.surface.visible = false;
    this.surface.userData['puppet'] = id;
    this.#contact = contactShadow(FIGURE_SIZE);
    this.root.add(this.surface, this.#contact);
  }

  #material(options: THREE.ShaderMaterialParameters): THREE.ShaderMaterial {
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, side: THREE.DoubleSide, ...options });
    this.#materials.push(material);
    return material;
  }

  get mood(): Mood {
    return this.#mood;
  }

  get talking(): boolean {
    return this.#time < this.#talkUntil;
  }

  feel(mood: Mood): void {
    if (mood === this.#mood) return;
    this.#mood = mood;
    const { moods, blink, show } = this.#art.manner;
    this.#goal = moods[mood];
    // Mudar de cara pede um piscar de olhos, menos no espanto.
    if (mood === 'shocked' || mood === 'panic') {
      this.#blinkAt = 2.4;
      this.#squash.kick(0.5);
    } else if (blink.turn && this.#blinkAt > 0.5) this.#blinkAt = 0.02;
    this.#reach(this.#goal.arm);
    // A mão levantada é um ponto final, não uma posição de descanso.
    this.#armUntil = this.#goal.arm === 2 ? this.#time + show : Infinity;
  }

  /** Troca a pose do braço direito. */
  #reach(arm: 0 | 1 | 2): void {
    if (arm === this.#arm) return;
    this.#from = this.#swap > 0.5 ? this.#arm : this.#from;
    this.#arm = arm;
    this.#swap = 0;
    this.#settle.value = 1;
    this.#settle.velocity = 0;
  }

  look(gaze: Gaze): void {
    this.#gaze = gaze;
  }

  talk(seconds: number): void {
    this.#talkUntil = this.#time + seconds;
  }

  gesture(kind: Gesture): void {
    const move = this.#art.manner.gestures[kind];
    this.#pitch.kick(move.pitch ?? 0);
    this.#yaw.kick(move.yaw ?? 0);
    this.#headY.kick(move.headY ?? 0);
    this.#squash.kick(move.squash ?? 0);
    // Recua para o lado de fora da mesa.
    this.#lean.kick((move.away ?? 0) * -Math.sign(this.root.position.x || 1));
    if (move.blink) this.#close(move.blink);
    if (kind === 'tap') this.#tap = 1.7;
    if (kind === 'slam') {
      // Uma mão só. Sobe, fica um instante no ar e cai de uma vez.
      this.#reach(0);
      this.#strike = 0;
    }
  }

  /** Fecha os olhos durante `seconds`, contando a descida e a subida das pálpebras. */
  #close(seconds: number): void {
    this.#blink = this.#blinking = seconds;
  }

  flash(color: THREE.ColorRepresentation, amount = 0.75): void {
    (this.#uniforms['uFlashColor']!.value as THREE.Color).set(color);
    this.#flash.value = amount;
    this.#flash.velocity = 0;
  }

  slump(out: boolean): void {
    this.#slumped = out;
    this.#grey.target = out ? 0.82 : 0;
  }

  relight(key: THREE.Color, fill: THREE.Color, rim: THREE.Color, side: number, level: number): void {
    (this.#uniforms['uAmbient']!.value as THREE.Color).setRGB(0.66, 0.62, 0.66).multiplyScalar(level);
    (this.#uniforms['uKey']!.value as THREE.Color).copy(key).multiplyScalar(level);
    (this.#uniforms['uFill']!.value as THREE.Color).copy(fill).multiplyScalar(level);
    (this.#uniforms['uRim']!.value as THREE.Color).copy(rim).multiplyScalar(level);
    (this.#uniforms['uRimDir']!.value as THREE.Vector2).set(0.85 * side, 0.5);
  }

  chin(target: THREE.Vector3): THREE.Vector3 {
    return this.root.localToWorld(target.set(this.#x(this.pose.headX), FIGURE_SIZE * 0.53, 0.4));
  }

  head(target: THREE.Vector3): THREE.Vector3 {
    return this.root.localToWorld(target.set(this.#x(this.pose.headX), FIGURE_SIZE * 0.77, 0.4));
  }

  #x(pixels: number): number {
    return (pixels / this.#art.rig.canvas) * FIGURE_SIZE;
  }

  update(dt: number, time: number): void {
    this.#time = time;
    this.#contact.rotation.x = -Math.PI / 2 - this.root.rotation.x;
    const { pose } = this;
    const { manner } = this.#art;
    const { calm, sway } = this.character.body;
    const s = this.#seed;
    const life = this.#slumped ? 0.4 : 1;
    const now = this.#now;
    for (const key of MUSCLES) now[key] += (this.#goal[key] - now[key]) * (1 - Math.exp((-dt * SPEED[key]) / calm));

    // Olhos primeiro, em saltos curtos; a cabeça vai atrás, menos e mais devagar.
    if (time > this.#dart.at) {
      const [small, large, rest, more] = manner.glance;
      const wide = Math.random() < 0.25 ? large : small;
      this.#dart = { x: (Math.random() - 0.5) * wide * 2, y: (Math.random() - 0.5) * wide, at: time + rest + Math.random() * more };
    }
    const seek = approach(dt, 24);
    const far = Math.abs(this.#gaze.x - this.#eyeX) + Math.abs(this.#gaze.y - this.#eyeY);
    if (manner.blink.turn && far > 0.75 && this.#blinkAt > 0.4) this.#blinkAt = 0.03;
    this.#eyeX += (this.#gaze.x + this.#dart.x - this.#eyeX) * seek;
    this.#eyeY += (this.#gaze.y + this.#dart.y - this.#eyeY) * seek;
    // A pressa pode ser infinita: a cabeça segue os olhos sem esperar. Um passo nulo não pode andar.
    const heed = approach(dt, manner.heed);
    this.#heading.x += (clamp(this.#gaze.x, -1, 1) - this.#heading.x) * heed;
    this.#heading.y += (clamp(this.#gaze.y, -1, 1) - this.#heading.y) * heed;
    const chin = this.#arm === 1 ? 0.45 : 1;
    const [turn, nod] = manner.follow;
    this.#yaw.target = (this.#heading.x * turn + now.yaw) * chin + drift(time * 0.42, s) * 0.07 * life;
    this.#pitch.target = (this.#heading.y * nod + now.pitch) * chin + drift(time * 0.37, s + 4) * 0.06 * life;
    this.#roll.target = now.roll + drift(time * 0.29, s + 2) * 0.012 * life;
    this.#headY.target = this.#slumped ? 16 : 0;
    this.#lean.target = now.lean + drift(time * 0.23, s + 6) * 2.4 * life;

    pose.yaw = clamp(this.#yaw.update(dt), -1, 1);
    pose.pitch = clamp(this.#pitch.update(dt), -1, 1);
    pose.roll = clamp(this.#roll.update(dt), -0.2, 0.2);
    // A cabeça sai do eixo quando vira: o pescoço não é um pino.
    pose.headX = pose.yaw * 5 + (this.#arm === 1 ? 5 : 0) * Math.min(1, this.#swap);
    const speech = this.talking ? Math.sin(time * 9.4 + s) * Math.sin(time * 3.1) * 1.5 : 0;
    pose.headY = this.#headY.update(dt) - pose.pitch * 1.5 + speech;
    pose.lean = this.#lean.update(dt);
    // Inspira depressa e expira devagar.
    const breath = ((time * 1.32) / calm + s) % (Math.PI * 2);
    pose.breath = (breath < 2.4 ? -Math.cos((breath / 2.4) * Math.PI) : Math.cos(((breath - 2.4) / (Math.PI * 2 - 2.4)) * Math.PI)) * now.breath * life;
    pose.shrug = now.shrug + (this.#slumped ? -12 : 0);
    pose.forward = now.forward + (this.#slumped ? -0.7 : 0);
    pose.squash = clamp(this.#squash.update(dt) * 0.35, -0.05, 0.05);
    if (this.#mood === 'laugh') pose.shrug += Math.abs(Math.sin(time * 8.5)) * 4;

    this.#sway(dt, time, sway * life);
    this.#arms(dt, time);
    this.#face(dt, time);
    this.#uniforms['uGrey']!.value = this.#grey.update(dt);
    this.#uniforms['uFlash']!.value = clamp(this.#flash.update(dt));
    this.#sane();
    this.#upload();
  }

  /** Cabelo e brincos: respondem à aceleração da cabeça, cada um com o seu peso. */
  #sway(dt: number, time: number, sway: number): void {
    const { pose } = this;
    const x = pose.headX + pose.yaw * 14 + pose.roll * 210 + pose.lean * 1.2;
    const speed = clamp((x - this.#before.x) / Math.max(dt, 1e-3), -420, 420);
    this.#before.x = x;
    this.#tip.kick(-speed * dt * 13 * sway);
    this.#whip.kick(-speed * dt * 9 * sway);
    this.#curtain.kick(-speed * dt * 8 * sway);
    this.#earring.kick(speed * dt * -0.42 * sway);
    const soft = (v: number, limit: number) => limit * Math.tanh(v / limit);
    pose.tip = soft(this.#tip.update(dt), 26) + drift(time * 0.8, 11) * 1.6 * sway;
    pose.whip = soft(this.#whip.update(dt), 11);
    pose.curtain = soft(this.#curtain.update(dt), 16) + drift(time * 0.6, 17) * 1.4 * sway;
    pose.earring = soft(this.#earring.update(dt), 0.42) + drift(time * 1.1, 23) * 0.012;
  }

  #arms(dt: number, time: number): void {
    const { pose } = this;
    const { manner, rig } = this.#art;
    if (time > this.#armUntil) {
      this.#armUntil = Infinity;
      this.#reach(0);
    }
    this.#swap = Math.min(1, this.#swap + dt / 0.3);
    if (this.#swap > 0.45) this.#settle.update(dt);
    const away = clamp(this.#swap / 0.5);
    const late = this.#settle.value;
    for (const arm of pose.arm) arm.alpha = 0;
    // Saída: a mão pousada sobe da mesa; a mão levantada desce para trás do tampo.
    // A troca é um corte seco, no meio do movimento e do piscar de olhos: duas mãos transparentes eram um fantasma.
    if (this.#from !== this.#arm) {
      const old = pose.arm[this.#from]!;
      old.alpha = this.#swap < CUT ? 1 : 0;
      const [turn, sink] = rig.arms[this.#from]!.enter ?? [1, 1];
      old.angle = this.#from === 0 ? 0 : -0.35 * turn * away * away;
      old.drop = this.#from === 0 ? 0 : 150 * sink * away * away;
    }
    const next = pose.arm[this.#arm]!;
    if (this.#from === this.#arm || this.#swap >= CUT) next.alpha = 1;
    const [turn, sink] = rig.arms[this.#arm]!.enter ?? [1, 1];
    next.angle = this.#arm === 0 ? 0 : late * -0.42 * turn + drift(time * 0.7, 31) * 0.012;
    next.drop = this.#arm === 0 ? 0 : Math.max(-6, late * 120) * sink;

    if (this.#tap > 0) this.#tap -= dt;
    pose.tap = clamp(this.#tap * 3);
    pose.beat = time * manner.tempo;
    const leave = this.#from === 0 && this.#swap < CUT ? away * away * 0.5 : 0;
    // Acima disto a manga deixava ver o corte do antebraço.
    const reach = (v: number) => clamp(0.24 * Math.tanh(v / 0.24), -0.015, 0.24);
    const landed = this.#strike >= STRIKE;
    this.#strike += dt;
    const { force } = manner;
    if (!landed && this.#strike >= STRIKE) {
      this.#pitch.kick(-5.5 * force);
      this.#squash.kick(-1.1 * force);
      this.#headY.kick(70 * force);
      this.#earring.kick(3.2 * force);
      this.#liftL.kick(1.1 * force);
    }
    pose.liftL = reach(this.#liftL.update(dt) * 0.55);
    pose.liftR = reach(this.#liftR.update(dt) * 0.55 + leave + (this.#arm === 0 && this.#from !== 0 ? Math.max(0, late) * 0.42 : 0) + strike(this.#strike) * (0.2 + 0.4 * force));
  }

  #face(dt: number, time: number): void {
    const { pose } = this;
    const now = this.#now;
    this.#blinkAt -= dt;
    if (this.#blinkAt <= 0) {
      const { time: length, twice, rest, more } = this.#art.manner.blink;
      this.#close(length);
      // Às vezes dois seguidos; de resto, longas pausas: olhar fixo é poder.
      this.#blinkAt = Math.random() < twice ? length + 0.12 : rest + Math.random() * more;
    }
    this.#blink = Math.max(0, this.#blink - dt);
    // Fecha depressa, abre devagar.
    const t = 1 - this.#blink / this.#blinking;
    const shut = this.#blink > 0 ? (t < 0.3 ? t / 0.3 : 1 - (t - 0.3) / 0.7) : 0;
    const open = 1 - shut * shut * (3 - 2 * shut);

    pose.gazeX = clamp(this.#eyeX * 0.95 + now.lookX, -1, 1);
    // De olhos semicerrados a íris desce com a pálpebra. Sem isto, a olhar para a câmara, ela revirava os olhos.
    const least = 0.2 + (0.7 - (now.lidL + now.lidR) / 2) * 2.1;
    pose.gazeY = clamp(Math.max(least, -this.#eyeY * 0.9 + now.lookY), -1, 1);
    // A pálpebra segue a íris: quem olha para baixo baixa-a.
    const follow = 1 - Math.max(0, pose.gazeY) * 0.3 + Math.max(0, -pose.gazeY) * 0.12;
    // Mas só até certo ponto: somada a uma cara triste, fechava os olhos de quem está só a olhar para baixo.
    const lid = (goal: number) => Math.max(goal * follow, Math.min(goal, 0.42)) * open;
    pose.lidL = lid(now.lidL);
    pose.lidR = lid(now.lidR);
    pose.squint = now.squint + shut * 0.25;
    pose.iris = now.iris;
    pose.browL = now.browL - shut * 0.8;
    pose.browR = now.browR - shut * 0.8;
    pose.tiltL = now.tiltL;
    pose.tiltR = now.tiltR;
    pose.arch = now.arch;
    pose.wide = now.wide;
    pose.cornerL = now.cornerL;
    pose.cornerR = now.cornerR;
    pose.press = now.press;
    pose.clench = now.clench;
    pose.open = now.open;
    if (this.talking) {
      // Sílabas: a boca abre e fecha com pausas, e nem todas são iguais.
      const beat = Math.max(0, Math.sin(time * 14.5 + s0(time))) * (0.45 + 0.55 * Math.abs(Math.sin(time * 3.7)));
      const pause = Math.sin(time * 2.3) > -0.82 ? 1 : 0;
      pose.open = now.open * 0.5 + beat * pause * 0.3;
      pose.wide = now.wide + Math.sin(time * 7.1) * 0.22 * pause;
      pose.clench = 0;
      pose.press *= 0.2;
      pose.browR += Math.max(0, Math.sin(time * 1.9)) * 1.6;
    } else if (this.#mood === 'laugh') pose.open *= 0.72 + 0.28 * Math.sin(time * 17);
  }

  /**
   * Rede de segurança: um valor inválido num osso apagava a cara e o tronco até se recarregar a página,
   * porque as molas nunca mais saíam do NaN. Aqui volta ao repouso no mesmo quadro e deixa aviso.
   */
  #sane(): void {
    let bad = false;
    for (const spring of [
      this.#yaw, this.#pitch, this.#roll, this.#headY, this.#squash, this.#lean, this.#liftL, this.#liftR,
      this.#tip, this.#whip, this.#curtain, this.#earring, this.#settle, this.#grey, this.#flash,
    ]) {
      if (Number.isFinite(spring.value) && Number.isFinite(spring.velocity) && Number.isFinite(spring.target)) continue;
      spring.value = 0;
      spring.velocity = 0;
      spring.target = 0;
      bad = true;
    }
    const rest = this.pose;
    const fixed = restPose();
    const fields = rest as unknown as Record<string, number>;
    for (const key of Object.keys(fixed) as (keyof Pose)[]) {
      if (typeof fixed[key] !== 'number') continue;
      if (Number.isFinite(fields[key])) continue;
      fields[key] = fixed[key] as number;
      bad = true;
    }
    for (const [i, arm] of rest.arm.entries()) {
      for (const field of ['alpha', 'angle', 'drop'] as const) {
        if (Number.isFinite(arm[field])) continue;
        arm[field] = fixed.arm[i]![field];
        bad = true;
      }
    }
    if (bad && !warned) {
      warned = true;
      console.warn('[guerra] a figura recebeu um valor inválido; voltou ao repouso nesse ponto.');
    }
  }

  #upload(): void {
    this.geometry.deform(this.pose);
    this.#mesh.getAttribute('position').needsUpdate = true;
    this.#mesh.getAttribute('extra').needsUpdate = true;
  }

  /** Põe a cara de um estado, já acabada, para os retratos fixos e as figuras das cartas. */
  freeze(mood: Mood, change: Partial<Pose> = {}): void {
    const goal = this.#art.manner.moods[mood];
    const { arm: _arm, breath: _breath, lookX, lookY, ...rest } = goal;
    Object.assign(this.pose, restPose(), rest, { gazeX: lookX, gazeY: lookY }, change);
    for (const [i, arm] of this.pose.arm.entries()) arm.alpha = i === goal.arm ? 1 : 0;
    this.#upload();
  }

  dispose(): void {
    this.#mesh.dispose();
    this.surface.geometry.dispose();
    for (const material of this.#materials) material.dispose();
  }
}

/** Já se avisou uma vez que uma figura apanhou um valor inválido. */
let warned = false;
/** Instante da troca de braço, na escala de `#swap`. */
const CUT = 0.45;
/** Quando a mão chega à mesa. */
const STRIKE = 0.42;
/** Altura da mão na pancada: sobe a travar, pára, cai a acelerar e ressalta um nada. */
function strike(t: number): number {
  if (t < 0.2) return 1 - (1 - t / 0.2) ** 3;
  if (t < 0.35) return 1;
  if (t < STRIKE) return 1 - ((t - 0.35) / (STRIKE - 0.35)) ** 2;
  return t < STRIKE + 0.13 ? 0.07 * Math.sin(((t - STRIKE) / 0.13) * Math.PI) : 0;
}

/** Desfaz a regularidade da fala. */
const s0 = (time: number): number => Math.sin(time * 5.1) * 1.4;
