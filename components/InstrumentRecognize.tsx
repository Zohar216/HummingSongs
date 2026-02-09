"use client";

import { useCallback, useRef, useState } from "react";
import type { RecognizeResponse } from "@/app/types/recognize";
import PitchBar from "./PitchBar";
import Piano from "./Piano";
import YouTubePlayer from "./YouTubePlayer";

type InstrumentType = "bar" | "piano";

export default function InstrumentRecognize() {
  const [instrument, setInstrument] = useState<InstrumentType>("bar");
  const [recording, setRecording] = useState(false);
  const [status, setStatus] = useState<"idle" | "recording" | "uploading" | "done">("idle");
  const [result, setResult] = useState<RecognizeResponse | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const onRecordStreamReady = useCallback((stream: MediaStream) => {
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 128000 });
    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      if (blob.size < 1000) {
        setError("ההקלטה קצרה מדי. נגן לפחות כמה צלילים.");
        setStatus("idle");
        setRecording(false);
        return;
      }
      setStatus("uploading");
      setRecording(false);
      try {
        const formData = new FormData();
        formData.append("audio", blob, "recording.webm");
        const res = await fetch("/api/recognize", { method: "POST", body: formData });
        let data: RecognizeResponse;
        try {
          data = await res.json();
        } catch {
          setError("שגיאה בשרת");
          setResult(null);
          setStatus("done");
          return;
        }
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
  }, []);

  const startRecording = useCallback(() => {
    setError(null);
    setResult(null);
    setStatus("recording");
    setRecording(true);
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    } else {
      setRecording(false);
      setStatus("idle");
    }
  }, []);

  const reset = useCallback(() => {
    setStatus("idle");
    setResult(null);
    setSelectedIndex(0);
    setError(null);
  }, []);

  const candidates = result?.success && result.found && result.candidates ? result.candidates : [];
  const current = candidates.length > 0 ? candidates[selectedIndex] ?? candidates[0] : (result?.success && result.found ? { title: result.title ?? "", artist: result.artist ?? "", album: result.album, youtube_url: result.youtube_url, spotify_url: result.spotify_url } : null);

  return (
    <div className="w-full max-w-2xl mx-auto space-y-6">
      <div className="flex gap-2 p-1 rounded-xl bg-slate-100">
        <button
          type="button"
          disabled={status === "recording"}
          onClick={() => setInstrument("bar")}
          className={`flex-1 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50 ${instrument === "bar" ? "bg-white shadow text-slate-800" : "text-slate-600 hover:text-slate-800"}`}
        >
          פס צלילים
        </button>
        <button
          type="button"
          disabled={status === "recording"}
          onClick={() => setInstrument("piano")}
          className={`flex-1 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50 ${instrument === "piano" ? "bg-white shadow text-slate-800" : "text-slate-600 hover:text-slate-800"}`}
        >
          פסנתר
        </button>
      </div>
      {instrument === "bar" ? (
        <PitchBar recording={recording} onRecordStreamReady={onRecordStreamReady} />
      ) : (
        <Piano recording={recording} onRecordStreamReady={onRecordStreamReady} />
      )}
      {status === "idle" && (
        <button
          type="button"
          onClick={startRecording}
          className="w-full py-4 rounded-2xl bg-indigo-600 text-white font-semibold text-lg shadow-lg hover:bg-indigo-700 transition"
        >
          התחל להקליט ונגן את השיר
        </button>
      )}
      {status === "recording" && (
        <>
          <p className="text-center text-slate-500 text-sm">בהקלטה הצליל הופך לזמזום — מתאים יותר לזיהוי שיר</p>
          <button
            type="button"
            onClick={stopRecording}
            className="w-full py-4 rounded-2xl bg-red-500 text-white font-semibold text-lg shadow-lg hover:bg-red-600 transition"
          >
            עצור וזהה שיר
          </button>
        </>
      )}
      {status === "uploading" && (
        <div className="flex flex-col items-center gap-2 py-4">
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
                  <a href={current.spotify_url} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm hover:bg-green-700">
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
            נגן שוב
          </button>
        </div>
      )}
    </div>
  );
}
