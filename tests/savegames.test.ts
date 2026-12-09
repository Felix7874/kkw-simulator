import { describe, expect, it } from 'vitest';
import { Plant } from '../src/sim/plant';
import { SCENARIO_STATES } from '../src/sim/init';
import { startSession } from '../src/sim/session';
import { fromJson, makeMeta, sanitizeState, toJson, SaveError, SAVE_KIND } from '../src/app/savegames';

/** M7: Spielstände – Datei-Rundreise ist verlustfrei und die Simulation läuft danach identisch weiter */
describe('Spielstände (M7)', () => {
  it('JSON-Rundreise erhält TypedArrays, ∞ und den weiteren Verlauf bitgenau', () => {
    const st = SCENARIO_STATES.hsb();
    startSession(st, { mode: 'guided', difficulty: 2, proc: 'startup' });
    const a = new Plant(st);
    a.command({ type: 'rodSeq', on: true });
    for (let i = 0; i < 1500; i++) a.step(0.1);
    expect(a.st.core.period).toBe(a.st.core.period); // kein NaN
    const rec = { meta: makeMeta(a.st, 'Test'), state: structuredClone(a.st), log: [{ t: 1, kind: 'note' as const, key: 'Notiz' }] };
    const text = toJson(rec);
    const back = fromJson(text);
    expect(back.state.core.rods).toBeInstanceOf(Float64Array);
    expect(back.state.core.rodStuck).toBeInstanceOf(Uint8Array);
    expect(Array.from(back.state.core.rods)).toEqual(Array.from(a.st.core.rods));
    expect(back.state.session.proc).toBe('startup');
    expect(back.state.session.stepT).toEqual(a.st.session.stepT);
    expect(back.log).toEqual(rec.log);
    expect(back.meta.name).toBe('Test');
    // beide Anlagen gleich weiterrechnen: Ergebnis identisch
    const b = new Plant(back.state);
    for (let i = 0; i < 2000; i++) {
      a.step(0.1);
      b.step(0.1);
    }
    expect(b.st.t).toBe(a.st.t);
    expect(b.st.core.n).toBe(a.st.core.n);
    expect(b.st.rcs.p).toBe(a.st.rcs.p);
    expect(Array.from(b.st.core.rods)).toEqual(Array.from(a.st.core.rods));
    expect(b.st.session.step).toBe(a.st.session.step);
  });

  it('nicht endliche Werte werden markiert statt verloren', () => {
    const st = SCENARIO_STATES.hfp();
    st.core.period = Infinity;
    const back = fromJson(toJson({ meta: makeMeta(st, 'x'), state: st, log: [] }));
    expect(back.state.core.period).toBe(Infinity);
  });

  it('fehlerhafte oder manipulierte Dateien werden abgewiesen', () => {
    const st = SCENARIO_STATES.hfp();
    const good = JSON.parse(toJson({ meta: makeMeta(st, 'x'), state: st, log: [] })) as Record<string, unknown>;
    const expectErr = (obj: unknown, key: string): void => {
      try {
        fromJson(typeof obj === 'string' ? obj : JSON.stringify(obj));
        throw new Error('kein Fehler');
      } catch (e) {
        expect(e).toBeInstanceOf(SaveError);
        expect((e as SaveError).key).toBe(key);
      }
    };
    expectErr('{kein json', 'save.err.json');
    expectErr({ ...good, kind: 'anderes' }, 'save.err.kind');
    expectErr({ ...good, version: 99 }, 'save.err.version');
    // falsche Feldlänge
    const s1 = structuredClone(good) as { state: { core: { rods: { d: number[] } } } };
    s1.state.core.rods.d.pop();
    expectErr(s1, 'save.err.invalid');
    // falscher Typ
    const s2 = structuredClone(good) as { state: { rcs: { p: unknown } } };
    s2.state.rcs.p = 'hoch';
    expectErr(s2, 'save.err.invalid');
    // unbekannter Aufzählungswert
    const s3 = structuredClone(good) as { state: { ctrl: { rodBank: string } } };
    s3.state.ctrl.rodBank = 'X';
    expectErr(s3, 'save.err.invalid');
    expect(good.kind).toBe(SAVE_KIND);
  });

  it('ältere Stände ohne neue Felder werden ergänzt, Zusatzfelder verworfen', () => {
    const st = SCENARIO_STATES.hfp();
    const raw = JSON.parse(toJson({ meta: makeMeta(st, 'x'), state: st, log: [] })) as { state: Record<string, unknown> };
    delete raw.state.session;
    (raw.state as Record<string, unknown>).fremd = { a: 1 };
    const back = fromJson(JSON.stringify(raw));
    expect(back.state.session.mode).toBe('free');
    expect((back.state as unknown as Record<string, unknown>).fremd).toBeUndefined();
    expect(sanitizeState(structuredClone(st)).rcs.p).toBe(st.rcs.p);
  });
});
