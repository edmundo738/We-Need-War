// Director: eventos do motor -> game feel (referência: structure/gamefeel da branch f79268e0)
// Não decide regras. Só anima, com impacto, câmara e texto.
import type { StageHandle } from './stage';
import type { HouseId } from './types';

export interface JuiceEvent {
  kind: 'pair' | 'fail' | 'war' | 'win' | 'tribute' | 'resonance';
  house?: HouseId;
  combo?: number;
  text: string;
}

export class Director {
  private stage: StageHandle | null = null;
  private log: JuiceEvent[] = [];
  private listeners = new Set<(e: JuiceEvent) => void>();

  attach(stage: StageHandle) { this.stage = stage; }
  onJuice(fn: (e: JuiceEvent) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }

  emit(e: JuiceEvent) {
    this.log.push(e);
    this.listeners.forEach((fn) => fn(e));
    if (!this.stage) return;
    switch (e.kind) {
      case 'pair':
        this.stage.shake(0.18);
        if (e.house) this.stage.pulse(e.house);
        break;
      case 'fail':
        this.stage.shake(0.32);
        break;
      case 'war':
        this.stage.setMood('war');
        this.stage.shake(0.5);
        break;
      case 'resonance':
        this.stage.shake(0.4);
        if (e.house) this.stage.pulse(e.house);
        break;
      case 'win':
        this.stage.setMood('win');
        break;
      case 'tribute':
        this.stage.shake(0.25);
        break;
    }
  }

  getLog() { return [...this.log]; }
}
