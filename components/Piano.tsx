"use client";

import { useCallback, useEffect, useRef } from "react";

const A4 = 440;
function semitoneToFreq(semitone: number): number {
  return A4 * Math.pow(2, (semitone - 49) / 12);
}

const OCTAVE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BLACK_INDEX = new Set([1, 3, 6, 8, 10]);

function buildKeys(startSemitone: number, count: number): { id: string; name: string; freq: number; isBlack: boolean; whitePos: number }[] {
  const out: { id: string; name: string; freq: number; isBlack: boolean; whitePos: number }[] = [];
  let whiteIdx = 0;
  for (let i = 0; i < count; i++) {
    const st = startSemitone + i;
    const noteIndex = ((st % 12) + 12) % 12;
    const octave = Math.floor(st / 12) - 1;
    const name = `${OCTAVE[noteIndex]}${octave}`;
    const isBlack = BLACK_INDEX.has(noteIndex);
    const whitePos = isBlack ? whiteIdx - 0.5 : whiteIdx;
    if (!isBlack) whiteIdx++;
    out.push({ id: name, name, freq: semitoneToFreq(st), isBlack, whitePos });
  }
  return out;
}

const C3_SEMITONE = 36;
const KEYS = buildKeys(C3_SEMITONE, 25);
const WHITE_COUNT = 14;
const WHITE_KEYS = KEYS.filter((k) => !k.isBlack);
const DIGIT_TO_WHITE_INDEX: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, "6": 5, "7": 6, "8": 7, "9": 8, "0": 9 };

type Voice = { gainNode: GainNode; oscillators: OscillatorNode[] };

function playPianoNote(ctx: AudioContext, freq: number, dest: AudioNode, recordDest: MediaStreamAudioDestinationNode | null): Voice {
  const now = ctx.currentTime;
  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0, now);
  gainNode.gain.linearRampToValueAtTime(0.22, now + 0.008);
  gainNode.gain.setTargetAtTime(0.008, now + 0.02, 0.12);
  gainNode.connect(dest);
  if (recordDest) gainNode.connect(recordDest);

  const oscillators: OscillatorNode[] = [];
  const partials = [
    { f: 1, g: 1, type: "triangle" as OscillatorType },
    { f: 2.01, g: 0.35, type: "sine" as OscillatorType },
    { f: 3.02, g: 0.12, type: "sine" as OscillatorType },
  ];
  for (const p of partials) {
    const osc = ctx.createOscillator();
    osc.type = p.type;
    osc.frequency.value = freq * p.f;
    const partGain = ctx.createGain();
    partGain.gain.value = p.g;
    osc.connect(partGain);
    partGain.connect(gainNode);
    osc.start(now);
    oscillators.push(osc);
  }
  return { gainNode, oscillators };
}

function releasePianoNote(ctx: AudioContext, voice: Voice) {
  const now = ctx.currentTime;
  voice.gainNode.gain.cancelScheduledValues(now);
  voice.gainNode.gain.setTargetAtTime(0.001, now, 0.04);
  const stopAt = now + 0.08;
  voice.oscillators.forEach((osc) => {
    try {
      osc.stop(stopAt);
    } catch {}
  });
}

function playHumNote(ctx: AudioContext, freq: number, dest: AudioNode, recordDest: MediaStreamAudioDestinationNode | null): Voice {
  const now = ctx.currentTime;
  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0, now);
  gainNode.gain.linearRampToValueAtTime(0.2, now + 0.04);
  gainNode.connect(dest);
  if (recordDest) gainNode.connect(recordDest);
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = freq;
  osc.connect(gainNode);
  osc.start(now);
  return { gainNode, oscillators: [osc] };
}

function releaseHumNote(ctx: AudioContext, voice: Voice) {
  const now = ctx.currentTime;
  voice.gainNode.gain.cancelScheduledValues(now);
  voice.gainNode.gain.setTargetAtTime(0.001, now, 0.06);
  voice.oscillators.forEach((osc) => {
    try {
      osc.stop(now + 0.1);
    } catch {}
  });
}

type PianoProps = {
  recording?: boolean;
  onRecordStreamReady?: (stream: MediaStream) => void;
};

