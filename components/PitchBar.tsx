"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const FREQ_MIN = 65;
const FREQ_MAX = 1047;
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function freqToNote(freq: number): string {
  const A4 = 440;
  const semitones = 12 * Math.log2(freq / A4) + 49;
  const noteIndex = Math.round(semitones) % 12;
  const octave = Math.floor(semitones / 12) - 1;
  return `${NOTE_NAMES[(noteIndex + 12) % 12]}${octave}`;
}

type PitchBarProps = {
  recording?: boolean;
  onRecordStreamReady?: (stream: MediaStream) => void;
};

export default function PitchBar({ recording = false, onRecordStreamReady }: PitchBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [currentFreq, setCurrentFreq] = useState<number | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const recordDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);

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

  const getFrequency = useCallback((clientX: number): number => {
    const bar = barRef.current;
    if (!bar) return FREQ_MIN;
    const rect = bar.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return FREQ_MIN + (FREQ_MAX - FREQ_MIN) * x;
  }, []);

  const startTone = useCallback(
    (freq: number) => {
      try {
        const ctx = audioContextRef.current ?? new AudioContext();
        if (!audioContextRef.current) audioContextRef.current = ctx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const now = ctx.currentTime;
        if (recording) {
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.2, now + 0.04);
        } else {
          gain.gain.value = 0.2;
        }
        osc.type = "sine";
        osc.frequency.value = freq;
        osc.connect(gain);
        gain.connect(ctx.destination);
        if (recordDestinationRef.current) gain.connect(recordDestinationRef.current);
        osc.start();
        oscillatorRef.current = osc;
        gainRef.current = gain;
        setCurrentFreq(freq);
      } catch {
        setCurrentFreq(freq);
      }
    },
    [recording]
  );

  const stopTone = useCallback(() => {
    const osc = oscillatorRef.current;
    const gain = gainRef.current;
    const ctx = audioContextRef.current;
    if (recording && gain && ctx) {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.001, now, 0.06);
      if (osc) {
        try {
          osc.stop(now + 0.1);
        } catch {}
      }
    } else if (osc) {
      try {
        osc.stop();
      } catch {}
    }
    oscillatorRef.current = null;
    gainRef.current = null;
    setCurrentFreq(null);
  }, [recording]);

  const handleStart = useCallback(
    (clientX: number) => {
      const freq = getFrequency(clientX);
      startTone(freq);
    },
    [getFrequency, startTone]
  );

  const handleMove = useCallback(
    (clientX: number) => {
      if (!oscillatorRef.current) return;
      const freq = getFrequency(clientX);
      oscillatorRef.current.frequency.setTargetAtTime(freq, audioContextRef.current?.currentTime ?? 0, 0.02);
      setCurrentFreq(freq);
    },
    [getFrequency]
  );

  const handleEnd = useCallback(() => {
    stopTone();
  }, [stopTone]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      handleStart(e.clientX);
    },
    [handleStart]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.buttons === 1) handleMove(e.clientX);
    },
    [handleMove]
  );

  const handleMouseUp = useCallback(() => handleEnd(), [handleEnd]);
  const handleMouseLeave = useCallback(() => handleEnd(), [handleEnd]);

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const t = e.touches[0];
      if (t) handleStart(t.clientX);
    },
    [handleStart]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const t = e.touches[0];
      if (t) handleMove(t.clientX);
    },
    [handleMove]
  );

  const handleTouchEnd = useCallback(() => handleEnd(), [handleEnd]);

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      <div
        ref={barRef}
        role="slider"
        aria-label="פס גובה צליל"
        tabIndex={0}
        className="h-16 w-full rounded-2xl cursor-pointer select-none touch-none bg-gradient-to-r from-indigo-900 via-indigo-500 to-amber-400 shadow-lg border-2 border-slate-300 active:scale-[0.98] transition-transform"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      />
      <div className="flex justify-between text-xs text-slate-500 px-1">
        <span>נמוך</span>
        <span>גבוה</span>
      </div>
      {currentFreq !== null && (
        <p className="text-center text-slate-700 font-medium">
          {freqToNote(currentFreq)} · {Math.round(currentFreq)} Hz
        </p>
      )}
    </div>
  );
}
