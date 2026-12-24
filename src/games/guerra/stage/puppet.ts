import * as THREE from 'three';
import { CAST, faceOf, type Character, type PaintedId, type Mood } from '../cast/characters.ts';
import { RIGS } from '../cast/rigs.ts';
import { contactShadow, type Actor, type Gaze, type Gesture } from './actor.ts';
import { FacePainter, REST, type Face } from './face.ts';
import { clamp, drift, Spring } from './motion.ts';

/** Altura da pintura em cena. As cartas têm 0.6 de largura. */
export const PUPPET_SIZE = 4.3;
const SEGMENTS = 56;
const RIG_SIZE = 96;

const VERTEX = /* glsl */ `
  attribute vec3 bones;   // relevo, cabelo, cabeça
  attribute vec3 limbs;   // braço direito, braço esquerdo, respiração
  uniform float uTime, uBreath, uTurn, uYaw, uPitch, uLean, uSquash, uRelief, uWind;
  uniform vec2 uPivot, uShift, uSway, uArms;
  varying vec2 vUv;
  varying float vHead;

  void main() {
    vUv = uv;
    vHead = bones.z;
    vec3 p = position;
    p.y += limbs.z * uBreath * 0.045;
    p.x += p.x * limbs.z * uBreath * 0.012;
    p.y += limbs.x * uArms.x + limbs.y * uArms.y;

    // Cabelo: atrasa-se em relação à cabeça e ondula até às pontas.
    float strand = bones.y * bones.y;
    p.x += strand * (uSway.x + sin(uTime * 1.7 + p.y * 2.3 + sign(p.x)) * uWind);
    p.y += strand * uSway.y;

    // Cabeça: roda sobre o pescoço e vira-se por paralaxe.
    float a = uTurn * bones.z;
    vec2 d = p.xy - uPivot;
    p.xy = uPivot + mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
    p.xy += uShift * bones.z;
    p.x += bones.z * (bones.x - 0.35) * uYaw * 0.42;
    p.y += bones.z * (bones.x - 0.35) * uPitch * 0.3;

    // Tronco: inclina-se a partir da mesa e encolhe com os impactos.
    float up = clamp(p.y / ${PUPPET_SIZE.toFixed(1)}, 0.0, 1.0);
    p.x += up * up * uLean;
    p.y *= 1.0 + uSquash;
    p.x *= 1.0 - uSquash * 0.55;
    p.z += bones.x * uRelief;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap, uFace, uRig;
  uniform vec4 uBox;
  uniform vec3 uKey, uFill, uRim, uAmbient, uFlashColor;
  uniform vec2 uKeyDir, uRimDir;
  uniform float uGrey, uFlash, uOpacity, uFade;
  varying vec2 vUv;
  varying float vHead;

  void main() {
    vec4 skin = texture2D(uMap, vUv);
    if (skin.a < 0.02) discard;
    vec2 f = (vUv - uBox.xy) / uBox.zw;
    if (f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0) {
      vec4 face = texture2D(uFace, f);
      skin.rgb = mix(skin.rgb, face.rgb, face.a);
    }
    // O relevo do esqueleto dá volume à luz.
    float e = 0.018;
    float h = texture2D(uRig, vec2(vUv.x * 0.5, vUv.y)).r;
    float hx = texture2D(uRig, vec2((vUv.x + e) * 0.5, vUv.y)).r;
    float hy = texture2D(uRig, vec2(vUv.x * 0.5, vUv.y + e)).r;
    vec2 n = clamp(vec2(h - hx, h - hy) * 9.0, -1.0, 1.0);
    float key = 0.5 + 0.5 * dot(n, uKeyDir);
    vec3 light = uAmbient + uKey * key + uFill * (1.0 - key);
    vec3 color = skin.rgb * light;

    // Contraluz que segue as luzes da sala.
    float edge = skin.a * (1.0 - texture2D(uMap, vUv + uRimDir * 0.011).a);
    float edge2 = skin.a * (1.0 - texture2D(uMap, vUv - uRimDir * 0.009).a);
    color += uRim * edge * 0.85 + uFill * edge2 * 0.7;

    float grey = dot(color, vec3(0.3, 0.55, 0.15));
    color = mix(color, vec3(grey) * vec3(0.62, 0.66, 0.86), uGrey);
    color = mix(color, uFlashColor, uFlash);
    float fade = uFade > 0.0 ? smoothstep(0.0, 1.0, 1.0 - vUv.y * uFade) : 1.0;
    gl_FragColor = vec4(color, skin.a * uOpacity * fade);
    #include <colorspace_fragment>
  }
`;

