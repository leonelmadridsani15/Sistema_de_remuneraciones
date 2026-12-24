"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import {
  applyPayrollAdjustments,
  calculatePayroll,
  type PayrollCalculation,
  type PayrollDetail,
} from "@/lib/remuneraciones/calculo";
import { loadPayrollInputs, type PayrollWorkerInput } from "@/lib/remuneraciones/server-data";
import { createClient } from "@/lib/supabase/server";
import {
  payrollAdjustmentSchema,
  payrollGenerationSchema,
  payrollParametersSchema,
  payrollPeriodActionSchema,
  payrollStatusActionSchema,
  remunerationConceptSchema,
  setConceptActiveSchema,
} from "@/lib/validations/payroll";
import type { PayslipStatus, RemunerationConceptType } from "@/types/database";

export type PayrollActionResult = {
  success: boolean;
  message: string;
  errors?: Record<string, string>;
  warning?: string;
};

function validationErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

function revalidatePayrollPaths(workerIds: string[] = [], liquidationIds: string[] = []) {
  revalidatePath("/liquidaciones");
  revalidatePath("/liquidaciones/parametros");
  revalidatePath("/liquidaciones/conceptos");
  revalidatePath("/remuneraciones");
  revalidatePath("/dashboard/liquidaciones");
  revalidatePath("/dashboard/remuneraciones");
  for (const id of workerIds) {
    revalidatePath(`/trabajadores/${id}`);
    revalidatePath(`/dashboard/trabajadores/${id}`);
  }
  for (const id of liquidationIds) {
    revalidatePath(`/liquidaciones/${id}`);
    revalidatePath(`/dashboard/liquidaciones/${id}`);
  }
}

function hasRequiredParameters(
  parameters: Awaited<ReturnType<typeof loadPayrollInputs>>["parametros"],
): parameters is NonNullable<typeof parameters> {
  if (!parameters) return false;
  return [
    parameters.sueldo_minimo,
    parameters.valor_uf,
    parameters.valor_utm,
    parameters.tope_imponible_afp_uf,
    parameters.tope_imponible_afc_uf,
  ].every((value) => value !== null && Number.isFinite(value) && value > 0);
}

export async function savePayrollParameters(input: unknown): Promise<PayrollActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  const parsed = payrollParametersSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los parámetros del período.",
      errors: validationErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("parametros_previsionales").upsert(
    { ...parsed.data, empresa_id: company.empresa_id },
    { onConflict: "empresa_id,periodo" },
  );
  if (error) {
    console.error(`[remuneraciones] Guardar parámetros falló: ${error.code}`);
    return { success: false, message: "No se pudieron guardar los parámetros del período." };
  }

  revalidatePayrollPaths();
  return { success: true, message: "Parámetros del período guardados." };
}

export async function saveRemunerationConcept(input: unknown): Promise<PayrollActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  const parsed = remunerationConceptSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del concepto.",
      errors: validationErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { id, ...values } = parsed.data;
  const result = id
    ? await supabase
        .from("conceptos_remuneracion")
        .update(values)
        .eq("id", id)
        .eq("empresa_id", company.empresa_id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("conceptos_remuneracion")
        .insert({ ...values, empresa_id: company.empresa_id })
        .select("id")
        .maybeSingle();

  if (result.error) {
    console.error(`[remuneraciones] Guardar concepto falló: ${result.error.code}`);
    return {
      success: false,
      message:
        result.error.code === "23505"
          ? "Ya existe un concepto con ese código en la empresa."
          : "No se pudo guardar el concepto.",
    };
  }
  if (!result.data) return { success: false, message: "No se encontró el concepto." };

  revalidatePayrollPaths();
  return { success: true, message: "Concepto guardado." };
}

