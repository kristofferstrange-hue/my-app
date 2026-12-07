/**
 * A tiny stand-in for the Web Audio `AudioContext`, for unit tests (ENH-0030). Records every
 * oscillator (frequency, start, stop) and gain node, so tests can check what was scheduled.
 */
export interface FakeOscillator {
  type: string;
  freq: number;
  start: number;
  stop: number;
  dest: unknown;
}

export interface FakeGain {
  values: number[];
  connectedTo: unknown[];
  disconnected: boolean;
}

export class FakeAudioContext {
  currentTime = 0;
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  readonly destination = { name: 'destination' };
  readonly oscillators: FakeOscillator[] = [];
  readonly gains: FakeGain[] = [];
  resumed = 0;

  resume() {
    this.resumed++;
    this.state = 'running';
    return Promise.resolve();
  }

  createGain() {
    const record: FakeGain = { values: [], connectedTo: [], disconnected: false };
    this.gains.push(record);
    const param = {
      value: 1,
      setValueAtTime: (v: number) => record.values.push(v),
      linearRampToValueAtTime: (v: number) => record.values.push(v),
      exponentialRampToValueAtTime: (v: number) => record.values.push(v),
    };
    const node = {
      record,
      gain: param,
      connect: (to: unknown) => record.connectedTo.push(to),
      disconnect: () => {
        record.disconnected = true;
      },
    };
    return node;
  }

  createOscillator() {
    const record: FakeOscillator = { type: 'sine', freq: 0, start: NaN, stop: NaN, dest: null };
    this.oscillators.push(record);
    return {
      set type(v: string) {
        record.type = v;
      },
      frequency: { setValueAtTime: (v: number) => (record.freq = v) },
      connect: (to: unknown) => {
        record.dest = to;
      },
      start: (t: number) => (record.start = t),
      stop: (t: number) => (record.stop = t),
    };
  }
}

/** Casts the fake for code that expects the real thing. */
export const asAudioContext = (fake: FakeAudioContext) => fake as unknown as AudioContext;
