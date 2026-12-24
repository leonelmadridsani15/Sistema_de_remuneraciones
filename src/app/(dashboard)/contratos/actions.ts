"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import {
  isSupportedContractDocument,
  sanitizeContractDocumentName,
} from "@/lib/utils/contract-document";
import { contractSchema } from "@/lib/validations/contract";

const BUCKET = "contratos";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ContractActionResult =
  | { success: true; id: string; warning?: string }
  | { success: false; message: string; errors?: Record<string, string> };

function formText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function validationErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

function getContractInput(formData: FormData) {
  return contractSchema.safeParse({
    id: formText(formData, "id"),
    trabajador_id: formText(formData, "trabajador_id"),
    cargo_id: formText(formData, "cargo_id"),
    tipo_contrato: formText(formData, "tipo_contrato"),
    fecha_inicio: formText(formData, "fecha_inicio"),
    fecha_termino: formText(formData, "fecha_termino"),
    sueldo_base: formText(formData, "sueldo_base"),
    gratificacion_legal: formData.get("gratificacion_legal") === "on",
    horas_semanales: formText(formData, "horas_semanales"),
    estado: formText(formData, "estado"),
  });
}

function documentFrom(formData: FormData) {
  const value = formData.get("documento");
  return value instanceof File && value.size > 0 ? value : null;
}

