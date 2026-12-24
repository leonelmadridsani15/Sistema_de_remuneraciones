import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import {
  absenceStatuses,
  absenceTypes,
} from "@/lib/validations/absence";
import { AbsenceForm, type AbsenceWorkerOption } from "./absence-form";
import { AbsencePanel, type AbsenceListItem } from "./absence-panel";

type SearchParams = {
  q?: string;
  tipo?: string;
  estado?: string;
};

function todayInChile() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function normalizeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-CL");
}

function chileMidnightUtc(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  let timestamp = targetUtc;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(timestamp)).map((part) => [part.type, part.value]),
    );
    const formattedAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    timestamp = targetUtc - (formattedAsUtc - timestamp);
  }

  return new Date(timestamp).toISOString();
}

const typeLabels: Record<(typeof absenceTypes)[number], string> = {
  vacaciones: "Vacaciones",
  licencia_medica: "Licencia médica",
  permiso_con_goce: "Permiso con goce",
  permiso_sin_goce: "Permiso sin goce",
  dia_administrativo: "Día administrativo",
};

const statusLabels: Record<(typeof absenceStatuses)[number], string> = {
  pendiente: "Pendiente",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  cancelada: "Cancelada",
};

async function VacacionesContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const [params, company] = await Promise.all([
    searchParams,
    getCurrentCompanyContext(),
  ]);
  if (!company) {
    return (
      <section className="worker-card worker-company-required">
        <h1>Empresa no disponible</h1>
        <p>Asigna una empresa activa para gestionar solicitudes de ausencia.</p>
      </section>
    );
  }

  const today = todayInChile();
  const monthStart = `${today.slice(0, 7)}-01`;
  const nextMonthDate = new Date(`${monthStart}T00:00:00Z`);
  nextMonthDate.setUTCMonth(nextMonthDate.getUTCMonth() + 1);
  const nextMonth = nextMonthDate.toISOString().slice(0, 10);
  const monthStartTimestamp = chileMidnightUtc(monthStart);
  const nextMonthTimestamp = chileMidnightUtc(nextMonth);
  const query = (params.q ?? "").trim().slice(0, 100);
  const typeFilter = absenceTypes.includes(params.tipo as (typeof absenceTypes)[number])
    ? params.tipo
    : "";
  const statusFilter = absenceStatuses.includes(params.estado as (typeof absenceStatuses)[number])
    ? params.estado
    : "";
  const supabase = await createClient();

  const [
    workersResult,
    requestsResult,
    pendingResult,
    approvedThisMonthResult,
    absentTodayResult,
  ] = await Promise.all([
    supabase
      .from("trabajadores")
      .select("id, rut, nombres, apellido_paterno, apellido_materno, activo")
      .eq("empresa_id", company.empresa_id)
      .order("apellido_paterno", { ascending: true }),
    supabase
      .from("solicitudes_ausencia")
      .select("id, trabajador_id, tipo, fecha_inicio, fecha_fin, dias_habiles, estado, motivo, observacion_admin, created_at")
      .eq("empresa_id", company.empresa_id)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("solicitudes_ausencia")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", company.empresa_id)
      .eq("estado", "pendiente"),
    supabase
      .from("solicitudes_ausencia")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", company.empresa_id)
      .eq("estado", "aprobada")
      .gte("resuelto_at", monthStartTimestamp)
      .lt("resuelto_at", nextMonthTimestamp),
    supabase
      .from("solicitudes_ausencia")
      .select("trabajador_id")
      .eq("empresa_id", company.empresa_id)
      .eq("estado", "aprobada")
      .lte("fecha_inicio", today)
      .gte("fecha_fin", today)
      .in("tipo", absenceTypes),
  ]);

  if (workersResult.error) throw workersResult.error;
  if (requestsResult.error) throw requestsResult.error;
  if (pendingResult.error) throw pendingResult.error;
  if (approvedThisMonthResult.error) throw approvedThisMonthResult.error;
  if (absentTodayResult.error) throw absentTodayResult.error;

  const workerById = new Map(
    (workersResult.data ?? []).map((worker) => [
      worker.id,
      {
        name: [worker.nombres, worker.apellido_paterno, worker.apellido_materno]
          .filter(Boolean)
          .join(" "),
        rut: worker.rut,
      },
    ]),
  );
  const normalizedQuery = normalizeText(query);
  const requests = (requestsResult.data ?? [])
    .map((request): AbsenceListItem | null => {
      const worker = workerById.get(request.trabajador_id);
      if (!worker) return null;
      return {
        ...request,
        trabajador_nombre: worker.name || "Trabajador",
        trabajador_rut: worker.rut,
      };
    })
    .filter((request): request is AbsenceListItem => request !== null)
    .filter((request) => {
      const matchesSearch =
        !normalizedQuery ||
        normalizeText(request.trabajador_nombre).includes(normalizedQuery) ||
        normalizeText(request.trabajador_rut).includes(normalizedQuery);
      return (
        matchesSearch &&
        (!typeFilter || request.tipo === typeFilter) &&
        (!statusFilter || request.estado === statusFilter)
      );
    });

  const workers: AbsenceWorkerOption[] = (workersResult.data ?? [])
    .filter((worker) => worker.activo)
    .map((worker) => ({
      id: worker.id,
      name: [worker.nombres, worker.apellido_paterno, worker.apellido_materno]
        .filter(Boolean)
        .join(" ") || "Trabajador",
      rut: worker.rut,
    }));
  const absentWorkerCount = new Set((absentTodayResult.data ?? []).map((item) => item.trabajador_id)).size;

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Gestión de personas</p>
          <h1>Vacaciones y ausencias</h1>
          <p className="page-description">Solicitudes y permisos de {company.razon_social}.</p>
        </div>
        <Link className="button button-secondary" href="/asistencia">Ver asistencia</Link>
      </header>

      <section aria-label="Resumen de solicitudes de ausencia" className="attendance-summary absence-summary">
        <article><span>Solicitudes pendientes</span><strong>{pendingResult.count ?? 0}</strong></article>
        <article><span>Aprobadas este mes</span><strong>{approvedThisMonthResult.count ?? 0}</strong></article>
        <article><span>Ausentes hoy</span><strong>{absentWorkerCount}</strong></article>
      </section>

      <div className="worker-detail-grid absence-page-grid">
        <AbsenceForm today={today} workers={workers} />
        <section className="worker-detail-card absence-filters-card">
          <h2>Buscar y filtrar</h2>
          <form className="absence-filters" method="get">
            <label className="worker-field">
              Trabajador o RUT
              <input defaultValue={query} name="q" placeholder="Nombre o RUT" type="search" />
            </label>
            <label className="worker-field">
              Tipo
              <select defaultValue={typeFilter} name="tipo">
                <option value="">Todos los tipos</option>
                {absenceTypes.map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}
              </select>
            </label>
            <label className="worker-field">
              Estado
              <select defaultValue={statusFilter} name="estado">
                <option value="">Todos los estados</option>
                {absenceStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
              </select>
            </label>
            <button className="button button-secondary" type="submit">Aplicar filtros</button>
          </form>
        </section>
      </div>

      <AbsencePanel requests={requests} />
    </div>
  );
}

export default function VacacionesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VacacionesContent searchParams={searchParams} />
    </Suspense>
  );
}
