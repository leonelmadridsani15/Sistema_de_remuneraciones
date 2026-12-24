import { connection } from "next/server";
import { getCurrentUserProfile } from "@/lib/permissions/auth";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { payrollPeriodSchema } from "@/lib/validations/payroll";
import { ReportDataError } from "@/lib/reportes/errors";
import { generateLreCsv } from "@/lib/reportes/lre";
import { generateNominaCsv } from "@/lib/reportes/nomina";
import { generatePreviredCsv } from "@/lib/reportes/previred";
import { loadPayrollReportData } from "@/lib/reportes/server-data";

type ReportKind = "previred" | "lre" | "nomina";

const generators = {
  previred: generatePreviredCsv,
  lre: (data: Awaited<ReturnType<typeof loadPayrollReportData>>) =>
    generateLreCsv(data.liquidaciones),
  nomina: (data: Awaited<ReturnType<typeof loadPayrollReportData>>) =>
    generateNominaCsv(data.liquidaciones),
};

function reportError(message: string, status: number) {
  return Response.json(
    { message },
    {
      status,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    },
  );
}

export async function downloadPayrollReport(request: Request, kind: ReportKind) {
  await connection();
  let profile;
  try {
    profile = await getCurrentUserProfile();
  } catch (error) {
    console.error(
      "[reportes] No se pudo verificar la sesión.",
      error instanceof Error ? error.name : "Error desconocido",
    );
    return reportError("No se pudo verificar la sesión.", 500);
  }
  if (!profile) {
    return reportError("Debes iniciar sesión para descargar reportes.", 401);
  }
  if (profile.rol !== "admin" && profile.rol !== "superadmin") {
    return reportError("No tienes permiso para descargar reportes.", 403);
  }

  const url = new URL(request.url);
  const periodResult = payrollPeriodSchema.safeParse(url.searchParams.get("periodo"));
  if (!periodResult.success) {
    return reportError("El período debe tener formato YYYY-MM.", 400);
  }

  const company = await getCurrentCompanyContext(profile);
  if (!company) {
    return reportError("No hay una empresa activa asignada para generar el reporte.", 409);
  }
  const incluirBorrador = ["1", "true"].includes(
    (url.searchParams.get("incluir_borrador") ?? "").toLowerCase(),
  );

  try {
    const data = await loadPayrollReportData(
      company.empresa_id,
      periodResult.data,
      incluirBorrador,
    );
    if (!data.liquidaciones.length) {
      return reportError("No hay liquidaciones emitidas o pagadas para el período seleccionado.", 404);
    }

    const csv = generators[kind](data);
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Disposition": `attachment; filename="${kind}-${periodResult.data}.csv"`,
        "Content-Type": "text/csv; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ReportDataError) {
      return reportError(error.message, error.status);
    }
    console.error(
      `[reportes] Falló la generación ${kind}.`,
      error instanceof Error ? error.name : "Error desconocido",
    );
    return reportError("No se pudo generar el reporte.", 500);
  }
}
