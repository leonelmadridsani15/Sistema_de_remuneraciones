import type {
  ContractType,
  PayslipStatus,
  RemunerationConceptType,
} from "@/types/database";

export type ReportRecord = {
  periodo: string;
  estado: PayslipStatus;
  trabajador: {
    rut: string;
    nombres: string | null;
    apellido_paterno: string | null;
    apellido_materno: string | null;
    afp: string | null;
    sistema_salud: "Fonasa" | "Isapre" | null;
    isapre_nombre: string | null;
  };
  contrato: {
    tipo_contrato: ContractType;
  } | null;
  departamento: string;
  dias_trabajados: number;
  sueldo_base: number;
  horas_extras_cantidad: number;
  horas_extras_monto: number;
  gratificacion_legal: number;
  total_imponible: number;
  total_no_imponible: number;
  total_haberes: number;
  descuento_afp: number;
  descuento_salud: number;
  descuento_afc: number;
  impuesto_unico: number;
  otros_descuentos: number;
  total_descuentos: number;
  sueldo_liquido: number;
  detalles: {
    descripcion: string;
    tipo: RemunerationConceptType;
    monto: number;
  }[];
};

export type ReportParameters = {
  valor_uf: number | null;
  tope_imponible_afp_uf: number | null;
  tope_imponible_afc_uf: number | null;
  sis_porcentaje: number;
} | null;

export type PayrollReportData = {
  liquidaciones: ReportRecord[];
  parametros: ReportParameters;
};
