import Link from "next/link";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { ConceptsPanel } from "../concepts-panel";

export default async function RemunerationConceptsPage() {
  const company = await getCurrentCompanyContext();
  if (!company) {
    return <section className="worker-card worker-company-required"><h1>Empresa no disponible</h1></section>;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conceptos_remuneracion")
    .select("*")
    .eq("empresa_id", company.empresa_id)
    .order("nombre", { ascending: true });
  if (error) throw error;

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Remuneraciones</p>
          <h1>Conceptos de remuneración</h1>
          <p className="page-description">Configura haberes y descuentos automáticos o variables.</p>
        </div>
        <Link className="button button-secondary" href="/liquidaciones">Volver a liquidaciones</Link>
      </header>
      <ConceptsPanel
        concepts={(data ?? []).map((concept) => ({
          ...concept,
          monto_default: Number(concept.monto_default),
        }))}
      />
    </div>
  );
}
