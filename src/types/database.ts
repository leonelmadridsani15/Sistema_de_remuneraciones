export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "superadmin" | "admin";
export type ContractType = "indefinido" | "plazo_fijo" | "obra_faena" | "honorarios";
export type ContractStatus = "vigente" | "finalizado" | "anexo_pendiente";
export type AttendanceStatus =
  | "presente"
  | "ausente"
  | "atraso"
  | "licencia"
  | "vacaciones"
  | "permiso";
export type OvertimeStatus = "pendiente" | "aprobada" | "rechazada" | "pagada";
export type AbsenceType =
  | "vacaciones"
  | "permiso_con_goce"
  | "permiso_sin_goce"
  | "licencia_medica"
  | "dia_administrativo";
export type AbsenceStatus = "pendiente" | "aprobada" | "rechazada" | "cancelada";
export type RemunerationConceptType =
  | "haber_imponible"
  | "haber_no_imponible"
  | "descuento_legal"
  | "descuento_otro";
export type AdvanceType = "anticipo" | "prestamo_empresa";
export type AdvanceStatus = "activo" | "pagado" | "cancelado";
export type PayslipStatus = "borrador" | "emitida" | "pagada" | "anulada";
export type FiniquitoStatus = "borrador" | "emitido" | "pagado" | "anulado";
export type TerminationCause =
  | "renuncia_voluntaria_159_2"
  | "mutuo_acuerdo_159_1"
  | "vencimiento_plazo_159_4"
  | "conclusion_obra_159_5"
  | "necesidades_empresa_161_1"
  | "despido_disciplinario_160";
export type DocumentType =
  | "contrato"
  | "anexo"
  | "liquidacion"
  | "licencia_medica"
  | "finiquito"
  | "otro";

export interface Empresa {
  id: string;
  razon_social: string;
  rut: string;
  giro: string | null;
  direccion: string | null;
  comuna: string | null;
  ciudad: string | null;
  telefono: string | null;
  email: string | null;
  email_rrhh: string | null;
  representante_legal_nombre: string | null;
  representante_legal_rut: string | null;
  mutual_seguridad: string;
  jornada_semanal_hrs: number;
  dia_pago_habitual: number;
  logo_url: string | null;
  mostrar_logo_documentos: boolean;
  activa: boolean;
  created_at: string;
  updated_at: string;
}

