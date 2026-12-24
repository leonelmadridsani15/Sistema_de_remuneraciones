import type { FiniquitoStatus, TerminationCause } from "@/types/database";

export const terminationCauseLabels: Record<TerminationCause, string> = {
  renuncia_voluntaria_159_2: "Renuncia voluntaria · Art. 159 N° 2",
  mutuo_acuerdo_159_1: "Mutuo acuerdo · Art. 159 N° 1",
  vencimiento_plazo_159_4: "Vencimiento del plazo · Art. 159 N° 4",
  conclusion_obra_159_5: "Conclusión del trabajo o servicio · Art. 159 N° 5",
  necesidades_empresa_161_1: "Necesidades de la empresa · Art. 161 N° 1",
  despido_disciplinario_160: "Causal disciplinaria · Art. 160",
};

export const finiquitoStatusLabels: Record<FiniquitoStatus, string> = {
  borrador: "Borrador",
  emitido: "Emitido",
  pagado: "Pagado",
  anulado: "Anulado",
};
