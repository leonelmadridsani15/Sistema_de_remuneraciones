"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { finishContract, getContractDocumentUrl } from "./actions";

export function ContractControls({
  id,
  active,
  hasDocument,
}: {
  id: string;
  active: boolean;
  hasDocument: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function openDocument() {
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      setMessage("Permite ventanas emergentes para abrir el documento.");
      return;
    }
    setPending(true);
    setMessage("");
    try {
      const result = await getContractDocumentUrl(id);
      if (!result.success) {
        tab.close();
        setMessage(result.message);
        return;
      }
      tab.location.href = result.url;
    } finally {
      setPending(false);
    }
  }

  async function finish() {
    if (!window.confirm("¿Finalizar el contrato con fecha de hoy?")) return;
    setPending(true);
    setMessage("");
    try {
      const result = await finishContract(id);
      if (!result.success) {
        setMessage(result.message);
        return;
      }
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="contract-controls">
      {hasDocument && (
        <button className="button button-secondary" disabled={pending} onClick={openDocument} type="button">
          {pending ? "Abriendo..." : "Ver / descargar documento"}
        </button>
      )}
      {active && (
        <button className="button button-secondary" disabled={pending} onClick={finish} type="button">
          Finalizar contrato
        </button>
      )}
      {message && <span className="worker-field-error" role="alert">{message}</span>}
    </div>
  );
}
