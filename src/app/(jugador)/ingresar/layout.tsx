import type { ReactNode } from "react";
import { Suspense } from "react";

export default function IngresarLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="p-6 text-sm text-slate-300">Cargando...</div>}>{children}</Suspense>;
}