export async function setRemunerationConceptActive(input: unknown): Promise<PayrollActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  const parsed = setConceptActiveSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: "La solicitud no es válida." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conceptos_remuneracion")
    .update({ activo: parsed.data.activo })
    .eq("id", parsed.data.id)
    .eq("empresa_id", company.empresa_id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error(`[remuneraciones] Cambiar concepto activo falló: ${error.code}`);
    return { success: false, message: "No se pudo cambiar el estado del concepto." };
  }
  if (!data) return { success: false, message: "No se encontró el concepto." };

  revalidatePayrollPaths();
  return { success: true, message: "Estado del concepto actualizado." };
}

function detailsForStorage(
  companyId: string,
  liquidationId: string,
  details: readonly PayrollDetail[],
) {
  return details.map((detail) => ({
    empresa_id: companyId,
    liquidacion_id: liquidationId,
    concepto_id: detail.concepto_id,
    descripcion: detail.descripcion,
    tipo: detail.tipo,
    monto: detail.monto,
  }));
}

async function replacePayrollDetails(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  liquidationId: string,
  details: readonly PayrollDetail[],
) {
  const { error: deleteError } = await supabase
    .from("liquidacion_detalles")
    .delete()
    .eq("empresa_id", companyId)
    .eq("liquidacion_id", liquidationId);
  if (deleteError) return deleteError;
  const rows = detailsForStorage(companyId, liquidationId, details);
  if (!rows.length) return null;
  const { error: insertError } = await supabase.from("liquidacion_detalles").insert(rows);
  return insertError;
}

function storedAdjustments(details: readonly { concepto_id: string | null; descripcion: string; tipo: RemunerationConceptType; monto: number }[]) {
  return details
    .filter((detail) => detail.descripcion.startsWith("Ajuste: "))
    .map((detail) => ({
      concepto_id: detail.concepto_id,
      descripcion: detail.descripcion,
      tipo: detail.tipo,
      monto: Number(detail.monto),
    }));
}

function withAdjustments(
  input: PayrollWorkerInput,
  parametros: NonNullable<Awaited<ReturnType<typeof loadPayrollInputs>>["parametros"]>,
  conceptosFijos: Awaited<ReturnType<typeof loadPayrollInputs>>["conceptosFijos"],
  adjustments: readonly PayrollDetail[],
): PayrollCalculation {
  const calculated = calculatePayroll(
    input.trabajador,
    input.contrato,
    input.asistencias,
    input.ausencias,
    parametros,
    conceptosFijos,
  );
  return adjustments.length
    ? applyPayrollAdjustments(calculated, adjustments, parametros, input.trabajador, input.contrato)
    : calculated;
}

function liquidationPayload(
  companyId: string,
  periodo: string,
  input: PayrollWorkerInput,
  calculation: PayrollCalculation,
) {
  const [periodo_anio, periodo_mes] = periodo.split("-").map(Number);
  return {
    empresa_id: companyId,
    trabajador_id: input.id,
    contrato_id: input.contratoId,
    periodo,
    periodo_anio,
    periodo_mes,
    dias_trabajados: calculation.dias_trabajados,
    sueldo_base: calculation.sueldo_base,
    horas_extras_cantidad: calculation.horas_extras_cantidad,
    horas_extras_monto: calculation.horas_extras_monto,
    gratificacion_legal: calculation.gratificacion_legal,
    total_imponible: calculation.total_imponible,
    total_no_imponible: calculation.total_no_imponible,
    total_haberes: calculation.total_haberes,
    descuento_afp: calculation.descuento_afp,
    descuento_salud: calculation.descuento_salud,
    descuento_afc: calculation.descuento_afc,
    impuesto_unico: calculation.impuesto_unico,
    otros_descuentos: calculation.otros_descuentos,
    total_descuentos: calculation.total_descuentos,
    sueldo_liquido: calculation.sueldo_liquido,
    total_haberes_imponibles: calculation.total_imponible,
    total_haberes_no_imponibles: calculation.total_no_imponible,
    total_descuentos_legales:
      calculation.descuento_afp +
      calculation.descuento_salud +
      calculation.descuento_afc +
      calculation.impuesto_unico,
    total_otros_descuentos: calculation.otros_descuentos,
    estado: "borrador" as const,
    fecha_pago: null,
  };
}

