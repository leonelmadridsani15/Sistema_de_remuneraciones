import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { attendanceStatuses } from "@/lib/validations/attendance";
import { AttendancePanel } from "./attendance-panel";

type SearchParams = {
  fecha?: string;
  mes?: string;
  q?: string;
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

function validDate(value: string | undefined, fallback: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? fallback
    : value;
}

function validMonth(value: string | undefined, fallback: string) {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return fallback;
  const monthNumber = Number(value.slice(5, 7));
  return monthNumber >= 1 && monthNumber <= 12 ? value : fallback;
}

function normalizeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-CL");
}

async function AsistenciaContent({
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
    return <section className="worker-card worker-company-required"><h1>Empresa no disponible</h1><p>Asigna una empresa activa para registrar asistencia.</p></section>;
  }

  const today = todayInChile();
  const date = validDate(params.fecha, today);
  const month = validMonth(params.mes, date.slice(0, 7));
  const monthStart = `${month}-01`;
  const nextMonth = new Date(`${monthStart}T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const monthEnd = new Date(nextMonth.getTime() - 86400000).toISOString().slice(0, 10);
  const query = (params.q ?? "").trim().slice(0, 100);
  const statusFilter = attendanceStatuses.includes(params.estado as (typeof attendanceStatuses)[number])
    ? params.estado
    : "";

  const supabase = await createClient();
  const [
    workersResult,
    dayAttendanceResult,
    monthAttendanceResult,
    shiftsResult,
  ] = await Promise.all([
    supabase
      .from("trabajadores")
      .select("id, rut, nombres, apellido_paterno, apellido_materno")
      .eq("empresa_id", company.empresa_id)
      .eq("activo", true)
      .order("apellido_paterno", { ascending: true }),
    supabase
      .from("asistencias")
      .select("trabajador_id, turno_id, hora_entrada, hora_salida, estado, observacion, horas_trabajadas, horas_extras")
      .eq("empresa_id", company.empresa_id)
      .eq("fecha", date),
    supabase
      .from("asistencias")
      .select("estado, horas_extras")
      .eq("empresa_id", company.empresa_id)
      .gte("fecha", monthStart)
      .lte("fecha", monthEnd),
    supabase
      .from("turnos")
      .select("id, nombre, hora_entrada, hora_salida, activo")
      .eq("empresa_id", company.empresa_id)
      .order("nombre", { ascending: true }),
  ]);

  if (workersResult.error) throw workersResult.error;
  if (dayAttendanceResult.error) throw dayAttendanceResult.error;
  if (monthAttendanceResult.error) throw monthAttendanceResult.error;
  if (shiftsResult.error) throw shiftsResult.error;

  const attendanceByWorker = new Map(
    (dayAttendanceResult.data ?? []).map((record) => [record.trabajador_id, record]),
  );
  const normalizedQuery = normalizeText(query);
  const workers = (workersResult.data ?? [])
    .map((worker) => ({
      id: worker.id,
      rut: worker.rut,
      name: [worker.nombres, worker.apellido_paterno, worker.apellido_materno]
        .filter(Boolean)
        .join(" "),
      record: attendanceByWorker.get(worker.id) ?? null,
    }))
    .filter((worker) => {
      const matchesQuery =
        !normalizedQuery ||
        normalizeText(worker.name).includes(normalizedQuery) ||
        normalizeText(worker.rut).includes(normalizedQuery);
      return matchesQuery && (!statusFilter || worker.record?.estado === statusFilter);
    });

  const monthRecords = monthAttendanceResult.data ?? [];
  const counts = {
    presentes: monthRecords.filter((record) => record.estado === "presente").length,
    atrasos: monthRecords.filter((record) => record.estado === "atraso").length,
    ausencias: monthRecords.filter((record) => ["ausente", "licencia", "vacaciones", "permiso"].includes(record.estado)).length,
    horasExtras: monthRecords.reduce((sum, record) => sum + Number(record.horas_extras ?? 0), 0),
  };

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Jornada laboral</p>
          <h1>Asistencia</h1>
          <p className="page-description">Registro diario para {company.razon_social}.</p>
        </div>
        <Link className="button button-secondary" href="/turnos">Administrar turnos</Link>
      </header>

      <section aria-label={`Resumen de asistencia de ${month}`} className="attendance-summary">
        <article><span>Presentes del mes</span><strong>{counts.presentes}</strong></article>
        <article><span>Atrasos del mes</span><strong>{counts.atrasos}</strong></article>
        <article><span>Ausencias del mes</span><strong>{counts.ausencias}</strong></article>
        <article><span>Horas extra del mes</span><strong>{counts.horasExtras.toFixed(2)}</strong></article>
      </section>

      <form className="worker-filters attendance-filters" method="get">
        <label>
          Fecha de registro
          <input defaultValue={date} name="fecha" type="date" />
        </label>
        <label>
          Mes del resumen
          <input defaultValue={month} name="mes" type="month" />
        </label>
        <label className="worker-filter-search">
          Buscar trabajador o RUT
          <input defaultValue={query} name="q" placeholder="Nombre o RUT" type="search" />
        </label>
        <label>
          Estado
          <select defaultValue={statusFilter} name="estado">
            <option value="">Todos</option>
            {attendanceStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <button className="button button-secondary" type="submit">Aplicar</button>
      </form>

      <AttendancePanel
        date={date}
        shifts={shiftsResult.data ?? []}
        workers={workers}
      />
    </div>
  );
}

export default function AsistenciaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AsistenciaContent searchParams={searchParams} />
    </Suspense>
  );
}
