/** Tempo, molas e curvas. Tudo o que se mexe em cena passa por aqui. */

export const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const ease = {
  linear: (t: number) => t,
  in: (t: number) => t * t * t,
  out: (t: number) => 1 - (1 - t) ** 3,
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  /** Passa do ponto e volta. */
  back: (t: number) => 1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2,
  /** Queda com pancada seca no fim. */
  slam: (t: number) => t ** 4,
  elastic: (t: number) =>
    t === 0 || t === 1 ? t : 2 ** (-9 * t) * Math.sin((t * 8 - 0.75) * ((2 * Math.PI) / 3)) + 1,
} as const;

export type Ease = (t: number) => number;

export interface Tween {
  readonly done: Promise<void>;
  stop(): void;
}

interface Running {
  time: number;
  readonly duration: number;
  readonly ease: Ease;
  readonly step: (value: number) => void;
  readonly finish: () => void;
}

/** Relógio da cena. A velocidade do jogo acelera as animações, mas não a respiração das personagens. */
export class Timeline {
  pace = 1;
  /** Paragem breve no momento do impacto. */
  #freeze = 0;
  #running: Running[] = [];

  tween(seconds: number, curve: Ease, step: (value: number) => void): Tween {
    let finish!: () => void;
    const done = new Promise<void>((resolve) => (finish = resolve));
    const item: Running = { time: 0, duration: Math.max(1e-4, seconds), ease: curve, step, finish };
    this.#running.push(item);
    step(curve(0));
    return {
      done,
      stop: () => {
        this.#running = this.#running.filter((other) => other !== item);
        finish();
      },
    };
  }

  wait(seconds: number): Promise<void> {
    return this.tween(seconds, ease.linear, () => {}).done;
  }

  after(seconds: number, action: () => void): void {
    void this.wait(seconds).then(action);
  }

  freeze(seconds: number): void {
    this.#freeze = Math.max(this.#freeze, seconds / this.pace);
  }

  update(dt: number): void {
    if (this.#freeze > 0) {
      this.#freeze -= dt;
      return;
    }
    const step = dt * this.pace;
    for (const item of [...this.#running]) {
      item.time += step;
      const t = Math.min(1, item.time / item.duration);
      item.step(item.ease(t));
      if (t === 1) {
        this.#running = this.#running.filter((other) => other !== item);
        item.finish();
      }
    }
  }
}

/** Mola amortecida: chega ao alvo com inércia, sem cortes. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  readonly #stiffness: number;
  readonly #damping: number;

  constructor(value: number, stiffness = 120, damping = 14) {
    this.value = value;
    this.target = value;
    this.#stiffness = stiffness;
    this.#damping = damping;
  }

  update(dt: number): number {
    const steps = Math.ceil(dt / 0.012);
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.velocity += ((this.target - this.value) * this.#stiffness - this.velocity * this.#damping) * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }

  kick(velocity: number): void {
    this.velocity += velocity;
  }
}

/**
 * Quanto do caminho fazer num passo: 0 não anda, 1 chega logo. Com pressa infinita (a cabeça que segue
 * os olhos sem esperar), um passo de zero segundos dava `0 × Infinity` — NaN — e o valor nunca mais voltava.
 */
export function approach(dt: number, rate: number): number {
  if (!(dt > 0)) return 0;
  if (rate === Infinity) return 1;
  const step = 1 - Math.exp(-dt * rate);
  return Number.isFinite(step) ? clamp(step) : 0;
}

/** Ruído suave e contínuo, entre -1 e 1. */
export function drift(time: number, seed: number): number {
  return (
    Math.sin(time * 0.71 + seed * 12.9) * 0.5 +
    Math.sin(time * 1.37 + seed * 78.2) * 0.3 +
    Math.sin(time * 2.63 + seed * 37.7) * 0.2
  );
}
