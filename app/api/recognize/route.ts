import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export const runtime = "nodejs";

interface AcrTrack {
  title?: string;
  artists?: { name?: string }[];
  album?: { name?: string };
  external_metadata?: {
    youtube?: { vid?: string };
    spotify?: { track?: { id?: string }; album?: { id?: string } };
  };
}

function buildAcrSignature(accessKey: string, accessSecret: string, timestamp: number): string {
  const stringToSign = ["POST", "/v1/identify", accessKey, "audio", "1", timestamp].join("\n");
  return crypto.createHmac("sha1", accessSecret).update(stringToSign, "utf8").digest("base64");
}

async function identifyWithAcr(buffer: Buffer, host: string, accessKey: string, accessSecret: string): Promise<unknown> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = buildAcrSignature(accessKey, accessSecret, timestamp);
  const form = new FormData();
  form.append("sample", new Blob([new Uint8Array(buffer)], { type: "audio/webm" }), "audio.webm");
  form.append("access_key", accessKey);
  form.append("data_type", "audio");
  form.append("signature_version", "1");
  form.append("signature", signature);
  form.append("sample_bytes", String(buffer.length));
  form.append("timestamp", String(timestamp));
  form.append("audio_format", "webm");
  form.append("sample_rate", "48000");
  form.append("audio_channels", "1");
  const url = `https://${host.replace(/^https?:\/\//, "")}/v1/identify`;
  const res = await fetch(url, {
    method: "POST",
    body: form,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`ACRCloud HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`ACRCloud invalid JSON: ${text.slice(0, 200)}`);
  }
}

export async function POST(request: NextRequest) {
  const rawHost = process.env.ACR_HOST;
  const accessKey = process.env.ACR_ACCESS_KEY;
  const accessSecret = process.env.ACR_ACCESS_SECRET;
  const host = rawHost?.replace(/^https?:\/\//, "").trim();
  if (!host || !accessKey || !accessSecret) {
    return NextResponse.json(
      {
        success: false,
        error: "חסרים משתני סביבה. העתק את .env.local.example ל-.env.local ומלא ACR_HOST, ACR_ACCESS_KEY, ACR_ACCESS_SECRET.",
      },
      { status: 503 }
    );
  }
  try {
    const formData = await request.formData();
    const file = formData.get("audio") as File | null;
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { success: false, error: "Missing or invalid audio file" },
        { status: 400 }
      );
    }
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length === 0) {
      return NextResponse.json(
        { success: false, error: "Empty audio file" },
        { status: 400 }
      );
    }
    const metadata = await identifyWithAcr(buffer, host, accessKey, accessSecret);
    if (process.env.NODE_ENV === "development") {
      console.log("[recognize] ACRCloud raw response:", JSON.stringify(metadata, null, 2));
    }
    const status = (metadata as { status?: { code?: number; msg?: string } })?.status;
    if (status?.code !== 0 && status?.code !== 1001) {
      return NextResponse.json({
        success: false,
        code: status?.code ?? -1,
        error: status?.msg ?? "Recognition failed",
        raw: metadata,
      });
    }
    const meta = (metadata as { metadata?: { music?: unknown[]; humming?: unknown[] } })?.metadata;
    const list = meta?.music ?? meta?.humming;
    const items = Array.isArray(list) ? list.slice(0, 3) : [];
    if (items.length === 0) {
      return NextResponse.json({
        success: true,
        found: false,
        message: "לא זוהה, נסה שוב",
        raw: metadata,
      });
    }
    const toCandidate = (t: unknown) => {
      const track: AcrTrack = (t as AcrTrack) ?? {};
      const youtubeVid = track.external_metadata?.youtube?.vid;
      const spotifyTrackId = track.external_metadata?.spotify?.track?.id;
      return {
        title: track.title ?? "",
        artist: track.artists?.[0]?.name ?? "",
        album: track.album?.name,
        youtube_url: youtubeVid ? `https://www.youtube.com/watch?v=${youtubeVid}` : undefined,
        spotify_url: spotifyTrackId ? `https://open.spotify.com/track/${spotifyTrackId}` : undefined,
        score: (t as { score?: string | number })?.score,
      };
    };
    const candidates = items.map(toCandidate);
    const first = candidates[0];
    return NextResponse.json({
      success: true,
      found: true,
      title: first.title,
      artist: first.artist,
      album: first.album,
      youtube_url: first.youtube_url,
      spotify_url: first.spotify_url,
      candidates,
      raw: metadata,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (process.env.NODE_ENV === "development") {
      console.error("[recognize] Error:", err);
    }
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
