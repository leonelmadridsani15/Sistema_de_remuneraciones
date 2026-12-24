"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  deleteDepartment,
  deleteJob,
  saveDepartment,
  saveJob,
  type ManagementActionResult,
} from "./actions";

type DepartmentItem = { id: string; nombre: string; descripcion: string | null };
type JobItem = {
  id: string;
  nombre: string;
  departamento_id: string | null;
  departamentoNombre: string;
};

function ErrorMessage({ result }: { result: ManagementActionResult | null }) {
  if (!result || result.success) return null;
  return (
    <div className="worker-form-message" role="alert">
      <p>{result.message}</p>
      {result.fieldErrors && (
        <ul>
          {Object.entries(result.fieldErrors).map(([field, message]) => (
            <li key={field}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ManagementPanel({
  departments,
  jobs,
}: {
  departments: DepartmentItem[];
  jobs: JobItem[];
}) {
  const router = useRouter();
  const [result, setResult] = useState<ManagementActionResult | null>(null);
  const [pendingId, setPendingId] = useState("");

  async function submit(
    event: FormEvent<HTMLFormElement>,
    action: (formData: FormData) => Promise<ManagementActionResult>,
  ) {
    event.preventDefault();
    setResult(null);
    setPendingId("form");
    const form = event.currentTarget;
    try {
      const response = await action(new FormData(form));
      setResult(response);
      if (response.success) {
        form.reset();
        router.refresh();
      }
    } finally {
      setPendingId("");
    }
  }

  async function remove(
    id: string,
    action: (id: string) => Promise<ManagementActionResult>,
  ) {
    if (!window.confirm("¿Confirmas que deseas eliminar este registro?")) return;
    setPendingId(id);
    setResult(null);
    try {
      const response = await action(id);
      setResult(response);
      if (response.success) router.refresh();
    } finally {
      setPendingId("");
    }
  }

  return (
    <div className="management-grid">
      <section className="worker-detail-card" id="departamentos">
        <h2>Departamentos</h2>
        <ErrorMessage result={result} />
        <form className="management-create-form" onSubmit={(event) => submit(event, saveDepartment)}>
          <input name="id" type="hidden" value="" />
          <label className="worker-field">
            Nombre
            <input maxLength={100} name="nombre" placeholder="Ej. Operaciones" required />
          </label>
          <label className="worker-field">
            Descripción
            <input maxLength={500} name="descripcion" placeholder="Descripción opcional" />
          </label>
          <button className="button button-primary" disabled={pendingId !== ""} type="submit">
            Crear departamento
          </button>
        </form>
        <div className="management-list">
          {departments.map((department) => (
            <DepartmentRow
              department={department}
              key={department.id}
              onDelete={() => remove(department.id, deleteDepartment)}
              onSave={async (formData) => {
                const response = await saveDepartment(formData);
                setResult(response);
                if (response.success) router.refresh();
              }}
              pending={pendingId === department.id}
            />
          ))}
          {departments.length === 0 && <p className="worker-no-contract">Aún no hay departamentos.</p>}
        </div>
      </section>

      <section className="worker-detail-card" id="cargos">
        <h2>Cargos</h2>
        <ErrorMessage result={result} />
        <form className="management-create-form" onSubmit={(event) => submit(event, saveJob)}>
          <input name="id" type="hidden" value="" />
          <label className="worker-field">
            Nombre del cargo
            <input maxLength={100} name="nombre" placeholder="Ej. Mecánico" required />
          </label>
          <label className="worker-field">
            Departamento
            <select defaultValue="" name="departamento_id">
              <option value="">Sin departamento</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>{department.nombre}</option>
              ))}
            </select>
          </label>
          <button className="button button-primary" disabled={pendingId !== ""} type="submit">
            Crear cargo
          </button>
        </form>
        <div className="management-list">
          {jobs.map((job) => (
            <JobRow
              departments={departments}
              job={job}
              key={job.id}
              onDelete={() => remove(job.id, deleteJob)}
              onSave={async (formData) => {
                const response = await saveJob(formData);
                setResult(response);
                if (response.success) router.refresh();
              }}
              pending={pendingId === job.id}
            />
          ))}
          {jobs.length === 0 && <p className="worker-no-contract">Aún no hay cargos.</p>}
        </div>
      </section>
    </div>
  );
}

function DepartmentRow({
  department,
  onSave,
  onDelete,
  pending,
}: {
  department: DepartmentItem;
  onSave: (formData: FormData) => Promise<void>;
  onDelete: () => void;
  pending: boolean;
}) {
  return (
    <details className="management-row">
      <summary><strong>{department.nombre}</strong><span>Editar o eliminar</span></summary>
      <form className="management-edit-form" action={onSave}>
        <input name="id" type="hidden" value={department.id} />
        <label className="worker-field">Nombre<input defaultValue={department.nombre} maxLength={100} name="nombre" required /></label>
        <label className="worker-field">Descripción<input defaultValue={department.descripcion ?? ""} maxLength={500} name="descripcion" /></label>
        <div className="worker-form-actions">
          <button className="button button-secondary" disabled={pending} type="submit">Guardar</button>
          <button className="button button-quiet" disabled={pending} onClick={onDelete} type="button">Eliminar</button>
        </div>
      </form>
    </details>
  );
}

function JobRow({
  job,
  departments,
  onSave,
  onDelete,
  pending,
}: {
  job: JobItem;
  departments: DepartmentItem[];
  onSave: (formData: FormData) => Promise<void>;
  onDelete: () => void;
  pending: boolean;
}) {
  return (
    <details className="management-row">
      <summary><strong>{job.nombre}</strong><span>{job.departamentoNombre}</span></summary>
      <form className="management-edit-form" action={onSave}>
        <input name="id" type="hidden" value={job.id} />
        <label className="worker-field">Nombre<input defaultValue={job.nombre} maxLength={100} name="nombre" required /></label>
        <label className="worker-field">
          Departamento
          <select defaultValue={job.departamento_id ?? ""} name="departamento_id">
            <option value="">Sin departamento</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.nombre}</option>
            ))}
          </select>
        </label>
        <div className="worker-form-actions">
          <button className="button button-secondary" disabled={pending} type="submit">Guardar</button>
          <button className="button button-quiet" disabled={pending} onClick={onDelete} type="button">Eliminar</button>
        </div>
      </form>
    </details>
  );
}