export async function generatePayrollPeriod(input: unknown): Promise<PayrollActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  const parsed = payrollGenerationSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: "Selecciona un período válido." };

  const supabase = await createClient();
  const loaded = await loadPayrollInputs(company.empresa_id, parsed.data.periodo);
  if (!loaded.parametros) {
    return {
      success: false,
      message: "Primero guarda los parámetros previsionales de este período.",
    };
  }
  if (!hasRequiredParameters(loaded.parametros)) {
    return {
      success: false,
      message: "Los parámetros previsionales están incompletos; revisa sueldo mínimo, UF, UTM y topes.",
    };
  }
  if (!loaded.trabajadores.length) {
    return { success: false, message: "No hay trabajadores activos con contrato vigente en este período." };
  }

  const { data: existingRows, error: existingError } = await supabase
    .from("liquidaciones")
    .select("id, trabajador_id, estado")
    .eq("empresa_id", company.empresa_id)
    .eq("periodo", parsed.data.periodo);
  if (existingError) throw existingError;

  const existingByWorker = new Map((existingRows ?? []).map((row) => [row.trabajador_id, row]));
  const draftIds = (existingRows ?? [])
    .filter((row) => row.estado === "borrador")
    .map((row) => row.id);
  const adjustmentByWorker = new Map<string, PayrollDetail[]>();
  if (draftIds.length) {
    const { data: oldDetails, error: detailsError } = await supabase
      .from("liquidacion_detalles")
      .select("liquidacion_id, concepto_id, descripcion, tipo, monto")
      .eq("empresa_id", company.empresa_id)
      .in("liquidacion_id", draftIds);
    if (detailsError) throw detailsError;
    const workerIdByLiquidation = new Map(
      (existingRows ?? []).map((row) => [row.id, row.trabajador_id]),
    );
    const detailsByLiquidation = new Map<string, typeof oldDetails>();
    for (const detail of oldDetails ?? []) {
      const rows = detailsByLiquidation.get(detail.liquidacion_id) ?? [];
      rows.push(detail);
      detailsByLiquidation.set(detail.liquidacion_id, rows);
    }
    for (const [liquidationId, rows] of detailsByLiquidation) {
      const workerId = workerIdByLiquidation.get(liquidationId);
      if (workerId) adjustmentByWorker.set(workerId, storedAdjustments(rows ?? []));
    }
  }

  const honorariosCount = loaded.trabajadores.filter(
    (input) => input.contrato.tipo_contrato === "honorarios",
  ).length;
  const eligibleWorkers = loaded.trabajadores.filter(
    (input) => input.contrato.tipo_contrato !== "honorarios",
  );
  const protectedCount = eligibleWorkers.filter((input) => {
    const existing = existingByWorker.get(input.id);
    return existing && existing.estado !== "borrador";
  }).length;
  const generated = eligibleWorkers.filter((input) => {
    const existing = existingByWorker.get(input.id);
    return !existing || existing.estado === "borrador";
  });
  if (!generated.length) {
    return {
      success: false,
      message: honorariosCount && eligibleWorkers.length === 0
        ? "No se generaron liquidaciones: los contratos a honorarios requieren un flujo tributario distinto."
        : `No se generaron borradores; ${protectedCount} liquidación(es) ya están emitidas, pagadas o anuladas.`,
    };
  }

  const savedRecords = await Promise.all(
    generated.map(async (input) => {
      const adjustments = adjustmentByWorker.get(input.id) ?? [];
      const calculation = withAdjustments(input, loaded.parametros!, loaded.conceptosFijos, adjustments);
      const payload = liquidationPayload(company.empresa_id, parsed.data.periodo, input, calculation);
      const existing = existingByWorker.get(input.id);
      const result = existing
        ? await supabase
            .from("liquidaciones")
            .update(payload)
            .eq("id", existing.id)
            .eq("empresa_id", company.empresa_id)
            .eq("estado", "borrador")
            .select("id, trabajador_id")
            .maybeSingle()
        : await supabase
            .from("liquidaciones")
            .insert(payload)
            .select("id, trabajador_id")
            .maybeSingle();
      return { input, calculation, result };
    }),
  );

  const saved = savedRecords.filter((record) => record.result.data);
  const failures = savedRecords.filter((record) => record.result.error || !record.result.data);
  for (const failure of failures) {
    if (failure.result.error) {
      console.error(`[remuneraciones] Guardar liquidación falló: ${failure.result.error.code}`);
    }
  }

  let detailWarning = "";
  if (saved.length) {
    const detailResults = await Promise.all(
      saved.map((record) =>
        replacePayrollDetails(
          supabase,
          company.empresa_id,
          record.result.data!.id,
          record.calculation.detalles,
        ),
      ),
    );
    if (detailResults.some(Boolean)) {
      detailWarning = "Algunas liquidaciones se guardaron, pero sus líneas de detalle deben revisarse.";
      console.error("[remuneraciones] No se pudieron reemplazar todos los detalles.");
    }
  }

  const workerIds = saved.map((record) => record.input.id);
  const liquidationIds = saved.map((record) => record.result.data!.id);
  revalidatePayrollPaths(workerIds, liquidationIds);
  const calculationWarnings = [...new Set(saved.flatMap((record) => record.calculation.advertencias))];
  const warningParts = [
    honorariosCount ? `${honorariosCount} contrato(s) a honorarios requieren un flujo tributario distinto y no se procesaron` : "",
    protectedCount ? `${protectedCount} liquidación(es) no se modificaron porque ya no están en borrador` : "",
    failures.length ? `${failures.length} trabajador(es) no se pudieron guardar` : "",
    detailWarning,
    calculationWarnings.join(" "),
  ].filter(Boolean);

  return {
    success: saved.length > 0,
    message: `Se generaron o recalcularon ${saved.length} liquidación(es) en borrador para ${parsed.data.periodo}.`,
    warning: warningParts.length ? warningParts.join(". ") : undefined,
  };
}

