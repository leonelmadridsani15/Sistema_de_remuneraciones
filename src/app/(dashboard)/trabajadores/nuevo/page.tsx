import Link from "next/link";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { WorkerForm } from "../worker-form";

export default async function NuevoTrabajadorPage() {
  const companyContext = await getCurrentCompanyContext();

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Trabajadores</p>
          <h1>Nuevo trabajador</h1>
          <p className="page-description">
            Registra la información personal, previsional y bancaria.
          </p>
        </div>
        <Link className="button button-secondary" href="/dashboard/trabajadores">
          Volver al listado
        </Link>
      </header>
      {companyContext ? (
        <WorkerForm />
      ) : (
        <section className="worker-card worker-company-required">
          <h2>Selecciona una empresa</h2>
          <p>Elige una empresa activa en el menú lateral antes de crear trabajadores.</p>
        </section>
      )}
    </div>
  );
}
