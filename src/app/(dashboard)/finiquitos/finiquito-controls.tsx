"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { FiniquitoStatus } from "@/types/database";
import { changeFiniquitoStatus } from "./actions";

export function FiniquitoControls({
  id,
  estado,
}: {
  id: string;
  estado: FiniquitoStatus;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function run(accion: "emitir" | "pagar" | "anular") {
    const confirmations = {
      emitir: "Al emitir, el contrato se finalizará y el trabajador se marcará inactivo si no mantiene otro contrato vigente. ¿Continuar?",
      pagar: "¿Confirmas que el finiquito fue pagado?",
      anular: "¿Confirmas que deseas anular este finiquito? Si ya fue emitido, el contrato se reabrirá.",
    };
    if (!window.confirm(confirmations[accion])) return;

    setPending(true);
    setMessage("");
    try {
      const result = await changeFiniquitoStatus({ id, accion });
      setMessage(result.message);
      if (result.success) router.refresh();
    } catch {
      setMessage("No se pudo actualizar el finiquito. Intenta nuevamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="finiquito-controls">
      {estado === "borrador" && (
        <button
          className="worker-action-button"
          disabled={pending}
          onClick={() => void run("emitir")}
          type="button"
        >
          Emitir
        </button>
      )}
      {estado === "emitido" && (
        <button
          className="worker-action-button"
          disabled={pending}
          onClick={() => void run("pagar")}
          type="button"
        >
          Marcar pagado
        </button>
      )}
      {(estado === "borrador" || estado === "emitido") && (
        <button
          className="worker-action-button finiquito-cancel-button"
          disabled={pending}
          onClick={() => void run("anular")}
          type="button"
        >
          Anular
        </button>
      )}
      {message && <span aria-live="polite" className="finiquito-action-message">{message}</span>}
    </div>
  );
}
