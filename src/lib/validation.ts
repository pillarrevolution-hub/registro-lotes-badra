import { z } from 'zod';

// ---------------------------------------------------------------
// Validación ESTRICTA para marcar un registro como TERMINADO.
// Si falta cualquier campo requerido, el sistema bloquea el paso.
// Se usa igual en el cliente (feedback inmediato) y en el servidor.
// ---------------------------------------------------------------

export const registroTerminadoSchema = z.object({
  paciente: z.string().min(1, 'Nombre del paciente'),
  medico: z.string().min(1, 'Nombre del médico'),
  matricula: z.string().min(1, 'Matrícula del médico'),
  indicacion: z.string().min(1, 'Indicación médica'),
  formula: z
    .array(
      z.object({
        activo: z.string().min(1),
        dosis: z.number().positive(),
        unidad: z.string().min(1),
      })
    )
    .min(1, 'Fórmula: al menos un activo'),
  dosisCadaNCapsulas: z.number().int().min(1).max(4),
  excipientes: z.array(z.string()).min(1, 'Excipientes: seleccioná al menos uno'),
  capsulasTotales: z.number().int().positive('Cantidad total de cápsulas'),
  capsulasPorEnvase: z.number().int().positive('Cápsulas por envase'),
  envases: z.number().int().positive('Cantidad de envases'),
  tipoEnvase: z.string().min(1, 'Tipo de envase'),
  producto: z.string().min(1, 'Nombre del producto'),
  masaVolumen: z.string().min(1, 'Masa o volumen de las unidades'),
  lotePrefijo: z.string().min(1, 'Prefijo de lote'),
  loteNumero: z.number().int().positive('Número de lote'),
  capas: z
    .array(
      z.object({
        ref: z.number(),
        tinta: z.string().min(1),
        lote: z.string().min(1),
        poe: z.string(),
        extrusionMl: z.string().min(1),
      })
    )
    .min(1, 'Productos intermedios: al menos una capa con tinta, lote y extrusión'),
  aprobadas: z.number().int().min(0, 'Unidades aprobadas'),
  rechazadas: z.number().int().min(0),
  fechaHoraInicio: z.string().min(1, 'Fecha y hora de inicio de producción'),
  fechaHoraFin: z.string().min(1, 'Fecha y hora de finalización'),
  operador: z.string().min(1, 'Operador (quién produjo)'),
  supervisor: z.string().min(1, 'Supervisor (quién revisó)'),
  fechaElab: z.string().min(1, 'Fecha de elaboración'),
  fechaVto: z.string().min(1, 'Fecha de vencimiento'),
});

// Devuelve lista legible de lo que falta (o null si está completo)
export function faltantes(data: unknown): string[] | null {
  const r = registroTerminadoSchema.safeParse(data);
  if (r.success) return null;
  const msgs = new Set<string>();
  for (const issue of r.error.issues) {
    msgs.add(issue.message === 'Required' ? issue.path.join('.') : issue.message);
  }
  return Array.from(msgs);
}
