"use client";

type Props = {
  url: string;
};

function extractVideoId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") {
      return u.pathname.slice(1) || null;
    }
    if (u.hostname.includes("youtube.com")) {
      const id = u.searchParams.get("v");
      if (id) {
        return id;
      }
      const paths = u.pathname.split("/");
      const last = paths[paths.length - 1];
      return last || null;
    }
    return null;
  } catch {
    return null;
  }
}

export default function YouTubePlayer({ url }: Props) {
  const videoId = extractVideoId(url);
  if (!videoId) {
    return null;
  }
  const src = `https://www.youtube.com/embed/${videoId}?autoplay=1`;
  return (
    <div className="w-full mt-4">
      <div className="relative w-full overflow-hidden rounded-2xl aspect-video">
        <iframe
          src={src}
          title="YouTube player"
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    </div>
  );
}

