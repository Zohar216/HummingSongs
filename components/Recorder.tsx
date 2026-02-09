"use client";

import { useCallback, useRef, useState } from "react";
import type { RecognizeResponse } from "@/app/types/recognize";
import YouTubePlayer from "./YouTubePlayer";

const RECORD_MAX_MS = 15000;
const RECORD_MIN_MS = 8000;

export default function Recorder() {
  const [status, setStatus] = useState<"idle" | "recording" | "uploading" | "done">("idle");
  const [result, setResult] = useState<RecognizeResponse | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setSecondsLeft(0);
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);
    setResult(null);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 48000,
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 128000,
      });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 1000) {
          setError("ההקלטה קצרה מדי. נסה שוב.");
          setStatus("idle");
          return;
        }
        setStatus("uploading");
        try {
          const formData = new FormData();
          formData.append("audio", blob, "recording.webm");
          const res = await fetch("/api/recognize", {
            method: "POST",
            body: formData,
          });
          let data: RecognizeResponse;
          try {
            data = await res.json();
          } catch {
            setError("שגיאה בשרת");
            setResult(null);
            setStatus("done");
            return;
          }
          console.log("ACR response", data);
          if (!res.ok) {
            setError((data as { error?: string }).error ?? "שגיאה בשרת");
            setResult(null);
          } else {
            setResult(data);
          }
        } catch (e) {
          setError(e instanceof Error ? e.message : "שגיאת רשת");
          setResult(null);
        }
        setStatus("done");
      };
      recorder.start(100);
      setStatus("recording");
      const startTime = Date.now();
      const updateTimer = () => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const left = Math.max(0, Math.ceil(RECORD_MAX_MS / 1000) - elapsed);
        setSecondsLeft(left);
        if (left <= 0) stopRecording();
      };
      updateTimer();
      timerRef.current = setInterval(updateTimer, 500);
    } catch (e) {
      setError(
        e instanceof Error && e.name === "NotAllowedError"
          ? "נדרשת הרשאת מיקרופון"
          : e instanceof Error ? e.message : "לא ניתן לגשת למיקרופון"
      );
      setStatus("idle");
    }
  }, [stopRecording]);

  const handleStop = useCallback(() => {
    const durationSec = RECORD_MAX_MS / 1000 - secondsLeft;
    if (durationSec < RECORD_MIN_MS / 1000) {
      setError(`הקלט לפחות ${RECORD_MIN_MS / 1000} שניות לפני עצירה.`);
      return;
    }
    stopRecording();
  }, [secondsLeft, stopRecording]);

  const reset = useCallback(() => {
    setStatus("idle");
    setResult(null);
    setSelectedIndex(0);
    setError(null);
  }, []);

  const candidates = result?.success && result.found && result.candidates ? result.candidates : [];
  const current = candidates.length > 0 ? candidates[selectedIndex] ?? candidates[0] : (result?.success && result.found ? { title: result.title ?? "", artist: result.artist ?? "", album: result.album, youtube_url: result.youtube_url, spotify_url: result.spotify_url } : null);

  return (
    <div className="flex flex-col items-center gap-6 max-w-lg mx-auto p-6">
      <p className="text-slate-600 text-center text-sm">
        זמזם 8–12 שניות ברור, ללא רעש רקע
      </p>
      {status === "idle" && (
        <button
          type="button"
          onClick={startRecording}
          className="px-8 py-4 rounded-2xl bg-indigo-600 text-white font-semibold text-lg shadow-lg hover:bg-indigo-700 transition"
        >
          התחל לזמזם
        </button>
      )}
      {status === "recording" && (
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-red-500 animate-pulse" />
          <span className="text-slate-700 font-medium">
            מקליט... ({secondsLeft} שניות לעצירה אוטומטית)
          </span>
          <button
            type="button"
            onClick={handleStop}
            className="px-6 py-3 rounded-xl bg-slate-200 text-slate-800 font-medium hover:bg-slate-300 transition"
          >
            עצור והכר
          </button>
        </div>
      )}
      {status === "uploading" && (
        <div className="flex flex-col items-center gap-2">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-600">מחפש את השיר...</span>
        </div>
      )}
      {error && (
        <div className="w-full p-4 rounded-xl bg-red-50 text-red-800 text-center">
          {error}
        </div>
      )}
      {status === "done" && result && (
        <div className="w-full space-y-4">
          {result.success && result.found && current ? (
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              {candidates.length > 1 && (
                <div className="flex flex-wrap gap-1 pb-2 border-b border-slate-200">
                  {candidates.map((c, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedIndex(i)}
                      className={`px-2 py-1 rounded text-sm ${i === selectedIndex ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-700 hover:bg-slate-300"}`}
                    >
                      {c.title} – {c.artist}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-xl font-bold text-slate-900">{current.title}</p>
              <p className="text-slate-600">{current.artist}</p>
              {current.album && <p className="text-slate-500 text-sm">{current.album}</p>}
              <div className="flex flex-wrap gap-2 pt-2">
                {current.spotify_url && (
                  <a
                    href={current.spotify_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm hover:bg-green-700"
                  >
                    Spotify
                  </a>
                )}
              </div>
              {current.youtube_url && <YouTubePlayer url={current.youtube_url} />}
            </div>
          ) : (
            <p className="text-center text-slate-600 py-2">
              {result.success ? result.message : (result as { message?: string }).message ?? "לא זוהה, נסה שוב"}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            className="w-full py-3 rounded-xl bg-slate-200 text-slate-800 font-medium hover:bg-slate-300 transition"
          >
            זמזם שוב
          </button>
        </div>
      )}
    </div>
  );
}
