"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  calculateFiniquito,
  FiniquitoCalculationError,
  type FiniquitoCalculation,
} from "@/lib/finiquitos/calculo";
import {
  FiniquitoDataError,
  loadFiniquitoCalculationInput,
} from "@/lib/finiquitos/server-data";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import {
  finiquitoInputSchema,
  finiquitoStatusSchema,
} from "@/lib/validations/finiquito";

export type FiniquitoActionResult =
  | { success: true; message: string; id?: string; calculation?: FiniquitoCalculation }
  | { success: false; message: string; errors?: Record<string, string> };

function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

function revalidateFiniquitoPaths(id?: string, workerId?: string) {
  revalidatePath("/finiquitos");
  revalidatePath("/dashboard/finiquitos");
  revalidatePath("/contratos");
  revalidatePath("/trabajadores");
  revalidatePath("/dashboard/trabajadores");
  if (id) {
    revalidatePath(`/finiquitos/${id}`);
    revalidatePath(`/dashboard/finiquitos/${id}`);
  }
  if (workerId) {
    revalidatePath(`/trabajadores/${workerId}`);
    revalidatePath(`/dashboard/trabajadores/${workerId}`);
  }
}

async function getCalculation(companyId: string, input: z.output<typeof finiquitoInputSchema>) {
  const calculationInput = await loadFiniquitoCalculationInput(companyId, input);
  return calculateFiniquito(calculationInput);
}

export async function simulateFiniquito(input: unknown): Promise<FiniquitoActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = finiquitoInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del finiquito.",
      errors: fieldErrors(parsed.error),
    };
  }

  try {
    const calculation = await getCalculation(company.empresa_id, parsed.data);
    return { success: true, message: "Simulación actualizada.", calculation };
  } catch (error) {
    if (error instanceof FiniquitoDataError || error instanceof FiniquitoCalculationError) {
      return { success: false, message: error.message };
    }
    const code = typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "desconocido";
    console.error(`[finiquitos] Simular finiquito falló: ${code}.`);
    return { success: false, message: "No se pudo calcular la simulación." };
  }
}

export async function createFiniquitoDraft(input: unknown): Promise<FiniquitoActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = finiquitoInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos antes de guardar el borrador.",
      errors: fieldErrors(parsed.error),
    };
  }

  try {
    const calculationInput = await loadFiniquitoCalculationInput(company.empresa_id, parsed.data);
    const calculation = calculateFiniquito(calculationInput);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("finiquitos")
      .insert({
        empresa_id: company.empresa_id,
        trabajador_id: parsed.data.trabajador_id,
        contrato_id: parsed.data.contrato_id,
        fecha_inicio_contrato: calculationInput.contrato.fecha_inicio,
        fecha_termino: parsed.data.fecha_termino,
        causal_termino: parsed.data.causal_termino,
        aviso_previo_dado: parsed.data.aviso_previo_dado,
        base_calculo_mensual: parsed.data.base_calculo_mensual,
        anos_servicio: calculation.anos_servicio,
        dias_vacaciones_pendientes: calculation.dias_vacaciones_pendientes,
        monto_vacaciones_proporcionales: calculation.monto_vacaciones_proporcionales,
        monto_mes_aviso: calculation.monto_mes_aviso,
        monto_anos_servicio: calculation.monto_anos_servicio,
        otros_haberes: calculation.otros_haberes,
        descuentos_afc_empleador: calculation.descuentos_afc_empleador,
        otros_descuentos: calculation.otros_descuentos,
        total_haberes: calculation.total_haberes,
        total_descuentos: calculation.total_descuentos,
        total_finiquito: calculation.total_finiquito,
        estado: "borrador",
        observacion: parsed.data.observacion || null,
      })
      .select("id")
      .single();

    if (error) {
      console.error(`[finiquitos] Crear borrador falló: ${error.code}`);
      return {
        success: false,
        message: error.code === "23505"
          ? "Ya existe un finiquito no anulado para este contrato."
          : "No se pudo guardar el borrador del finiquito.",
      };
    }

    revalidateFiniquitoPaths(data.id, parsed.data.trabajador_id);
    return {
      success: true,
      message: "Borrador de finiquito guardado.",
      id: data.id,
      calculation,
    };
  } catch (error) {
    if (error instanceof FiniquitoDataError || error instanceof FiniquitoCalculationError) {
      return { success: false, message: error.message };
    }
    const code = typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "desconocido";
    console.error(`[finiquitos] Crear borrador falló: ${code}.`);
    return { success: false, message: "No se pudo guardar el borrador del finiquito." };
  }
}