async function recalculateDraft(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  liquidationId: string,
) {
  const { data: liquidation, error: liquidationError } = await supabase
    .from("liquidaciones")
    .select("id, trabajador_id, periodo, estado")
    .eq("id", liquidationId)
    .eq("empresa_id", companyId)
    .maybeSingle();
  if (liquidationError) throw liquidationError;
  if (!liquidation) return { success: false as const, message: "No se encontró la liquidación." };
  if (liquidation.estado !== "borrador") {
    return { success: false as const, message: "Solo se pueden recalcular liquidaciones en borrador." };
  }

  const loaded = await loadPayrollInputs(companyId, liquidation.periodo, liquidation.trabajador_id, true, true);
  const input = loaded.trabajadores[0];
  if (!hasRequiredParameters(loaded.parametros) || !input) {
    return {
      success: false as const,
      message: "Faltan parámetros, trabajador activo o contrato que cubra el período.",
    };
  }
  if (input.contrato.tipo_contrato === "honorarios") {
    return {
      success: false as const,
      message: "Los contratos a honorarios no usan el cálculo de liquidaciones dependientes.",
    };
  }

  const { data: details, error: detailsError } = await supabase
    .from("liquidacion_detalles")
    .select("concepto_id, descripcion, tipo, monto")
    .eq("empresa_id", companyId)
    .eq("liquidacion_id", liquidation.id);
  if (detailsError) throw detailsError;
  const adjustments = storedAdjustments(details ?? []);
  const calculation = withAdjustments(input, loaded.parametros, loaded.conceptosFijos, adjustments);
  const { data: saved, error: saveError } = await supabase
    .from("liquidaciones")
    .update(liquidationPayload(companyId, liquidation.periodo, input, calculation))
    .eq("id", liquidation.id)
    .eq("empresa_id", companyId)
    .eq("estado", "borrador")
    .select("id")
    .maybeSingle();
  if (saveError) {
    console.error(`[remuneraciones] Recalcular liquidación falló: ${saveError.code}`);
    return { success: false as const, message: "No se pudo recalcular la liquidación." };
  }
  if (!saved) {
    return { success: false as const, message: "La liquidación cambió de estado y no se recalculó." };
  }

  const detailError = await replacePayrollDetails(supabase, companyId, liquidation.id, calculation.detalles);
  revalidatePayrollPaths([liquidation.trabajador_id], [liquidation.id]);
  const warning = calculation.advertencias.length
    ? calculation.advertencias.join(" ")
    : undefined;
  return detailError
    ? {
        success: true as const,
        message: "Liquidación recalculada, pero hubo un error al guardar sus detalles.",
        warning: [
          "Revisa las líneas de detalle antes de emitirla.",
          warning,
        ].filter(Boolean).join(" "),
      }
    : {
        success: true as const,
        message: "Liquidación recalculada desde los datos actuales.",
        warning,
      };
}

