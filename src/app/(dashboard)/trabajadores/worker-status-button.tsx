"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setWorkerActive } from "./actions";

export function WorkerStatusButton({
  id,
  active,
  label,
}: {
  id: string;
  active: boolean;
  label: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleClick() {
    if (!active && !window.confirm("¿Deseas desactivar a este trabajador?")) return;
    setPending(true);
    setError("");

    try {
      const result = await setWorkerActive(id, active);
      if (!result.success) {
        setError(result.message);
        return;
      }
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="worker-status-control">
      <button
        className="worker-action-button"
        disabled={pending}
        onClick={handleClick}
        type="button"
      >
        {pending ? "Guardando…" : label}
      </button>
      {error && <span className="worker-action-error" role="alert">{error}</span>}
    </span>
  );
}
