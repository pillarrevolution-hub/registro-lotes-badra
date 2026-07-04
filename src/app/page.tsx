'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Registro } from '@/db/schema';
import LectorRecetas from '@/components/LectorRecetas';
import EnProceso from '@/components/EnProceso';
import Terminados from '@/components/Terminados';
import Admin from '@/components/Admin';

export type Catalogos = {
  tintas: { id: number; nombre: string; poe: string }[];
  excipientes: { id: number; nombre: string }[];
  medicos: { id: number; nombre: string; matricula: string }[];
  pacientes: { id: number; nombre: string; dni: string }[];
  operadores: { id: number; nombre: string; rol: string }[];
};

const TABS = [
  { id: 'lector', label: '📄 Lector de recetas' },
  { id: 'proceso', label: '⚙️ En proceso' },
  { id: 'terminados', label: '✅ Terminados' },
  { id: 'admin', label: '🗂️ Gestión' },
] as const;

export default function Home() {
  const [tab, setTab] = useState<string>('proceso');
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [online, setOnline] = useState(true);

  const recargar = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([
        fetch('/api/registros').then((x) => x.json()),
        fetch('/api/catalogos').then((x) => x.json()),
      ]);
      if (Array.isArray(r)) setRegistros(r);
      if (c && !c.error) setCatalogos(c);
      setOnline(true);
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    recargar();
    const on = () => {
      setOnline(true);
      recargar();
    };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [recargar]);

  const enProceso = registros.filter((r) => r.estado === 'en_proceso');
  const terminados = registros.filter((r) => r.estado === 'terminado');

  return (
    <main className="mx-auto max-w-7xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Registro de Lotes</h1>
          <p className="text-sm text-stone-500">Nueva Farmacia Badra · Producto terminado</p>
        </div>
        {!online && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">
            ⚠ Sin conexión — los cambios se guardan localmente
          </span>
        )}
      </header>

      <nav className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              tab === t.id ? 'bg-pill text-white' : 'bg-white text-ink hover:bg-stone-50 border border-stone-200'
            }`}
          >
            {t.label}
            {t.id === 'proceso' && enProceso.length > 0 && (
              <span className="ml-2 rounded-full bg-white/25 px-2 text-xs">{enProceso.length}</span>
            )}
          </button>
        ))}
      </nav>

      {tab === 'lector' && catalogos && (
        <LectorRecetas onCreados={() => { recargar(); setTab('proceso'); }} />
      )}
      {tab === 'proceso' && catalogos && (
        <EnProceso registros={enProceso} catalogos={catalogos} onCambio={recargar} />
      )}
      {tab === 'terminados' && <Terminados registros={terminados} onCambio={recargar} />}
      {tab === 'admin' && catalogos && <Admin catalogos={catalogos} onCambio={recargar} />}
      {!catalogos && <p className="text-stone-500">Cargando…</p>}
    </main>
  );
}