export async function recalculatePayslip(input: unknown): Promise<PayrollActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { success: false, message: "La liquidación no es válida." };

  const supabase = await createClient();
  return recalculateDraft(supabase, company.empresa_id, parsed.data.id);
}

export async function addPayslipAdjustment(input: unknown): Promise<PayrollActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  const parsed = payrollAdjustmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del ajuste.",
      errors: validationErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: liquidation, error: liquidationError } = await supabase
    .from("liquidaciones")
    .select("id, trabajador_id, periodo, estado")
    .eq("id", parsed.data.id)
    .eq("empresa_id", company.empresa_id)
    .maybeSingle();
  if (liquidationError) throw liquidationError;
  if (!liquidation) return { success: false, message: "No se encontró el borrador para agregar el ajuste." };
  if (liquidation.estado !== "borrador") {
    return { success: false, message: "Solo se pueden ajustar liquidaciones en borrador." };
  }

  const { data: existingDetails, error: detailError } = await supabase
    .from("liquidacion_detalles")
    .select("concepto_id, descripcion, tipo, monto")
    .eq("empresa_id", company.empresa_id)
    .eq("liquidacion_id", parsed.data.id);
  if (detailError) throw detailError;
  const loaded = await loadPayrollInputs(
    company.empresa_id,
    liquidation.periodo,
    liquidation.trabajador_id,
    true,
    true,
  );
  const inputData = loaded.trabajadores[0];
  if (!hasRequiredParameters(loaded.parametros) || !inputData) {
    return { success: false, message: "Faltan parámetros o datos para recalcular este borrador." };
  }
  let concept: { id: string; nombre: string; tipo: RemunerationConceptType } | null = null;
  if (parsed.data.concepto_id) {
    const { data, error } = await supabase
      .from("conceptos_remuneracion")
      .select("id, nombre, tipo, es_fijo, activo")
      .eq("id", parsed.data.concepto_id)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle();
    if (error) throw error;
    if (!data || data.es_fijo || !data.activo) {
      return { success: false, message: "El concepto variable no está disponible en esta empresa." };
    }
    concept = data;
  }
  const adjustments = [
    ...storedAdjustments(existingDetails ?? []),
    {
      concepto_id: concept?.id ?? null,
      descripcion: `Ajuste: ${concept?.nombre ?? parsed.data.descripcion}`,
      tipo: concept?.tipo ?? parsed.data.tipo,
      monto: Math.round(parsed.data.monto),
    },
  ];
  const calculation = withAdjustments(inputData, loaded.parametros, loaded.conceptosFijos, adjustments);
  const { data: saved, error: saveError } = await supabase
    .from("liquidaciones")
    .update(liquidationPayload(company.empresa_id, liquidation.periodo, inputData, calculation))
    .eq("id", parsed.data.id)
    .eq("empresa_id", company.empresa_id)
    .eq("estado", "borrador")
    .select("id")
    .maybeSingle();
  if (saveError) {
    console.error(`[remuneraciones] Guardar ajuste falló: ${saveError.code}`);
    return { success: false, message: "No se pudo guardar el ajuste." };
  }
  if (!saved) return { success: false, message: "La liquidación cambió de estado." };

  const replaceError = await replacePayrollDetails(
    supabase,
    company.empresa_id,
    parsed.data.id,
    calculation.detalles,
  );
  revalidatePayrollPaths([liquidation.trabajador_id], [parsed.data.id]);
  const warning = calculation.advertencias.length
    ? calculation.advertencias.join(" ")
    : undefined;
  return replaceError
    ? {
        success: true,
        message: "El ajuste se aplicó, pero hubo un error al guardar sus detalles.",
        warning: [
          "Revisa las líneas de detalle antes de emitirla.",
          warning,
        ].filter(Boolean).join(" "),
      }
    : { success: true, message: "Ajuste aplicado y totales recalculados.", warning };
}

