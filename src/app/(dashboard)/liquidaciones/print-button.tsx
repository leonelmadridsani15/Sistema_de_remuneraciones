"use client";

export function PrintButton() {
  return (
    <button className="button button-secondary no-print" onClick={() => window.print()} type="button">
      Imprimir / Guardar PDF
    </button>
  );
}
