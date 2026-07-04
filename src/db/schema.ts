import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
} from 'drizzle-orm/pg-core';

// ---------- Tipos JSON embebidos en el registro ----------

export type ActivoFormula = {
  activo: string;
  dosis: number; // dosis según receta (por toma de "cada N cápsulas")
  unidad: string; // mg | µg | UI | g | ml
};

export type CapaTinta = {
  ref: number;
  tinta: string; // nombre del producto intermedio
  lote: string; // ej: FPI.01.PI040 / P001
  poe: string; // ej: FPI.01.PI040
  extrusionMl: string; // extrusión por cápsula (ml)
};

export type DatosProceso = {
  temperatura: string; // ºC (aplica a todas las capas, editable)
  tiempoMezclado: string; // min
  tiempoReposo: string; // min
  otros: string;
};

export type Controles = {
  peso: boolean;
  visual: boolean;
  otroControl: string;
  vestimenta: boolean;
  higiene: boolean;
};

// ---------- Tablas ----------

export const registros = pgTable('registros', {
  id: serial('id').primaryKey(),
  estado: text('estado').notNull().default('en_proceso'), // en_proceso | terminado
  // Agrupación por receta/paciente: tarjetas del mismo paciente comparten color
  grupoPaciente: text('grupo_paciente').notNull().default(''),
  tituloFormula: text('titulo_formula').notNull().default(''), // ej: "Fórmula 1", "antioxidante"

  // Datos de la receta
  paciente: text('paciente').notNull().default(''),
  dni: text('dni').notNull().default(''),
  medico: text('medico').notNull().default(''),
  matricula: text('matricula').notNull().default(''),
  fechaReceta: text('fecha_receta').notNull().default(''),
  nroReceta: text('nro_receta').notNull().default(''),
  diagnostico: text('diagnostico').notNull().default(''),
  indicacion: text('indicacion').notNull().default(''), // ej: "En ayunas"

  // Fórmula
  formula: jsonb('formula').$type<ActivoFormula[]>().notNull().default([]),
  dosisCadaNCapsulas: integer('dosis_cada_n_capsulas').notNull().default(1), // 1 | 2
  excipientes: jsonb('excipientes').$type<string[]>().notNull().default([]),

  // Producción
  dias: integer('dias'), // días de tratamiento según receta
  capsulasTotales: integer('capsulas_totales'),
  capsulasPorEnvase: integer('capsulas_por_envase'),
  envases: integer('envases'),
  tipoEnvase: text('tipo_envase').notNull().default('Envase plástico color caramelo'),
  producto: text('producto').notNull().default('CÁPSULAS MULTICAPA DE MANUFACTURA ADITIVA'),
  masaVolumen: text('masa_volumen').notNull().default('CÁPSULAS 00 (1 ML)'),

  // Lote
  lotePrefijo: text('lote_prefijo').notNull().default('PT001'),
  loteNumero: integer('lote_numero'),

  // Capas / productos intermedios
  capas: jsonb('capas').$type<CapaTinta[]>().notNull().default([]),

  // Proceso y controles
  proceso: jsonb('proceso')
    .$type<DatosProceso>()
    .notNull()
    .default({ temperatura: '70', tiempoMezclado: '-', tiempoReposo: '5', otros: '-' }),
  controles: jsonb('controles')
    .$type<Controles>()
    .notNull()
    .default({ peso: true, visual: true, otroControl: '', vestimenta: true, higiene: true }),
  aprobadas: integer('aprobadas'),
  rechazadas: integer('rechazadas').notNull().default(0),

  // Tiempos y responsables
  fechaHoraInicio: text('fecha_hora_inicio').notNull().default(''),
  fechaHoraFin: text('fecha_hora_fin').notNull().default(''),
  operador: text('operador').notNull().default(''),
  supervisor: text('supervisor').notNull().default('DT: Farm. Gonzalo A. Azategui MP 8288'),

  // Fechas del lote (YYYY-MM-DD)
  fechaElab: text('fecha_elab').notNull().default(''),
  fechaVto: text('fecha_vto').notNull().default(''),

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const tintas = pgTable('tintas', {
  id: serial('id').primaryKey(),
  nombre: text('nombre').notNull(), // ej: "Tinta de vitamina D3"
  poe: text('poe').notNull().default(''), // ej: FPI.01.PI007
  activo: boolean('activo').notNull().default(true),
});

export const excipientes = pgTable('excipientes', {
  id: serial('id').primaryKey(),
  nombre: text('nombre').notNull(),
  activo: boolean('activo').notNull().default(true),
});

export const medicos = pgTable('medicos', {
  id: serial('id').primaryKey(),
  nombre: text('nombre').notNull(),
  matricula: text('matricula').notNull().default(''),
});

export const pacientes = pgTable('pacientes', {
  id: serial('id').primaryKey(),
  nombre: text('nombre').notNull(),
  dni: text('dni').notNull().default(''),
});

export const operadores = pgTable('operadores', {
  id: serial('id').primaryKey(),
  nombre: text('nombre').notNull(),
  rol: text('rol').notNull().default('produce'), // produce | revisa
});

export type Registro = typeof registros.$inferSelect;
export type NuevoRegistro = typeof registros.$inferInsert;