export default function Piano({ recording = false, onRecordStreamReady }: PianoProps) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const recordDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const voicesRef = useRef<Map<string, Voice>>(new Map());

  useEffect(() => {
    if (!recording) {
      recordDestinationRef.current = null;
      return;
    }
    const ctx = audioContextRef.current ?? new AudioContext();
    if (!audioContextRef.current) audioContextRef.current = ctx;
    const dest = ctx.createMediaStreamDestination();
    recordDestinationRef.current = dest;
    onRecordStreamReady?.(dest.stream);
    return () => {
      recordDestinationRef.current = null;
    };
  }, [recording, onRecordStreamReady]);

  const playNote = useCallback((freq: number, id: string) => {
    stopNote(id);
    try {
      const ctx = audioContextRef.current ?? new AudioContext();
      if (!audioContextRef.current) audioContextRef.current = ctx;
      const voice = recording
        ? playHumNote(ctx, freq, ctx.destination, recordDestinationRef.current)
        : playPianoNote(ctx, freq, ctx.destination, recordDestinationRef.current);
      voicesRef.current.set(id, voice);
    } catch {}
  }, [recording]);

  const stopNote = useCallback((id: string) => {
    const voice = voicesRef.current.get(id);
    if (voice) {
      const ctx = audioContextRef.current;
      if (ctx) (recording ? releaseHumNote : releasePianoNote)(ctx, voice);
      voicesRef.current.delete(id);
    }
  }, [recording]);

  const whiteKeys = WHITE_KEYS;
  const blackKeys = KEYS.filter((k) => k.isBlack);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const idx = DIGIT_TO_WHITE_INDEX[e.key];
      if (idx === undefined || e.repeat) return;
      if (idx >= WHITE_KEYS.length) return;
      e.preventDefault();
      const key = WHITE_KEYS[idx];
      playNote(key.freq, key.id);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const idx = DIGIT_TO_WHITE_INDEX[e.key];
      if (idx === undefined) return;
      if (idx >= WHITE_KEYS.length) return;
      e.preventDefault();
      stopNote(WHITE_KEYS[idx].id);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [playNote, stopNote]);

  return (
    <div className="w-full max-w-2xl mx-auto relative" style={{ height: 160 }}>
      <div className="flex relative h-full rounded-b-lg overflow-hidden border-2 border-slate-400 bg-slate-300">
        {whiteKeys.map((key) => (
          <button
            key={key.id}
            type="button"
            className="flex-1 min-w-0 h-full border-r border-slate-400 last:border-r-0 bg-white hover:bg-slate-100 active:bg-amber-100 focus:outline-none touch-none"
            onMouseDown={(e) => {
              e.preventDefault();
              playNote(key.freq, key.id);
            }}
            onMouseUp={() => stopNote(key.id)}
            onMouseLeave={() => stopNote(key.id)}
            onTouchStart={(e) => {
              e.preventDefault();
              playNote(key.freq, key.id);
            }}
            onTouchEnd={() => stopNote(key.id)}
          />
        ))}
      </div>
      <div className="absolute top-0 left-0 w-full h-[62%] pointer-events-none" style={{ zIndex: 1 }}>
        {blackKeys.map((key) => (
          <div
            key={key.id}
            className="absolute rounded-b-md shadow-lg cursor-pointer touch-none pointer-events-auto hover:bg-slate-800 active:bg-slate-900"
            style={{
              left: `calc(${(key.whitePos / WHITE_COUNT) * 100}% - 12px)`,
              width: 24,
              height: "100%",
              backgroundColor: "#111",
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              playNote(key.freq, key.id);
            }}
            onMouseUp={() => stopNote(key.id)}
            onMouseLeave={() => stopNote(key.id)}
            onTouchStart={(e) => {
              e.preventDefault();
              playNote(key.freq, key.id);
            }}
            onTouchEnd={() => stopNote(key.id)}
          />
        ))}
      </div>
      <div className="absolute bottom-1 left-0 right-0 flex justify-between px-1 text-[10px] text-slate-500">
        <span>C3</span>
        <span>C5</span>
      </div>
      <p className="text-center text-slate-500 text-xs mt-1">מקשי המספרים 1–0 מנגנים את 10 הקלידים הראשונים</p>
    </div>
  );
}
