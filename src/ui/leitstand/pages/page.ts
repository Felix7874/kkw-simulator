import type { Command } from '../../../sim/commands';
import type { SimFrame, TrendPoint } from '../../../sim/frame';

/** gemeinsamer Kontext aller Leitstandsbilder */
export interface LsContext {
  send: (c: Command) => void;
  /** Trendpuffer: 1 Hz (≈ 1 h) und verdichtet (30 s, ≈ 24 h) */
  trend: readonly TrendPoint[];
  trendLong: readonly TrendPoint[];
  /** Bedienfenster für ein Symbol öffnen */
  faceplate: (id: string, anchor: DOMRect) => void;
}

export interface Page {
  readonly id: string;
  readonly el: HTMLElement;
  update(f: SimFrame): void;
  relabel?(): void;
  /** Bild wird sichtbar/unsichtbar */
  show?(visible: boolean): void;
}