export interface Perfil {
  id: string;
  empresa_id: string | null;
  nombre_completo: string;
  email: string;
  rol: UserRole;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Departamento {
  id: string;
  empresa_id: string;
  nombre: string;
  descripcion: string | null;
  created_at: string;
  updated_at: string;
}

export interface Cargo {
  id: string;
  empresa_id: string;
  departamento_id: string | null;
  nombre: string;
  created_at: string;
  updated_at: string;
}

export interface Trabajador {
  id: string;
  empresa_id: string;
  rut: string;
  nombres: string | null;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  fecha_nacimiento: string | null;
  email: string | null;
  telefono: string | null;
  direccion: string | null;
  afp: "Capital" | "Cuprum" | "Habitat" | "Modelo" | "PlanVital" | "ProVida" | "Uno" | null;
  sistema_salud: "Fonasa" | "Isapre" | null;
  isapre_nombre: string | null;
  plan_isapre_uf: number;
  cargas_familiares: number;
  banco: string | null;
  tipo_cuenta: string | null;
  numero_cuenta: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Contrato {
  id: string;
  empresa_id: string;
  trabajador_id: string;
  cargo_id: string | null;
  tipo_contrato: ContractType;
  fecha_inicio: string;
  fecha_termino: string | null;
  sueldo_base: number;
  gratificacion_legal: boolean;
  horas_semanales: number;
  estado: ContractStatus;
  documento_url: string | null;
  documento_nombre: string | null;
  created_at: string;
  updated_at: string;
}

export interface Turno {
  id: string;
  empresa_id: string;
  nombre: string;
  hora_entrada: string;
  hora_salida: string;
  minutos_colacion: number;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Asistencia {
  id: string;
  empresa_id: string;
  trabajador_id: string;
  turno_id: string | null;
  fecha: string;
  hora_entrada: string | null;
  hora_salida: string | null;
  horas_trabajadas: number;
  horas_extras: number;
  minutos_atraso: number;
  estado: AttendanceStatus;
  observacion: string | null;
  created_at: string;
  updated_at: string;
}

export interface HoraExtra {
  id: string;
  empresa_id: string;
  trabajador_id: string;
  fecha: string;
  cantidad_horas: number;
  recargo_porcentaje: number;
  motivo: string | null;
  estado: OvertimeStatus;
  aprobada_por: string | null;
  created_at: string;
  updated_at: string;
}

export interface VacacionesSaldo {
  id: string;
  empresa_id: string;
  trabajador_id: string;
  dias_acumulados: number;
  dias_tomados: number;
  dias_disponibles: number;
  updated_at: string;
}

export interface SolicitudAusencia {
  id: string;
  empresa_id: string;
  trabajador_id: string;
  tipo: AbsenceType;
  fecha_inicio: string;
  fecha_fin: string;
  dias_habiles: number;
  estado: AbsenceStatus;
  motivo: string | null;
  observacion_admin: string | null;
  resuelto_por: string | null;
  resuelto_at: string | null;
  aprobada_por: string | null;
  created_at: string;
  updated_at: string;
}

export interface ParametroPrevisional {
  id: string;
  empresa_id: string;
  periodo: string;
  valor_uf: number | null;
  valor_utm: number | null;
  sueldo_minimo: number | null;
  tope_imponible_afp_uf: number | null;
  tope_imponible_afc_uf: number | null;
  sis_porcentaje: number;
  created_at: string;
}

export interface ConceptoRemuneracion {
  id: string;
  empresa_id: string;
  codigo: string;
  nombre: string;
  tipo: RemunerationConceptType;
  tributable: boolean;
  monto_default: number;
  es_fijo: boolean;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface AnticipoPrestamo {
  id: string;
  empresa_id: string;
  trabajador_id: string;
  tipo: AdvanceType;
  monto_total: number;
  cuotas: number;
  cuota_actual: number;
  estado: AdvanceStatus;
  fecha_otorgamiento: string;
  created_at: string;
  updated_at: string;
}

export interface Liquidacion {
  id: string;
  empresa_id: string;
  trabajador_id: string;
  contrato_id: string;
  periodo: string;
  periodo_anio: number;
  periodo_mes: number;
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
  fecha_pago: string | null;
  observacion: string | null;
  total_haberes_imponibles: number;
  total_haberes_no_imponibles: number;
  total_descuentos_legales: number;
  total_otros_descuentos: number;
  estado: PayslipStatus;
  created_at: string;
  updated_at: string;
}

export interface LiquidacionDetalle {
  id: string;
  empresa_id: string;
  liquidacion_id: string;
  concepto_id: string | null;
  descripcion: string;
  tipo: RemunerationConceptType;
  monto: number;
  created_at: string;
}

export interface Finiquito {
  id: string;
  empresa_id: string;
  trabajador_id: string;
  contrato_id: string;
  fecha_inicio_contrato: string;
  fecha_termino: string;
  causal_termino: TerminationCause;
  aviso_previo_dado: boolean;
  base_calculo_mensual: number;
  anos_servicio: number;
  dias_vacaciones_pendientes: number;
  monto_vacaciones_proporcionales: number;
  monto_mes_aviso: number;
  monto_anos_servicio: number;
  otros_haberes: number;
  descuentos_afc_empleador: number;
  otros_descuentos: number;
  total_haberes: number;
  total_descuentos: number;
  total_finiquito: number;
  estado: FiniquitoStatus;
  observacion: string | null;
  created_at: string;
}

export interface Documento {
  id: string;
  empresa_id: string;
  trabajador_id: string | null;
  tipo: DocumentType;
  nombre_archivo: string;
  storage_path: string;
  created_at: string;
}

export interface AuditoriaLog {
  id: string;
  empresa_id: string;
  usuario_id: string | null;
  accion: string;
  tabla_afectada: string;
  registro_id: string | null;
  detalles: Json | null;
  created_at: string;
}

type TableDefinition<Row, Required extends keyof Row = never> = {
  Row: { [Key in keyof Row]: Row[Key] };
  Insert: { [Key in Required]: Row[Key] } & {
    [Key in Exclude<keyof Row, Required>]?: Row[Key];
  };
  Update: { [Key in keyof Row]?: Row[Key] };
  Relationships: [];
};

type Empty = { [_ in never]: never };

export interface Database {
  public: {
    Tables: {
      empresas: TableDefinition<Empresa, "razon_social" | "rut">;
      perfiles: TableDefinition<Perfil, "id" | "nombre_completo" | "email" | "rol">;
      departamentos: TableDefinition<Departamento, "empresa_id" | "nombre">;
      cargos: TableDefinition<Cargo, "empresa_id" | "nombre">;
      trabajadores: TableDefinition<Trabajador, "empresa_id" | "rut">;
      contratos: TableDefinition<Contrato, "empresa_id" | "trabajador_id" | "tipo_contrato" | "fecha_inicio">;
      turnos: TableDefinition<Turno, "empresa_id" | "nombre" | "hora_entrada" | "hora_salida">;
      asistencias: TableDefinition<Asistencia, "empresa_id" | "trabajador_id" | "fecha">;
      horas_extras: TableDefinition<HoraExtra, "empresa_id" | "trabajador_id" | "fecha" | "cantidad_horas">;
      vacaciones_saldos: TableDefinition<VacacionesSaldo, "empresa_id" | "trabajador_id">;
      solicitudes_ausencia: TableDefinition<
        SolicitudAusencia,
        "empresa_id" | "trabajador_id" | "tipo" | "fecha_inicio" | "fecha_fin" | "dias_habiles"
      >;
      parametros_previsionales: TableDefinition<ParametroPrevisional, "empresa_id" | "periodo">;
      conceptos_remuneracion: TableDefinition<
        ConceptoRemuneracion,
        "empresa_id" | "codigo" | "nombre" | "tipo"
      >;
      anticipos_prestamos: TableDefinition<
        AnticipoPrestamo,
        "empresa_id" | "trabajador_id" | "tipo" | "monto_total" | "fecha_otorgamiento"
      >;
      liquidaciones: TableDefinition<
        Liquidacion,
        | "empresa_id"
        | "trabajador_id"
        | "contrato_id"
        | "periodo"
        | "periodo_anio"
        | "periodo_mes"
      >;
      liquidacion_detalles: TableDefinition<
        LiquidacionDetalle,
        "empresa_id" | "liquidacion_id" | "descripcion" | "tipo"
      >;
      finiquitos: TableDefinition<
        Finiquito,
        | "empresa_id"
        | "trabajador_id"
        | "contrato_id"
        | "fecha_inicio_contrato"
        | "fecha_termino"
        | "causal_termino"
        | "base_calculo_mensual"
        | "total_haberes"
        | "total_descuentos"
        | "total_finiquito"
      >;
      documentos: TableDefinition<
        Documento,
        "empresa_id" | "tipo" | "nombre_archivo" | "storage_path"
      >;
      auditoria_logs: TableDefinition<AuditoriaLog, "empresa_id" | "accion" | "tabla_afectada">;
    };
    Views: Empty;
    Functions: {
      get_user_empresa_id: { Args: Empty; Returns: string | null };
      is_superadmin: { Args: Empty; Returns: boolean };
      emitir_finiquito: {
        Args: { p_empresa_id: string; p_finiquito_id: string };
        Returns: boolean;
      };
      anular_finiquito: {
        Args: { p_empresa_id: string; p_finiquito_id: string };
        Returns: boolean;
      };
    };
    Enums: Empty;
    CompositeTypes: Empty;
  };
}