function statusForAction(action: "emitir" | "pagar" | "anular"): PayslipStatus {
  if (action === "emitir") return "emitida";
  if (action === "pagar") return "pagada";
  return "anulada";
}

function chileToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function updatePayslipStatuses(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  action: "emitir" | "pagar" | "anular",
  target: { id: string } | { periodo: string },
) {
  let query = supabase
    .from("liquidaciones")
    .update({
      estado: statusForAction(action),
      ...(action === "pagar" ? { fecha_pago: chileToday() } : {}),
    })
    .eq("empresa_id", companyId);

  if ("id" in target) query = query.eq("id", target.id);
  else query = query.eq("periodo", target.periodo);
  if (action === "emitir") query = query.eq("estado", "borrador");
  if (action === "pagar") query = query.eq("estado", "emitida");
  if (action === "anular") query = query.in("estado", ["borrador", "emitida"]);

  const { data, error } = await query.select("id, trabajador_id");
  if (error) {
    console.error(`[remuneraciones] Cambiar estado falló: ${error.code}`);
    return { data: null, error };
  }
  return { data: data ?? [], error: null };
}

export async function changePayslipStatus(input: unknown): Promise<PayrollActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  const parsed = payrollStatusActionSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: "La solicitud no es válida." };

  const supabase = await createClient();
  const result = await updatePayslipStatuses(
    supabase,
    company.empresa_id,
    parsed.data.accion,
    { id: parsed.data.id },
  );
  if (result.error) return { success: false, message: "No se pudo cambiar el estado de la liquidación." };
  if (!result.data?.length) {
    return { success: false, message: "La liquidación no está en un estado que permita esta acción." };
  }
  revalidatePayrollPaths(
    result.data.map((item) => item.trabajador_id),
    result.data.map((item) => item.id),
  );
  return { success: true, message: "Estado de la liquidación actualizado." };
}

export async function changePayrollPeriodStatus(input: unknown): Promise<PayrollActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  const parsed = payrollPeriodActionSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: "La solicitud no es válida." };

  const supabase = await createClient();
  const result = await updatePayslipStatuses(
    supabase,
    company.empresa_id,
    parsed.data.accion,
    { periodo: parsed.data.periodo },
  );
  if (result.error) return { success: false, message: "No se pudo actualizar el estado de las liquidaciones." };
  if (!result.data?.length) {
    return { success: false, message: "No hay liquidaciones en un estado que permita esta acción." };
  }
  revalidatePayrollPaths(
    result.data.map((item) => item.trabajador_id),
    result.data.map((item) => item.id),
  );
  return {
    success: true,
    message: `Se actualizaron ${result.data.length} liquidación(es).`,
  };
}
