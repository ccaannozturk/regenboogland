import { getBuses } from '@/audio/context';
import { env } from '@/core/env';
import { store } from '@/core/store';
import { requestMic } from '@/native/bridge';
import { noteOn } from './synth';
import type { InstrumentId, Voice } from './synth';
import { NoteTracker, WORKLET_SOURCE } from './pitch';

/**
 * The input layer of the music island: every way of playing a note ends up here as one event.
 *  touch (the on-screen piano), USB / Bluetooth MIDI (only after a tap on "Sluit piano aan"), microphone (only when a parent switched
 *  real-piano mode on in settings). Games listen with pianoInput.on(); the keyboard component shows pressed keys from the same events.
 */
export type NoteSource = 'touch' | 'midi' | 'mic' | 'auto';
export interface NoteEvent { midi: number; vel: number; on: boolean; source: NoteSource; at: number }
export type Link = 'none' | 'asking' | 'midi' | 'mic' | 'denied' | 'unsupported';

type Listener = (e: NoteEvent) => void;

interface MidiInputLike { id: string; name?: string | null; onmidimessage: ((e: { data: Uint8Array | null }) => void) | null }
interface MidiAccessLike { inputs: { forEach(fn: (i: MidiInputLike) => void): void; size: number }; onstatechange: ((e: unknown) => void) | null }

class PianoInput {
  private ls = new Set<Listener>();
  private statusLs = new Set<() => void>();
  link: Link = 'none';
  deviceNames: string[] = [];
  /** instrument used for sound that comes from MIDI */
  instrument: InstrumentId = 'piano';
  private held = new Map<number, Voice>();
  private midi: MidiAccessLike | null = null;
  private micStop: (() => void) | null = null;
  private tracker: NoteTracker | null = null;
  private suppressUntil = 0;

  on(fn: Listener): () => void { this.ls.add(fn); return () => { this.ls.delete(fn); }; }
  onStatus(fn: () => void): () => void { this.statusLs.add(fn); return () => { this.statusLs.delete(fn); }; }
  private setLink(l: Link): void { this.link = l; this.statusLs.forEach((f) => { try { f(); } catch { /* ignore */ } }); }

  emit(midi: number, on: boolean, source: NoteSource, vel = 0.8): void {
    if (source === 'mic' && performance.now() < this.suppressUntil) return;
    // what the app plays itself must not come back through the microphone
    if (on && (source === 'touch' || source === 'midi' || source === 'auto')) this.suppress(650);
    const e: NoteEvent = { midi, vel, on, source, at: performance.now() };
    this.ls.forEach((f) => { try { f(e); } catch { /* a listener must not break the others */ } });
    if (on && typeof window !== 'undefined') {
      const w = window as unknown as { __musicLog?: { midi: number; source: string }[] };
      if (w.__musicLog) w.__musicLog.push({ midi, source });
    }
  }

  /** ignore the microphone for a while (the app is playing something) */
  suppress(ms: number): void {
    this.suppressUntil = Math.max(this.suppressUntil, performance.now() + ms);
    if (this.tracker) this.tracker.suppress(ms / 1000);
  }
  private suppressSeq = 0;
  /** suppress until a promise ends, plus a tail; only the latest call may open the microphone again */
  suppressWhile(p: Promise<unknown>, tailMs = 450): void {
    this.suppress(60000);
    const my = ++this.suppressSeq;
    const clear = (): void => { if (my !== this.suppressSeq) return; this.suppressUntil = performance.now() + tailMs; if (this.tracker) this.tracker.suppress(tailMs / 1000); };
    void p.then(clear, clear);
  }

  /** real-piano mode switched on by a parent (settings.midi) */
  enabled(): boolean { return !!store.data.settings.midi; }

