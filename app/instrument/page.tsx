import Link from "next/link";
import InstrumentRecognize from "@/components/InstrumentRecognize";

export default function InstrumentPage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4">
      <Link href="/" className="absolute top-4 right-4 text-slate-500 hover:text-slate-700 text-sm">
        ← חזרה לזיהוי שיר
      </Link>
      <h1 className="text-3xl font-bold text-slate-800 mb-2">נגן וזהה שיר</h1>
      <p className="text-slate-500 mb-8">התחל להקליט, נגן את המנגינה על הפס, ואז עצור וזהה</p>
      <InstrumentRecognize />
    </main>
  );
}
