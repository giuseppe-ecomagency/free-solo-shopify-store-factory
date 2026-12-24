import Link from "next/link";
import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/ui";

export default function NotFound() {
  return <div className="py-16"><h1 className="sr-only">Pagina o progetto non trovato</h1><EmptyState icon={<SearchX />} title="Pagina o progetto non trovato" description="Potrebbe essere stato eliminato oppure il link non è corretto." action={<Link className="btn btn-primary" href="/dashboard/projects">Vai ai progetti</Link>} /></div>;
}