  /** a tap on "Sluit piano aan": try MIDI first, then the microphone */
  async connect(): Promise<Link> {
    if (this.link === 'midi' || this.link === 'mic') return this.link;
    this.setLink('asking');
    const nav = navigator as unknown as { requestMIDIAccess?: () => Promise<MidiAccessLike> };
    if (nav.requestMIDIAccess) {
      try {
        const acc = await nav.requestMIDIAccess();
        this.midi = acc;
        const attach = (): void => {
          const names: string[] = [];
          acc.inputs.forEach((inp) => {
            names.push(inp.name || inp.id);
            inp.onmidimessage = (ev) => { if (ev.data) this.onMidi(ev.data); };
          });
          this.deviceNames = names;
        };
        attach();
        acc.onstatechange = () => { attach(); if (this.deviceNames.length && this.link !== 'midi') this.setLink('midi'); };
        if (acc.inputs.size > 0) { this.setLink('midi'); return 'midi'; }
      } catch { /* no MIDI permission or no MIDI: try the microphone */ }
    }
    const ok = await this.startMic();
    if (ok) { this.setLink('mic'); return 'mic'; }
    this.setLink(this.link === 'asking' ? 'denied' : this.link);
    return this.link;
  }

  disconnect(): void {
    if (this.micStop) this.micStop();
    this.micStop = null;
    this.tracker = null;
    if (this.midi) { this.midi.inputs.forEach((i) => { i.onmidimessage = null; }); this.midi.onstatechange = null; }
    this.midi = null;
    this.held.forEach((v) => v.stop()); this.held.clear();
    this.deviceNames = [];
    this.setLink('none');
  }

  private onMidi(d: Uint8Array): void {
    if (!d || d.length < 2) return;
    const cmd = d[0] & 0xf0;
    const note = d[1];
    const vel = d.length > 2 ? d[2] : 0;
    if (cmd === 0x90 && vel > 0) {
      const old = this.held.get(note);
      if (old) old.stop(0.05);
      this.held.set(note, noteOn(this.instrument, note, Math.max(0.3, vel / 127)));
      this.emit(note, true, 'midi', vel / 127);
    } else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) {
      const v = this.held.get(note);
      if (v) { v.stop(0.3); this.held.delete(note); }
      this.emit(note, false, 'midi');
    }
  }

  /** microphone: AudioWorklet (blob module), ScriptProcessor as fallback. Returns false when not allowed. */
  private async startMic(): Promise<boolean> {
    if (!store.data.settings.midi) return false;
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) return false;
    requestMic();
    let stream: MediaStream;
    try {
      stream = await md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch { return false; }
    const b = getBuses();
    if (!b) { stream.getTracks().forEach((t) => t.stop()); return false; }
    const ctx = b.ctx;
    if (ctx.state !== 'running') { try { await ctx.resume(); } catch { /* ignore */ } }
    const tracker = new NoteTracker(ctx.sampleRate);
    this.tracker = tracker;
    const src = ctx.createMediaStreamSource(stream);
    const sink = ctx.createGain();
    sink.gain.value = 0;
    sink.connect(ctx.destination);
    const onSamples = (x: Float32Array): void => {
      for (const o of tracker.push(x)) this.emit(o.midi, true, 'mic', Math.min(1, 0.3 + o.rms * 4));
    };
    let node: AudioNode | null = null;
    let url = '';
    try {
      if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }));
        await ctx.audioWorklet.addModule(url);
        const wn = new AudioWorkletNode(ctx, 'rb-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
        wn.port.onmessage = (ev: MessageEvent) => onSamples(ev.data as Float32Array);
        src.connect(wn); wn.connect(sink);
        node = wn;
      }
    } catch { node = null; }
    if (!node) {
      const sp = ctx.createScriptProcessor(1024, 1, 1);
      sp.onaudioprocess = (ev) => { onSamples(new Float32Array(ev.inputBuffer.getChannelData(0))); };
      src.connect(sp); sp.connect(sink);
      node = sp;
    }
    this.micStop = () => {
      try { src.disconnect(); node && node.disconnect(); sink.disconnect(); } catch { /* done */ }
      stream.getTracks().forEach((t) => t.stop());
      if (url) URL.revokeObjectURL(url);
    };
    return true;
  }

  /** is the sound of a note played by the app itself for this source? (touch yes, MIDI yes, microphone no: the piano sounds) */
  appSounds(source: NoteSource): boolean { return source !== 'mic'; }
}

export const pianoInput = new PianoInput();
void env;