async function saveDocument(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  contractId: string,
  file: File,
) {
  if (!(await isSupportedContractDocument(file))) {
    return {
      error: "El archivo debe ser PDF, DOC, DOCX, JPG o PNG válido y no superar 10 MB.",
    };
  }

  const path = `${companyId}/${contractId}/${Date.now()}-${sanitizeContractDocumentName(file.name)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) {
    console.error(`[contratos] Subida de documento falló: ${error.message}`);
    return { error: "No se pudo subir el documento. Revisa la migración y el bucket privado." };
  }

  return { path };
}

function revalidateContractPaths(id?: string, workerId?: string) {
  revalidatePath("/contratos");
  revalidatePath("/dashboard/trabajadores");
  revalidatePath("/trabajadores");
  if (id) {
    revalidatePath(`/contratos/${id}`);
    revalidatePath(`/contratos/${id}/editar`);
  }
  if (workerId) {
    revalidatePath(`/trabajadores/${workerId}`);
    revalidatePath(`/dashboard/trabajadores/${workerId}`);
  }
}

export async function saveContract(formData: FormData): Promise<ContractActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = getContractInput(formData);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del contrato.",
      errors: validationErrors(parsed.error),
    };
  }
  const input = parsed.data;
  const file = documentFrom(formData);
  if (file && !(await isSupportedContractDocument(file))) {
    return {
      success: false,
      message: "El archivo debe ser PDF, DOC, DOCX, JPG o PNG válido y no superar 10 MB.",
    };
  }

  const supabase = await createClient();
  const { data: worker, error: workerError } = await supabase
    .from("trabajadores")
    .select("id")
    .eq("id", input.trabajador_id)
    .eq("empresa_id", company.empresa_id)
    .maybeSingle();
  if (workerError) throw workerError;
  if (!worker) return { success: false, message: "El trabajador no pertenece a esta empresa." };

  const cargoId = input.cargo_id || null;
  if (cargoId) {
    const { data: job, error: jobError } = await supabase
      .from("cargos")
      .select("id")
      .eq("id", cargoId)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle();
    if (jobError) throw jobError;
    if (!job) return { success: false, message: "El cargo no pertenece a esta empresa." };
  }

  let existing:
    | { id: string; documento_url: string | null; documento_nombre: string | null }
    | null = null;
  if (input.id) {
    const { data, error } = await supabase
      .from("contratos")
      .select("id, documento_url, documento_nombre")
      .eq("id", input.id)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return { success: false, message: "No se encontró el contrato en esta empresa." };
    existing = data;
  }

  const payload = {
    trabajador_id: input.trabajador_id,
    cargo_id: cargoId,
    tipo_contrato: input.tipo_contrato,
    fecha_inicio: input.fecha_inicio,
    fecha_termino: input.fecha_termino,
    sueldo_base: input.sueldo_base,
    gratificacion_legal: input.gratificacion_legal,
    horas_semanales: input.horas_semanales,
    estado: input.estado,
  };

  let contractId = input.id || "";
  if (!contractId) {
    const { data, error } = await supabase
      .from("contratos")
      .insert({ ...payload, empresa_id: company.empresa_id })
      .select("id")
      .single();
    if (error) {
      console.error(`[contratos] Crear falló: ${error.code}`);
      return { success: false, message: "No se pudo crear el contrato." };
    }
    contractId = data.id;
  }

  let uploadedPath: string | null = null;
  if (file) {
    const uploaded = await saveDocument(supabase, company.empresa_id, contractId, file);
    if ("error" in uploaded) {
      if (!existing) {
        const { error: cleanupError } = await supabase
          .from("contratos")
          .delete()
          .eq("id", contractId)
          .eq("empresa_id", company.empresa_id);
        if (cleanupError) {
          console.error(`[contratos] Reversión de contrato falló: ${cleanupError.code}`);
        }
      }
      return {
        success: false,
        message: uploaded.error ?? "No se pudo subir el documento.",
      };
    }
    uploadedPath = uploaded.path;
  }

  const updatePayload = {
    ...payload,
    ...(uploadedPath
      ? { documento_url: uploadedPath, documento_nombre: file?.name ?? null }
      : {}),
  };

  if (existing) {
    const { data, error } = await supabase
      .from("contratos")
      .update(updatePayload)
      .eq("id", contractId)
      .eq("empresa_id", company.empresa_id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([uploadedPath]);
        if (cleanupError) {
          console.error(`[contratos] Limpieza de archivo nuevo falló: ${cleanupError.message}`);
        }
      }
      if (error) console.error(`[contratos] Actualizar falló: ${error.code}`);
      return { success: false, message: "No se pudo actualizar el contrato." };
    }
  } else if (uploadedPath) {
    const { error } = await supabase
      .from("contratos")
      .update({ documento_url: uploadedPath, documento_nombre: file?.name ?? null })
      .eq("id", contractId)
      .eq("empresa_id", company.empresa_id);
    if (error) {
      const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([uploadedPath]);
      if (cleanupError) {
        console.error(`[contratos] Limpieza de archivo subido falló: ${cleanupError.message}`);
      }
      const { error: contractCleanupError } = await supabase
        .from("contratos")
        .delete()
        .eq("id", contractId)
        .eq("empresa_id", company.empresa_id);
      if (contractCleanupError) {
        console.error(
          `[contratos] Limpieza de contrato creado sin documento falló: ${contractCleanupError.code}`,
        );
      }
      console.error(`[contratos] Guardar referencia de documento falló: ${error.code}`);
      return { success: false, message: "El contrato se creó, pero no se pudo asociar el documento." };
    }
  }

  let warning: string | undefined;
  if (uploadedPath && existing?.documento_url) {
    const { error } = await supabase.storage.from(BUCKET).remove([existing.documento_url]);
    if (error) {
      console.error(`[contratos] Eliminar documento anterior falló: ${error.message}`);
      warning = "El contrato se guardó, pero el archivo anterior no se pudo eliminar.";
    }
  }

  revalidateContractPaths(contractId, input.trabajador_id);
  return { success: true, id: contractId, warning };
}

export async function finishContract(id: string): Promise<ContractActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  if (!UUID_PATTERN.test(id)) return { success: false, message: "El contrato no es válido." };

  const supabase = await createClient();
  const { data: contract, error: contractError } = await supabase
    .from("contratos")
    .select("id, trabajador_id, fecha_inicio, estado")
    .eq("id", id)
    .eq("empresa_id", company.empresa_id)
    .maybeSingle();
  if (contractError) throw contractError;
  if (!contract) return { success: false, message: "No se encontró el contrato." };
  if (contract.estado === "finalizado") {
    return { success: false, message: "El contrato ya está finalizado." };
  }

  const endDate = new Date().toISOString().slice(0, 10);
  const fechaTermino = endDate < contract.fecha_inicio ? contract.fecha_inicio : endDate;
  const { error } = await supabase
    .from("contratos")
    .update({ estado: "finalizado", fecha_termino: fechaTermino })
    .eq("id", contract.id)
    .eq("empresa_id", company.empresa_id);
  if (error) {
    console.error(`[contratos] Finalizar contrato falló: ${error.code}`);
    return { success: false, message: "No se pudo finalizar el contrato." };
  }

  revalidateContractPaths(id, contract.trabajador_id);
  return { success: true, id };
}

export async function getContractDocumentUrl(
  id: string,
): Promise<{ success: true; url: string } | { success: false; message: string }> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  if (!UUID_PATTERN.test(id)) return { success: false, message: "El contrato no es válido." };

  const supabase = await createClient();
  const { data: contract, error } = await supabase
    .from("contratos")
    .select("documento_url, documento_nombre")
    .eq("id", id)
    .eq("empresa_id", company.empresa_id)
    .maybeSingle();
  if (error) throw error;
  if (!contract?.documento_url) {
    return { success: false, message: "Este contrato no tiene documento adjunto." };
  }

  const root = `${company.empresa_id}/${id}/`;
  if (!contract.documento_url.startsWith(root)) {
    console.error(`[contratos] Ruta de documento no coincide con contrato ${id}.`);
    return { success: false, message: "La ruta del documento no es válida." };
  }

  const { data, error: signedUrlError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(contract.documento_url, 60, {
      download: contract.documento_nombre || true,
    });
  if (signedUrlError) {
    console.error(`[contratos] Firmar URL de documento falló: ${signedUrlError.message}`);
    return { success: false, message: "No se pudo generar el enlace seguro del documento." };
  }

  return { success: true, url: data.signedUrl };
}
