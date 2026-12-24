"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { isSupportedContractDocument, MAX_CONTRACT_DOCUMENT_SIZE } from "@/lib/utils/contract-document";
import type { ContractType, Contrato } from "@/types/database";
import { saveContract } from "./actions";

type WorkerOption = { id: string; label: string };
type JobOption = { id: string; nombre: string };

export function ContractForm({
  contract,
  workers,
  jobs,
}: {
  contract?: Contrato;
  workers: WorkerOption[];
  jobs: JobOption[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fileError, setFileError] = useState("");
  const [selectedFile, setSelectedFile] = useState("");
  const [contractType, setContractType] = useState<ContractType>(
    contract?.tipo_contrato ?? "indefinido",
  );
  const [savedWarning, setSavedWarning] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setErrors({});
    setFileError("");
    setSavedWarning("");
    const formData = new FormData(event.currentTarget);
    const fileValue = formData.get("documento");
    if (fileValue instanceof File && fileValue.size > 0) {
      if (!(await isSupportedContractDocument(fileValue))) {
        setFileError("El archivo debe ser un PDF, DOC, DOCX, JPG o PNG válido y no superar 10 MB.");
        setPending(false);
        return;
      }
    }

    try {
      const result = await saveContract(formData);
      if (!result.success) {
        setMessage(result.message);
        setErrors(result.errors ?? {});
        return;
      }
      if (result.warning) {
        setSavedWarning(result.warning);
        window.alert(result.warning);
      }
      router.push(`/contratos/${result.id}`);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  if (workers.length === 0) {
    return (
      <section className="worker-card worker-company-required">
        <h2>No hay trabajadores disponibles</h2>
        <p>Registra un trabajador activo antes de crear un contrato.</p>
      </section>
    );
  }

  return (
    <form className="worker-form" onSubmit={onSubmit} noValidate>
      {message && <p className="worker-form-message" role="alert">{message}</p>}
      {savedWarning && <p className="worker-form-message" role="status">{savedWarning}</p>}
      <section className="worker-form-section">
        <div className="worker-section-heading">
          <h2>Datos del contrato</h2>
          <p>Selecciona trabajador, cargo y condiciones de trabajo.</p>
        </div>
        <div className="worker-form-grid">
          <label className="worker-field">
            Trabajador
            <select defaultValue={contract?.trabajador_id ?? ""} name="trabajador_id" required>
              <option value="">Selecciona un trabajador</option>
              {workers.map((worker) => (
                <option key={worker.id} value={worker.id}>{worker.label}</option>
              ))}
            </select>
            {errors.trabajador_id && <span className="worker-field-error">{errors.trabajador_id}</span>}
          </label>
          <label className="worker-field">
            Cargo
            <select defaultValue={contract?.cargo_id ?? ""} name="cargo_id">
              <option value="">Sin cargo</option>
              {jobs.map((job) => <option key={job.id} value={job.id}>{job.nombre}</option>)}
            </select>
            {errors.cargo_id && <span className="worker-field-error">{errors.cargo_id}</span>}
          </label>
          <label className="worker-field">
            Tipo de contrato
            <select
              name="tipo_contrato"
              onChange={(event) => setContractType(event.currentTarget.value as ContractType)}
              value={contractType}
            >
              <option value="indefinido">Indefinido</option>
              <option value="plazo_fijo">Plazo fijo</option>
              <option value="obra_faena">Obra o faena</option>
              <option value="honorarios">Honorarios</option>
            </select>
            {errors.tipo_contrato && <span className="worker-field-error">{errors.tipo_contrato}</span>}
          </label>
          <label className="worker-field">
            Estado
            <select defaultValue={contract?.estado ?? "vigente"} name="estado">
              <option value="vigente">Vigente</option>
              <option value="anexo_pendiente">Anexo pendiente</option>
              <option value="finalizado">Finalizado</option>
            </select>
            {errors.estado && <span className="worker-field-error">{errors.estado}</span>}
          </label>
          <label className="worker-field">
            Fecha de inicio
            <input defaultValue={contract?.fecha_inicio ?? ""} name="fecha_inicio" required type="date" />
            {errors.fecha_inicio && <span className="worker-field-error">{errors.fecha_inicio}</span>}
          </label>
          <label className="worker-field">
            Fecha de término {contractType === "indefinido" ? "(opcional)" : ""}
            <input
              defaultValue={contract?.fecha_termino ?? ""}
              name="fecha_termino"
              required={contractType !== "indefinido"}
              type="date"
            />
            {errors.fecha_termino && <span className="worker-field-error">{errors.fecha_termino}</span>}
          </label>
          <label className="worker-field">
            Sueldo base (CLP)
            <input
              defaultValue={contract?.sueldo_base ?? ""}
              min="0"
              name="sueldo_base"
              required
              step="0.01"
              type="number"
            />
            {errors.sueldo_base && <span className="worker-field-error">{errors.sueldo_base}</span>}
          </label>
          <label className="worker-field">
            Horas semanales
            <input
              defaultValue={contract?.horas_semanales ?? 44}
              max="60"
              min="1"
              name="horas_semanales"
              required
              step="1"
              type="number"
            />
            {errors.horas_semanales && <span className="worker-field-error">{errors.horas_semanales}</span>}
          </label>
          <label className="worker-checkbox worker-form-wide">
            <input
              defaultChecked={contract?.gratificacion_legal ?? true}
              name="gratificacion_legal"
              type="checkbox"
            />
            <span>Considera gratificación legal</span>
          </label>
        </div>
      </section>

      <section className="worker-form-section">
        <div className="worker-section-heading">
          <h2>Documento adjunto</h2>
          <p>PDF, DOC, DOCX, JPG o PNG. Tamaño máximo: 10 MB.</p>
        </div>
        {contract?.documento_nombre && (
          <p className="worker-no-contract">Documento actual: {contract.documento_nombre}</p>
        )}
        <label className="worker-field">
          {contract?.documento_url ? "Reemplazar documento" : "Adjuntar documento"}
          <input
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
            name="documento"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              setSelectedFile(file?.name ?? "");
              setFileError("");
              if (file) {
                if (file.size > MAX_CONTRACT_DOCUMENT_SIZE) {
                  setFileError("El archivo supera el límite de 10 MB.");
                } else {
                  void isSupportedContractDocument(file).then((supported) => {
                    if (!supported) {
                      setFileError("El tipo o contenido del archivo no es válido. Usa PDF, DOC, DOCX, JPG o PNG.");
                    }
                  });
                }
              }
            }}
            type="file"
          />
          {selectedFile && <span className="worker-no-contract">{selectedFile}</span>}
          {fileError && <span className="worker-field-error" role="alert">{fileError}</span>}
        </label>
      </section>
      <div className="worker-form-actions">
        <button className="button button-primary" disabled={pending} type="submit">
          {pending ? "Guardando..." : contract ? "Guardar cambios" : "Crear contrato"}
        </button>
        <button className="button button-secondary" disabled={pending} onClick={() => router.back()} type="button">
          Cancelar
        </button>
      </div>
      <input name="id" type="hidden" value={contract?.id ?? ""} />
    </form>
  );
}