export interface PuppetArt {
  readonly skin: THREE.Texture;
  readonly rig: HTMLImageElement;
}

/**
 * Uma personagem com esqueleto: uma pintura deformada por ossos (cabeça, cabelo,
 * tronco, braços) e um rosto redesenhado a cada instante.
 */
export class Puppet implements Actor {
  readonly id: PaintedId;
  readonly character: Character;
  readonly root = new THREE.Group();
  readonly surface: THREE.Mesh;
  readonly frames = { face: [514, 285, 400], eyes: [514, 278, 330], bust: [512, 512, 1024] } as const;
  readonly reflection: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly #contact: THREE.Mesh;
  readonly #uniforms: Record<string, THREE.IUniform>;
  readonly #painter: FacePainter;
  readonly #skin: HTMLImageElement;
  readonly #faceTexture: THREE.CanvasTexture;
  readonly #seed: number;

  readonly #turn: Spring;
  readonly #yaw: Spring;
  readonly #pitch: Spring;
  readonly #shiftX: Spring;
  readonly #shiftY: Spring;
  readonly #lean: Spring;
  readonly #squash: Spring;
  readonly #armL: Spring;
  readonly #armR: Spring;
  readonly #hair: Spring;
  readonly #hairY: Spring;
  readonly #grey = new Spring(0, 30, 11);
  readonly #flash = new Spring(0, 60, 15);

  #mood: Mood = 'idle';
  #face: Face = { ...REST };
  #goal: Face;
  #painted: Face | null = null;
  #blinkAt = 1 + Math.random() * 3;
  #blink = 0;
  #gaze: Gaze = { x: 0, y: 0 };
  #talkUntil = 0;
  #time = 0;
  #slumped = false;
  #tap = 0;

