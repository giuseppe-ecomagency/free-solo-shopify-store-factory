import type { Metadata } from "next";
import { Link2Off } from "lucide-react";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Pagina non disponibile" };

/**
 * Shown for unknown addresses and for preview links that were revoked, rotated or expired.
 * The reader is usually the client of a preview, not the operator: plain words, no link to the admin.
 */
export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl place-items-center px-5 py-16">
      <div className="w-full">
        <h1 className="sr-only">Pagina non disponibile</h1>
        <EmptyState
          icon={<Link2Off />}
          title="Questa pagina non è disponibile"
          description="Il link potrebbe essere scaduto, sostituito o non corretto. Se stavi aprendo un’anteprima, chiedi un nuovo link a chi te l’ha inviata."
        />
      </div>
    </main>
  );
}
