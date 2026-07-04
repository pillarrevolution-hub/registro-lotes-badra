import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { tintas, excipientes, medicos, pacientes, operadores } from '@/db/schema';
import { eq } from 'drizzle-orm';

const TABLAS = { tintas, excipientes, medicos, pacientes, operadores } as const;
type Tabla = keyof typeof TABLAS;

export async function GET() {
  const [t, e, m, p, o] = await Promise.all([
    db.select().from(tintas),
    db.select().from(excipientes),
    db.select().from(medicos),
    db.select().from(pacientes),
    db.select().from(operadores),
  ]);
  return NextResponse.json({ tintas: t, excipientes: e, medicos: m, pacientes: p, operadores: o });
}

export async function POST(req: NextRequest) {
  const { tabla, ...datos } = await req.json();
  const t = TABLAS[tabla as Tabla];
  if (!t) return NextResponse.json({ error: 'Tabla inválida' }, { status: 400 });
  const [row] = await db.insert(t).values(datos).returning();
  return NextResponse.json(row);
}

export async function DELETE(req: NextRequest) {
  const { tabla, id } = await req.json();
  const t = TABLAS[tabla as Tabla];
  if (!t) return NextResponse.json({ error: 'Tabla inválida' }, { status: 400 });
  await db.delete(t).where(eq(t.id, id));
  return NextResponse.json({ ok: true });
}
