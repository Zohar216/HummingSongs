import Link from "next/link";
import Recorder from "@/components/Recorder";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4">
      <Link href="/instrument" className="absolute top-4 left-4 text-slate-500 hover:text-slate-700 text-sm">
        כלי נגינה →
      </Link>
      <h1 className="text-3xl font-bold text-slate-800 mb-2">זיהוי שיר בזמזום</h1>
      <p className="text-slate-500 mb-8">הקליט זמזום או שירה וקבל זיהוי שיר</p>
      <Recorder />
    </main>
  );
}
