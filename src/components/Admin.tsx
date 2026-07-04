'use client';
import { useState } from 'react';
import type { Catalogos } from '@/app/page';

type TablaId = 'tintas' | 'excipientes' | 'medicos' | 'operadores';

const SECCIONES: { id: TablaId; titulo: string; campos: { key: string; label: string }[] }[] = [
  { id: 'tintas', titulo: 'Productos intermedios (tintas)', campos: [
    { key: 'nombre', label: 'Nombre (ej: Tinta de vitamina D3)' },
    { key: 'poe', label: 'Nº POE (ej: FPI.01.PI007)' } ] },
  { id: 'excipientes', titulo: 'Excipientes', campos: [{ key: 'nombre', label: 'Nombre' }] },
  { id: 'medicos', titulo: 'Médicos', campos: [
    { key: 'nombre', label: 'Apellido y nombre' }, { key: 'matricula', label: 'Matrícula' } ] },
  { id: 'operadores', titulo: 'Operadores y supervisores', campos: [
    { key: 'nombre', label: 'Nombre' }, { key: 'rol', label: 'Rol: produce | revisa' } ] },
];

export default function Admin({ catalogos, onCambio }: { catalogos: Catalogos; onCambio: () => void }) {
  const [nuevo, setNuevo] = useState<Record<string, Record<string, string>>>({});

  async function agregar(tabla: TablaId) {
    const datos = nuevo[tabla] ?? {};
    if (!datos.nombre?.trim()) return;
    await fetch('/api/catalogos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tabla, ...datos }),
    });
    setNuevo((n) => ({ ...n, [tabla]: {} }));
    onCambio();
  }

  async function borrar(tabla: TablaId, id: number) {
    if (!confirm('¿Eliminar este ítem?')) return;
    await fetch('/api/catalogos', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tabla, id }),
    });
    onCambio();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {SECCIONES.map((s) => (
        <div key={s.id} className="card p-5">
          <h3 className="mb-3 font-bold">{s.titulo}</h3>
          <ul className="mb-3 max-h-64 space-y-1 overflow-auto text-sm">
            {(catalogos[s.id] as any[]).map((item) => (
              <li key={item.id} className="flex items-center justify-between rounded bg-stone-50 px-2 py-1">
                <span>
                  {item.nombre}
                  {item.poe && <span className="text-stone-400"> · {item.poe}</span>}
                  {item.matricula && <span className="text-stone-400"> · MP {item.matricula}</span>}
                  {item.rol && <span className="text-stone-400"> · {item.rol}</span>}
                </span>
                <button className="text-red-500" onClick={() => borrar(s.id, item.id)}>✕</button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            {s.campos.map((c) => (
              <input key={c.key} className="input flex-1" placeholder={c.label}
                value={nuevo[s.id]?.[c.key] ?? ''}
                onChange={(e) => setNuevo((n) => ({ ...n, [s.id]: { ...n[s.id], [c.key]: e.target.value } }))} />
            ))}
            <button className="btn-primary" onClick={() => agregar(s.id)}>+ Agregar</button>
          </div>
        </div>
      ))}
    </div>
  );
}
