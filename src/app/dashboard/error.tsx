"use client";
import { RotateCw, TriangleAlert } from "lucide-react";

export default function DashError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto grid max-w-lg place-items-center gap-4 py-20 text-center" role="alert">
      <span className="grid size-12 place-items-center rounded-xl bg-danger-soft text-danger"><TriangleAlert className="size-6" aria-hidden /></span>
      <div>
        <h1>Qualcosa non ha funzionato</h1>
        <p className="mt-2 text-[13.5px] text-muted">{error.message || "Errore imprevisto."}{error.digest ? ` (codice ${error.digest})` : ""}</p>
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" onClick={reset}><RotateCw aria-hidden />Riprova</button>
        <a className="btn btn-secondary" href="/dashboard">Torna alla panoramica</a>
      </div>
    </div>
  );
}
