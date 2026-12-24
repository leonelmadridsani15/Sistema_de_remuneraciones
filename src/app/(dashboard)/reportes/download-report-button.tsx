"use client";

import { useState } from "react";

export function DownloadReportButton({
  href,
  filename,
  label,
}: {
  href: string;
  filename: string;
  label: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(href);
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { message?: string } | null;
        setError(result?.message ?? "No se pudo generar el archivo.");
        return;
      }

      const objectUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setError("No se pudo conectar para descargar el archivo. Intenta nuevamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="report-download-action">
      <button
        className="button button-secondary"
        disabled={pending}
        onClick={() => void download()}
        type="button"
      >
        {pending ? "Preparando archivo..." : label}
      </button>
      {error && <span className="report-download-error" role="alert">{error}</span>}
    </div>
  );
}
