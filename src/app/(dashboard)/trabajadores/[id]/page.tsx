import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { formatRut } from "@/lib/utils/rut";
import { WorkerStatusButton } from "../worker-status-button";
import { ContractControls } from "../../contratos/contract-controls";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function displayAfp(afp: string | null) {
  return afp === "Provida" ? "ProVida" : afp ?? "Sin AFP";
}

function estimateAccruedVacationDays(startDate: string | null, today: string) {
  if (!startDate || startDate > today) return 0;
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${today}T00:00:00Z`).getTime();
  const elapsedDays = Math.max(0, (end - start) / 86400000);
  return Math.round((elapsedDays * 1.25 / 30.4375) * 100) / 100;
}

async function TrabajadorDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const [{ id }, companyContext] = await Promise.all([
    params,
    getCurrentCompanyContext(),
  ]);
  if (!companyContext) redirect("/dashboard");
  const companyId = companyContext.empresa_id;

  const supabase = await createClient();
  const currentMonth = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  const nextMonthDate = new Date(`${currentMonth}-01T00:00:00Z`);
  nextMonthDate.setUTCMonth(nextMonthDate.getUTCMonth() + 1);
  const nextMonth = nextMonthDate.toISOString().slice(0, 10);
  const todayInChile = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [
    workerResult,
    contractsResult,
    cargosResult,
    attendanceResult,
    monthAttendanceResult,
    absenceRequestsResult,
    liquidationsResult,
  ] = await Promise.all([
    supabase
      .from("trabajadores")
      .select("*")
      .eq("id", id)
      .eq("empresa_id", companyId)
      .maybeSingle(),
    supabase
      .from("contratos")
      .select("id, cargo_id, tipo_contrato, fecha_inicio, fecha_termino, sueldo_base, estado, documento_url, documento_nombre")
      .eq("empresa_id", companyId)
      .eq("trabajador_id", id)
      .order("fecha_inicio", { ascending: false }),
    supabase
      .from("cargos")
      .select("id, nombre")
      .eq("empresa_id", companyId),
    supabase
      .from("asistencias")
      .select("fecha, hora_entrada, hora_salida, estado, horas_trabajadas, horas_extras")
      .eq("empresa_id", companyId)
      .eq("trabajador_id", id)
      .gte("fecha", `${currentMonth}-01`)
      .order("fecha", { ascending: false })
      .limit(10),
    supabase
      .from("asistencias")
      .select("horas_extras")
      .eq("empresa_id", companyId)
      .eq("trabajador_id", id)
      .gte("fecha", `${currentMonth}-01`)
      .lt("fecha", nextMonth),
    supabase
      .from("solicitudes_ausencia")
      .select("id, tipo, fecha_inicio, fecha_fin, dias_habiles, estado, motivo, observacion_admin, created_at")
      .eq("empresa_id", companyId)
      .eq("trabajador_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("liquidaciones")
      .select("id, periodo, sueldo_liquido, estado")
      .eq("empresa_id", companyId)
      .eq("trabajador_id", id)
      .order("periodo", { ascending: false })
      .limit(12),
  ]);
  if (workerResult.error) throw workerResult.error;
  if (contractsResult.error) throw contractsResult.error;
  if (cargosResult.error) throw cargosResult.error;
  if (attendanceResult.error) throw attendanceResult.error;
  if (monthAttendanceResult.error) throw monthAttendanceResult.error;
  if (absenceRequestsResult.error) throw absenceRequestsResult.error;
  if (liquidationsResult.error) throw liquidationsResult.error;

  const worker = workerResult.data;
  if (!worker) notFound();

  const contracts = contractsResult.data ?? [];
  const contract = (contracts ?? []).find((item) => item.estado === "vigente") ?? null;
  const cargoNames = new Map(
    (cargosResult.data ?? []).map((cargo) => [cargo.id, cargo.nombre]),
  );

  const fullName = [
    worker.nombres,
    worker.apellido_paterno,
    worker.apellido_materno,
  ]
    .filter(Boolean)
    .join(" ");
  const attendance = attendanceResult.data ?? [];
  const absenceRequests = absenceRequestsResult.data ?? [];
  const liquidations = liquidationsResult.data ?? [];
  const monthOvertime = (monthAttendanceResult.data ?? []).reduce(
    (sum, record) => sum + Number(record.horas_extras ?? 0),
    0,
  );
  const attendanceLabels: Record<string, string> = {
    presente: "Presente",
    ausente: "Ausente",
    atraso: "Atraso",
    licencia: "Licencia",
    vacaciones: "Vacaciones",
    permiso: "Permiso",
  };
  const absenceTypeLabels: Record<string, string> = {
    vacaciones: "Vacaciones",
    licencia_medica: "Licencia médica",
    permiso_con_goce: "Permiso con goce",
    permiso_sin_goce: "Permiso sin goce",
    dia_administrativo: "Día administrativo",
  };
  const absenceStatusLabels: Record<string, string> = {
    pendiente: "Pendiente",
    aprobada: "Aprobada",
    rechazada: "Rechazada",
    cancelada: "Cancelada",
  };
  const liquidationStatusLabels: Record<string, string> = {
    borrador: "Borrador",
    emitida: "Emitida",
    pagada: "Pagada",
    anulada: "Anulada",
  };
  const accruedVacationDays = estimateAccruedVacationDays(contract?.fecha_inicio ?? null, todayInChile);
  const approvedVacationDays = absenceRequests
    .filter((request) => request.tipo === "vacaciones" && request.estado === "aprobada")
    .reduce((sum, request) => sum + Number(request.dias_habiles), 0);
  const availableVacationDays = Math.round((accruedVacationDays - approvedVacationDays) * 100) / 100;

  return (
    <div>
      <header className="page-heading worker-detail-heading">
        <div>
          <p className="eyebrow">Ficha de trabajador</p>
          <h1>{fullName}</h1>
          <p className="page-description">{formatRut(worker.rut)}</p>
        </div>
        <div className="worker-detail-actions">
          <Link className="button button-secondary" href="/dashboard/trabajadores">
            Volver al listado
          </Link>
          <Link
            className="button button-primary"
            href={`/dashboard/trabajadores/${worker.id}/editar`}
          >
            Editar ficha
          </Link>
          <WorkerStatusButton
            active={!worker.activo}
            id={worker.id}
            label={worker.activo ? "Desactivar" : "Activar"}
          />
        </div>
      </header>

      <div className="worker-detail-grid">
        <section className="worker-detail-card">
          <div className="worker-detail-card-heading">
            <h2>Datos personales</h2>
            <span
              className={`worker-status ${worker.activo ? "worker-status-active" : "worker-status-inactive"}`}
            >
              {worker.activo ? "Activo" : "Inactivo"}
            </span>
          </div>
          <dl className="worker-data-list">
            <div><dt>RUT</dt><dd>{formatRut(worker.rut)}</dd></div>
            <div><dt>Nombres</dt><dd>{worker.nombres ?? "—"}</dd></div>
            <div><dt>Apellido paterno</dt><dd>{worker.apellido_paterno ?? "—"}</dd></div>
            <div><dt>Apellido materno</dt><dd>{worker.apellido_materno ?? "—"}</dd></div>
            <div>
              <dt>Fecha de nacimiento</dt>
              <dd>{worker.fecha_nacimiento ? formatDate(worker.fecha_nacimiento) : "—"}</dd>
            </div>
            <div><dt>Correo electrónico</dt><dd>{worker.email ?? "—"}</dd></div>
            <div><dt>Teléfono</dt><dd>{worker.telefono ?? "—"}</dd></div>
            <div><dt>Dirección</dt><dd>{worker.direccion ?? "—"}</dd></div>
          </dl>
        </section>

        <section className="worker-detail-card">
          <h2>Previsión y salud</h2>
          <dl className="worker-data-list">
            <div><dt>AFP</dt><dd>{displayAfp(worker.afp)}</dd></div>
            <div><dt>Sistema de salud</dt><dd>{worker.sistema_salud ?? "—"}</dd></div>
            <div>
              <dt>Isapre</dt>
              <dd>{worker.sistema_salud === "Isapre" ? worker.isapre_nombre ?? "—" : "—"}</dd>
            </div>
            <div>
              <dt>Plan Isapre</dt>
              <dd>{worker.sistema_salud === "Isapre" ? `${worker.plan_isapre_uf} UF` : "—"}</dd>
            </div>
            <div><dt>Cargas familiares</dt><dd>{worker.cargas_familiares}</dd></div>
          </dl>
        </section>

        <section className="worker-detail-card">
          <h2>Datos bancarios</h2>
          <dl className="worker-data-list">
            <div><dt>Banco</dt><dd>{worker.banco ?? "—"}</dd></div>
            <div><dt>Tipo de cuenta</dt><dd>{worker.tipo_cuenta ?? "—"}</dd></div>
            <div><dt>Número de cuenta</dt><dd>{worker.numero_cuenta ?? "—"}</dd></div>
          </dl>
        </section>

        <section className="worker-detail-card">
          <h2>Contrato vigente</h2>
          {contract ? (
            <dl className="worker-data-list">
              <div><dt>Cargo</dt><dd>{contract.cargo_id ? cargoNames.get(contract.cargo_id) ?? "Sin cargo asignado" : "Sin cargo asignado"}</dd></div>
              <div><dt>Tipo de contrato</dt><dd>{contract.tipo_contrato}</dd></div>
              <div><dt>Inicio</dt><dd>{formatDate(contract.fecha_inicio)}</dd></div>
              <div>
                <dt>Término</dt>
                <dd>{contract.fecha_termino ? formatDate(contract.fecha_termino) : "Indefinido"}</dd>
              </div>
              <div>
                <dt>Sueldo base</dt>
                <dd>
                  {new Intl.NumberFormat("es-CL", {
                    style: "currency",
                    currency: "CLP",
                    maximumFractionDigits: 0,
                  }).format(contract.sueldo_base)}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="worker-no-contract">Este trabajador no tiene un contrato vigente registrado.</p>
          )}
        </section>
        <section className="worker-detail-card worker-contract-history">
          <div className="worker-detail-card-heading">
            <h2>Historial de contratos</h2>
            <Link className="button button-secondary" href="/contratos/nuevo">Nuevo contrato</Link>
          </div>
          {(contracts ?? []).length > 0 ? (
            <div className="worker-contract-list">
              {(contracts ?? []).map((item) => (
                <article className="worker-contract-item" key={item.id}>
                  <div>
                    <Link className="worker-contract-title" href={`/contratos/${item.id}`}>
                      {item.tipo_contrato.replaceAll("_", " ")} · {item.fecha_inicio}
                    </Link>
                    <p>
                      {item.cargo_id ? cargoNames.get(item.cargo_id) ?? "Cargo no disponible" : "Sin cargo"} · {item.estado.replaceAll("_", " ")}
                      {item.fecha_termino ? ` · término ${item.fecha_termino}` : ""}
                    </p>
                    {item.documento_nombre && <small>{item.documento_nombre}</small>}
                  </div>
                  <div className="worker-contract-actions">
                    <Link href={`/contratos/${item.id}`}>Ver contrato</Link>
                    <ContractControls id={item.id} active={item.estado !== "finalizado"} hasDocument={Boolean(item.documento_url)} />
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="worker-no-contract">No hay contratos en el historial.</p>
          )}
        </section>
        <section className="worker-detail-card worker-contract-history">
          <div className="worker-detail-card-heading">
            <h2>Asistencia reciente</h2>
            <Link className="button button-secondary" href="/asistencia">Ver asistencia</Link>
          </div>
          <p className="worker-no-contract">
            Horas extras en {currentMonth}: <strong>{monthOvertime.toFixed(2)}</strong>
          </p>
          {attendance.length > 0 ? (
            <div className="worker-contract-list">
              {attendance.map((record) => (
                <article className="worker-contract-item" key={record.fecha}>
                  <div>
                    <strong>{formatDate(record.fecha)}</strong>
                    <p>
                      {attendanceLabels[record.estado] ?? record.estado}
                      {record.hora_entrada ? ` · Entrada ${record.hora_entrada.slice(0, 5)}` : ""}
                      {record.hora_salida ? ` · Salida ${record.hora_salida.slice(0, 5)}` : ""}
                    </p>
                  </div>
                  <span>{Number(record.horas_trabajadas).toFixed(2)} h · {Number(record.horas_extras).toFixed(2)} h extra</span>
                </article>
              ))}
            </div>
          ) : (
            <p className="worker-no-contract">No hay asistencias registradas este mes.</p>
          )}
        </section>
        <section className="worker-detail-card worker-contract-history">
          <div className="worker-detail-card-heading">
            <h2>Vacaciones y ausencias</h2>
            <Link className="button button-secondary" href="/vacaciones">Gestionar solicitudes</Link>
          </div>
          <p className="worker-no-contract">
            Saldo estimado: <strong>{availableVacationDays.toFixed(2)} días hábiles</strong>
            <br />
            Acumulados desde {contract ? formatDate(contract.fecha_inicio) : "sin contrato vigente"}:{" "}
            {accruedVacationDays.toFixed(2)} días · Vacaciones aprobadas: {approvedVacationDays.toFixed(2)} días
            <br />
            Estimación calculada a razón de 1,25 días por mes trabajado.
          </p>
          {absenceRequests.length > 0 ? (
            <div className="worker-contract-list">
              {absenceRequests.map((request) => (
                <article className="worker-contract-item" key={request.id}>
                  <div>
                    <strong>
                      {absenceTypeLabels[request.tipo] ?? request.tipo} · {absenceStatusLabels[request.estado] ?? request.estado}
                    </strong>
                    <p>
                      {formatDate(request.fecha_inicio)} al {formatDate(request.fecha_fin)} ·{" "}
                      {Number(request.dias_habiles).toFixed(2)} días hábiles
                    </p>
                    {request.motivo && <small>{request.motivo}</small>}
                    {request.observacion_admin && <small>Observación: {request.observacion_admin}</small>}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="worker-no-contract">No hay solicitudes de ausencia en el historial.</p>
          )}
        </section>
        <section className="worker-detail-card worker-contract-history">
          <div className="worker-detail-card-heading">
            <h2>Historial de liquidaciones</h2>
            <Link className="button button-secondary" href="/liquidaciones">Ver período</Link>
          </div>
          {liquidations.length > 0 ? (
            <div className="worker-contract-list">
              {liquidations.map((item) => (
                <article className="worker-contract-item" key={item.id}>
                  <div>
                    <Link className="worker-contract-title" href={`/liquidaciones/${item.id}`}>
                      Liquidación {item.periodo}
                    </Link>
                    <p>{liquidationStatusLabels[item.estado] ?? item.estado}</p>
                  </div>
                  <strong>
                    {new Intl.NumberFormat("es-CL", {
                      style: "currency",
                      currency: "CLP",
                      maximumFractionDigits: 0,
                    }).format(Number(item.sueldo_liquido))}
                  </strong>
                </article>
              ))}
            </div>
          ) : (
            <p className="worker-no-contract">No hay liquidaciones registradas.</p>
          )}
        </section>
      </div>
    </div>
  );
}

export default function TrabajadorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TrabajadorDetailContent params={params} />
    </Suspense>
  );
}
