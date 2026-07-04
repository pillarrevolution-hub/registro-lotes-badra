'use client';
import { useState } from 'react';
import type { Registro } from '@/db/schema';
import { colorDeGrupo } from '@/lib/colors';
import { formatoLote, fechaAR } from '@/lib/utils';
import { generarRotulo } from '@/lib/rotulo';
import { SUCURSALES } from '@/lib/config';

export default function Terminados({
  registros,
  onCambio,
}: {
  registros: Registro[];
  onCambio: () => void;
}) {
  const [rotuloDe, setRotuloDe] = useState<Registro | null>(null);
  const [sucursal, setSucursal] = useState(SUCURSALES[0].id);
  const [copiado, setCopiado] = useState(false);

  async function reabrir(r: Registro) {
    await fetch(`/api/registros/${r.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...r, estado: 'en_proceso' }),
    });
    onCambio();
  }

  async function copiar(texto: string) {
    await navigator.clipboard.writeText(texto);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1500);
  }

  if (registros.length === 0) {
    return <div className="card p-10 text-center text-stone-500">Todavía no hay registros terminados.</div>;
  }

  return (
    <div className="space-y-3">
      {registros.map((r) => {
        const color = colorDeGrupo(r.grupoPaciente || r.paciente);
        return (
          <div key={r.id} className="card flex flex-wrap items-center justify-between gap-3 p-4"
            style={{ borderLeft: `6px solid ${color.border}` }}>
            <div>
              <p className="text-lg font-black uppercase leading-tight">{r.paciente}</p>
              <p className="text-sm text-stone-600">
                Fórmula {r.tituloFormula} · Lote <b>{formatoLote(r.lotePrefijo, r.loteNumero)}</b> ·
                Elab {fechaAR(r.fechaElab)} · Vto {fechaAR(r.fechaVto)} ·
                {' '}{r.capsulasTotales} cáps en {r.envases} envase{(r.envases ?? 0) !== 1 && 's'}
              </p>
            </div>
            <div className="flex gap-2">
              <a className="btn-primary" href={`/registro/${r.id}/print`} target="_blank">
                📄 Documento
              </a>
              <button className="btn-ghost" onClick={() => setRotuloDe(r)}>🏷️ Rótulo</button>
              <button className="btn-ghost" onClick={() => reabrir(r)}>↩ Reabrir</button>
            </div>
          </div>
        );
      })}

      {rotuloDe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setRotuloDe(null)}>
          <div className="card w-full max-w-lg space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Rótulo — {rotuloDe.paciente}</h3>
              <button onClick={() => setRotuloDe(null)}>✕</button>
            </div>
            <div>
              <label className="label">Sucursal</label>
              <select className="input" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
                {SUCURSALES.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            </div>
            <textarea className="input min-h-[320px] font-mono text-xs" readOnly
              value={generarRotulo(rotuloDe, sucursal)} />
            <button className="btn-primary w-full"
              onClick={() => copiar(generarRotulo(rotuloDe, sucursal))}>
              {copiado ? '✔ Copiado' : '📋 Copiar para la rotuladora'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