  constructor(id: PaintedId, art: PuppetArt) {
    this.id = id;
    this.character = CAST[id];
    this.#skin = art.skin.image as HTMLImageElement;
    this.#goal = faceOf(id, 'idle');
    this.#seed = { star: 2, nami: 3 }[id];
    const { bounce, calm } = this.character.body;
    const k = 95 / calm;
    const c = 13 - bounce * 2.2;
    this.#turn = new Spring(0, k, c);
    this.#yaw = new Spring(0, k, c + 2);
    this.#pitch = new Spring(0, k, c + 2);
    this.#shiftX = new Spring(0, k, c);
    this.#shiftY = new Spring(0, k * 1.2, c);
    this.#lean = new Spring(0, k * 0.6, c);
    this.#squash = new Spring(0, 230, 11 - bounce * 1.5);
    this.#armL = new Spring(0, 260, 17);
    this.#armR = new Spring(0, 260, 17);
    this.#hair = new Spring(0, 34, 3.4);
    this.#hairY = new Spring(0, 60, 5);

    const rig = RIGS[id];
    this.#painter = new FacePainter(rig);
    this.#faceTexture = new THREE.CanvasTexture(this.#painter.canvas);
    this.#faceTexture.colorSpace = THREE.SRGBColorSpace;
    this.#faceTexture.generateMipmaps = false;
    this.#faceTexture.minFilter = THREE.LinearFilter;

    const [x, y, w, h] = rig.box;
    const rigTexture = new THREE.Texture(art.rig);
    rigTexture.needsUpdate = true;
    this.#uniforms = {
      uMap: { value: art.skin },
      uFace: { value: this.#faceTexture },
      uRig: { value: rigTexture },
      uBox: { value: new THREE.Vector4(x / 1024, 1 - (y + h) / 1024, w / 1024, h / 1024) },
      uTime: { value: 0 }, uBreath: { value: 0 }, uTurn: { value: 0 }, uYaw: { value: 0 }, uPitch: { value: 0 },
      uLean: { value: 0 }, uSquash: { value: 0 }, uRelief: { value: 0.75 }, uWind: { value: 0.025 },
      uPivot: { value: new THREE.Vector2(0, (1 - 440 / 1024) * PUPPET_SIZE) },
      uShift: { value: new THREE.Vector2() }, uSway: { value: new THREE.Vector2() }, uArms: { value: new THREE.Vector2() },
      uKey: { value: new THREE.Color(0.42, 0.36, 0.34) }, uFill: { value: new THREE.Color(0.3, 0.16, 0.42) },
      uRim: { value: new THREE.Color(1, 0.35, 0.5) }, uAmbient: { value: new THREE.Color(0.66, 0.62, 0.66) },
      uKeyDir: { value: new THREE.Vector2(0.4, 0.9) }, uRimDir: { value: new THREE.Vector2(0.8, 0.6) },
      uGrey: { value: 0 }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 1, 1) },
      uOpacity: { value: 1 }, uFade: { value: 0 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.#uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: true,
    });
    const geometry = buildGeometry(art.rig);
    this.surface = new THREE.Mesh(geometry, this.material);
    this.surface.renderOrder = 4;
    this.surface.userData['puppet'] = id;

    // Reflexo no tampo: a mesma marioneta de pernas para o ar, só onde há mesa.
    const mirrored = this.material.clone();
    mirrored.uniforms = { ...this.#uniforms, uOpacity: { value: 0.34 }, uFade: { value: 1.35 } };
    mirrored.side = THREE.DoubleSide;
    mirrored.depthWrite = false;
    mirrored.depthTest = false;
    mirrored.stencilWrite = true;
    mirrored.stencilRef = 1;
    mirrored.stencilFunc = THREE.EqualStencilFunc;
    this.reflection = new THREE.Mesh(geometry, mirrored);
    this.reflection.scale.y = -1;
    this.reflection.renderOrder = 2;

    this.#contact = contactShadow(PUPPET_SIZE);
    this.root.add(this.surface, this.reflection, this.#contact);
  }

  /** Pintura e rosto desse instante, na tela de 1024 px, para os retratos da interface. */
  sketch(pen: CanvasRenderingContext2D): void {
    const [x, y, w, h] = RIGS[this.id].box;
    pen.drawImage(this.#skin, 0, 0);
    pen.drawImage(this.#painter.canvas, x, y, w, h);
  }

  /** A mesma pintura com outra expressão, parada, para as figuras das cartas. */
  still(mood: Mood): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const pen = canvas.getContext('2d')!;
    const rig = RIGS[this.id];
    const painter = new FacePainter(rig);
    painter.paint(faceOf(this.id, mood), 0.4);
    pen.drawImage(this.#skin, 0, 0);
    pen.drawImage(painter.canvas, ...rig.box);
    return canvas;
  }

  get mood(): Mood {
    return this.#mood;
  }

  get talking(): boolean {
    return this.#time < this.#talkUntil;
  }

  /** Muda de expressão. O corpo acompanha com um pequeno impulso. */
  feel(mood: Mood): void {
    if (mood === this.#mood) return;
    this.#mood = mood;
    this.#goal = faceOf(this.id, mood);
    const { bounce } = this.character.body;
    const posture: Partial<Record<Mood, [turn: number, lean: number, y: number]>> = {
      smug: [-0.09, 0.12, 0.02], laugh: [0.05, -0.05, 0.06], angry: [0.03, 0, -0.08], shocked: [0, 0, 0.14],
      sad: [0.1, 0, -0.16], crying: [-0.08, 0, -0.2], thinking: [0.12, 0.08, 0], flirt: [0.13, 0.14, 0.02],
      bored: [-0.14, -0.1, -0.06], focus: [0, 0, -0.06], proud: [-0.06, 0, 0.1], panic: [0.04, 0, 0.08], pout: [0.1, -0.08, -0.02],
    };
    const [turn, lean, y] = posture[mood] ?? [0, 0, 0];
    this.#turn.target = turn;
    this.#lean.target = lean;
    this.#shiftY.target = this.#slumped ? -0.3 : y;
    this.#squash.kick(mood === 'idle' ? 0.4 : (mood === 'shocked' || mood === 'laugh' ? 1.9 : 1.1) * bounce);
  }

  look(gaze: Gaze): void {
    this.#gaze = gaze;
  }

  talk(seconds: number): void {
    this.#talkUntil = this.#time + seconds;
  }

  /** Gestos: impulsos nas molas, por isso combinam-se com o que já estiver a acontecer. */
  gesture(kind: Gesture): void {
    const { bounce } = this.character.body;
    switch (kind) {
      case 'nod':
        this.#shiftY.kick(-2.2);
        this.#pitch.kick(-5);
        break;
      case 'shake':
        this.#yaw.kick(9);
        this.#turn.kick(0.8);
        break;
      case 'slam':
        this.#armL.kick(9.5);
        this.#armR.kick(9.5);
        this.#squash.kick(1.6);
        this.#shiftY.kick(-1.6);
        break;
      case 'hop':
        this.#squash.kick(3 * bounce);
        this.#shiftY.kick(1.8);
        this.#hairY.kick(3);
        break;
      case 'recoil':
        this.#squash.kick(-2.4);
        this.#lean.kick(-1.6 * Math.sign(this.root.position.x || 1));
        this.#shiftY.kick(1.5);
        break;
      case 'tap':
        this.#tap = 1.4;
        break;
      case 'lean':
        this.#shiftY.kick(-1);
        this.#squash.kick(1);
        break;
    }
  }

  flash(color: THREE.ColorRepresentation, amount = 0.75): void {
    (this.#uniforms['uFlashColor']!.value as THREE.Color).set(color);
    this.#flash.value = amount;
    this.#flash.velocity = 0;
  }

  /** Fora de jogo: perde a cor e afunda-se na cadeira, mas continua a assistir. */
  slump(out: boolean): void {
    this.#slumped = out;
    this.#grey.target = out ? 0.82 : 0;
    this.#shiftY.target = out ? -0.3 : 0;
  }

  /** Luz ambiente da sala sobre a pintura. */
  relight(key: THREE.Color, fill: THREE.Color, rim: THREE.Color, side: number, level: number): void {
    (this.#uniforms['uAmbient']!.value as THREE.Color).setRGB(0.66, 0.62, 0.66).multiplyScalar(level);
    (this.#uniforms['uKey']!.value as THREE.Color).copy(key).multiplyScalar(level);
    (this.#uniforms['uFill']!.value as THREE.Color).copy(fill).multiplyScalar(level);
    (this.#uniforms['uRim']!.value as THREE.Color).copy(rim).multiplyScalar(level);
    (this.#uniforms['uRimDir']!.value as THREE.Vector2).set(0.85 * side, 0.5);
  }

  /** Por baixo do queixo: os balões saem daqui e nunca tapam a cara. */
  chin(target: THREE.Vector3): THREE.Vector3 {
    return this.surface.localToWorld(target.set(this.#shiftX.value, PUPPET_SIZE * 0.545, 0.4));
  }

  /** Posição da boca no mundo. */
  head(target: THREE.Vector3): THREE.Vector3 {
    return this.surface.localToWorld(target.set(this.#shiftX.value, PUPPET_SIZE * 0.79, 0.4));
  }

  update(dt: number, time: number): void {
    this.#time = time;
    // A sombra fica deitada no tampo mesmo quando a pintura se inclina.
    this.#contact.rotation.x = -Math.PI / 2 - this.root.rotation.x;
    const u = this.#uniforms;
    const { calm, sway } = this.character.body;
    const life = this.#slumped ? 0.4 : 1;
    const s = this.#seed;

    // Olhos primeiro, cabeça depois.
    this.#yaw.target = clamp(this.#gaze.x, -1, 1) * 0.8 + drift(time * 0.5, s) * 0.16 * life;
    this.#pitch.target = clamp(this.#gaze.y, -1, 1) * 0.7 + drift(time * 0.43, s + 4) * 0.12 * life;
    this.#shiftX.target = this.#gaze.x * 0.07 + drift(time * 0.35, s + 9) * 0.035 * sway * life;
    const nod = this.talking ? Math.sin(time * 11 + s) * 0.018 : 0;

    const before = this.#turn.value * 1.4 + this.#shiftX.value * 1.6 + this.#lean.value;
    const beforeY = this.#shiftY.value + this.#squash.value * 1.5;
    const turn = this.#turn.update(dt) + drift(time * 0.4, s + 2) * 0.022 * life;
    const shiftX = this.#shiftX.update(dt);
    const shiftY = this.#shiftY.update(dt) + nod;
    const lean = this.#lean.update(dt) + drift(time * 0.3, s + 6) * 0.035 * life;
    const squash = this.#squash.update(dt);
    const speed = (this.#turn.value * 1.4 + this.#shiftX.value * 1.6 + this.#lean.value - before) / Math.max(dt, 1e-3);
    const speedY = (this.#shiftY.value + this.#squash.value * 1.5 - beforeY) / Math.max(dt, 1e-3);
    this.#hair.kick(-speed * dt * 9 * sway);
    this.#hairY.kick(-speedY * dt * 5);

    // Dedos a tamborilar na mesa.
    if (this.#tap > 0) {
      this.#tap -= dt;
      if (Math.sin(time * 22) > 0.7) this.#armR.kick(0.45);
    }

    u['uTime']!.value = time + s * 3;
    u['uBreath']!.value = Math.sin((time * 1.55) / calm + s) * life;
    u['uTurn']!.value = turn;
    u['uYaw']!.value = this.#yaw.update(dt);
    u['uPitch']!.value = this.#pitch.update(dt);
    (u['uShift']!.value as THREE.Vector2).set(shiftX, shiftY);
    u['uLean']!.value = lean;
    u['uSquash']!.value = clamp(squash * 0.35, -0.14, 0.14);
    (u['uSway']!.value as THREE.Vector2).set(
      clamp(this.#hair.update(dt) * 0.5, -0.32, 0.32),
      clamp(this.#hairY.update(dt) * 0.25, -0.2, 0.2),
    );
    (u['uArms']!.value as THREE.Vector2).set(
      Math.max(-0.03, this.#armR.update(dt) * 0.75),
      Math.max(-0.03, this.#armL.update(dt) * 0.75),
    );
    u['uGrey']!.value = this.#grey.update(dt);
    u['uFlash']!.value = clamp(this.#flash.update(dt));

    this.#updateFace(dt, time);
  }

  #updateFace(dt: number, time: number): void {
    const face = this.#face;
    const speed = 1 - Math.exp((-dt * 13) / this.character.body.calm);
    for (const key of Object.keys(face) as (keyof Face)[]) face[key] += (this.#goal[key] - face[key]) * speed;

    this.#blinkAt -= dt;
    if (this.#blinkAt <= 0) {
      this.#blink = 0.17;
      this.#blinkAt = Math.random() < 0.18 ? 0.3 : 1.8 + Math.random() * 3.6 * this.character.body.calm;
    }
    this.#blink = Math.max(0, this.#blink - dt);
    const lid = this.#blink > 0 ? Math.abs(this.#blink / 0.17 - 0.5) * 2 : 1;

    const shown: Face = {
      ...face,
      lidL: face.lidL * lid,
      lidR: face.lidR * lid,
      lookX: clamp(face.lookX * 0.5 + this.#gaze.x * 0.9 + drift(time * 1.1, this.#seed + 20) * 0.08, -1.1, 1.1),
      lookY: clamp(face.lookY * 0.5 - this.#gaze.y * 0.9, -1, 1),
    };
    if (this.talking) {
      const beat = Math.abs(Math.sin(time * 12.5 + this.#seed) * Math.sin(time * 5.3));
      shown.open = Math.max(face.open * 0.6, 0.08 + beat * 0.55);
      shown.teeth = Math.min(shown.teeth, 0.4);
      shown.tongue = 0;
    }
    // As lágrimas e o suor animam-se sozinhos; o resto só se redesenha quando muda.
    const alive = shown.tears > 0.05 || shown.sweat > 0.05 || shown.vein > 0.05 || shown.sparkle > 0.05;
    if (!alive && this.#painted && same(this.#painted, shown)) return;
    this.#painted = shown;
    this.#painter.paint(shown, time);
    this.#faceTexture.needsUpdate = true;
  }

  dispose(): void {
    this.surface.geometry.dispose();
    this.material.dispose();
    (this.reflection.material as THREE.Material).dispose();
    this.#faceTexture.dispose();
  }
}

function same(a: Face, b: Face): boolean {
  for (const key of Object.keys(a) as (keyof Face)[]) if (Math.abs(a[key] - b[key]) > 0.012) return false;
  return true;
}

/** Malha com os pesos dos ossos em cada vértice, lidos do mapa pintado. */
function buildGeometry(rig: HTMLImageElement): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(PUPPET_SIZE, PUPPET_SIZE, SEGMENTS, SEGMENTS);
  geometry.translate(0, PUPPET_SIZE / 2, 0);
  const canvas = document.createElement('canvas');
  canvas.width = RIG_SIZE * 2;
  canvas.height = RIG_SIZE;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.drawImage(rig, 0, 0);
  const { data } = pen.getImageData(0, 0, RIG_SIZE * 2, RIG_SIZE);
  const uv = geometry.getAttribute('uv');
  const bones = new Float32Array(uv.count * 3);
  const limbs = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i++) {
    const x = Math.min(RIG_SIZE - 1, Math.round(uv.getX(i) * (RIG_SIZE - 1)));
    const y = Math.min(RIG_SIZE - 1, Math.round((1 - uv.getY(i)) * (RIG_SIZE - 1)));
    for (let c = 0; c < 3; c++) {
      bones[i * 3 + c] = data[(y * RIG_SIZE * 2 + x) * 4 + c]! / 255;
      limbs[i * 3 + c] = data[(y * RIG_SIZE * 2 + x + RIG_SIZE) * 4 + c]! / 255;
    }
  }
  geometry.setAttribute('bones', new THREE.BufferAttribute(bones, 3));
  geometry.setAttribute('limbs', new THREE.BufferAttribute(limbs, 3));
  return geometry;
}