function mapStatusError(message: string, action: "emitir" | "pagar" | "anular") {
  if (message.includes("No se puede emitir un finiquito con fecha futura")) {
    return "No se puede emitir un finiquito con fecha de término futura.";
  }
  if (message.includes("contrato ya no está vigente")) {
    return "El contrato ya no está vigente; no se emitió el finiquito.";
  }
  if (action === "emitir") return "No se pudo emitir el finiquito; verifica que siga en borrador y que el contrato esté vigente.";
  if (action === "pagar") return "Solo se puede marcar pagado un finiquito emitido.";
  return "No se pudo anular el finiquito. Los finiquitos pagados no se pueden anular.";
}

export async function changeFiniquitoStatus(input: unknown): Promise<FiniquitoActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = finiquitoStatusSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: "La solicitud no es válida." };

  const supabase = await createClient();
  const { data: finiquito, error: readError } = await supabase
    .from("finiquitos")
    .select("id, trabajador_id, estado, fecha_termino")
    .eq("id", parsed.data.id)
    .eq("empresa_id", company.empresa_id)
    .maybeSingle();
  if (readError) throw readError;
  if (!finiquito) return { success: false, message: "No se encontró el finiquito." };

  if (parsed.data.accion === "emitir") {
    const { data, error } = await supabase.rpc("emitir_finiquito", {
      p_empresa_id: company.empresa_id,
      p_finiquito_id: finiquito.id,
    });
    if (error) {
      console.error(`[finiquitos] Emitir finiquito falló: ${error.code}`);
      return { success: false, message: mapStatusError(error.message, "emitir") };
    }
    revalidateFiniquitoPaths(finiquito.id, finiquito.trabajador_id);
    return {
      success: true,
      message: data
        ? "Finiquito emitido; contrato finalizado y trabajador desvinculado."
        : "Finiquito emitido y contrato finalizado. El trabajador sigue activo porque mantiene otro contrato vigente.",
    };
  }

  if (parsed.data.accion === "anular") {
    const { data, error } = await supabase.rpc("anular_finiquito", {
      p_empresa_id: company.empresa_id,
      p_finiquito_id: finiquito.id,
    });
    if (error) {
      console.error(`[finiquitos] Anular finiquito falló: ${error.code}`);
      return { success: false, message: mapStatusError(error.message, "anular") };
    }
    revalidateFiniquitoPaths(finiquito.id, finiquito.trabajador_id);
    return {
      success: true,
      message: data
        ? "Finiquito anulado; contrato reabierto y trabajador reactivado."
        : "Borrador anulado.",
    };
  }

  const { data, error } = await supabase
    .from("finiquitos")
    .update({ estado: "pagado" })
    .eq("id", finiquito.id)
    .eq("empresa_id", company.empresa_id)
    .eq("estado", "emitido")
    .select("id")
    .maybeSingle();
  if (error) {
    console.error(`[finiquitos] Marcar como pagado falló: ${error.code}`);
    return { success: false, message: "No se pudo actualizar el estado del finiquito." };
  }
  if (!data) return { success: false, message: mapStatusError("", "pagar") };

  revalidateFiniquitoPaths(finiquito.id, finiquito.trabajador_id);
  return { success: true, message: "Finiquito marcado como pagado." };
}
