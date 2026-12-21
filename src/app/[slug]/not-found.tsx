import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Complejo no disponible | PadelCentral",
  robots: { index: false, follow: false },
};

export default function ClubPublicNotFound() {
  return (
    <div className="space-y-3 py-10">
      <h1 className="text-2xl font-semibold">No encontramos ese complejo</h1>
      <p className="text-slate-300">Puede que la página no esté publicada o que el enlace haya cambiado.</p>
      <Link href="/jugar" className="inline-flex rounded-full bg-lime-400 px-4 py-2 text-sm font-semibold text-slate-950">
        Buscar complejos
      </Link>
    </div>
  );
}
