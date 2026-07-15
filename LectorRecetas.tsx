'use client';
import { useState } from 'react';
import type { RecetaParseada } from '@/lib/parser';
import { colorDeGrupo } from '@/lib/colors';
import { hoyISO, sumarMeses, capsulasSugeridas } from '@/lib/utils';
import { MESES_VENCIMIENTO } from '@/lib/config';

export default function LectorRecetas({ onCreados }: { onCreados: () => void }) {
  const [modo, setModo] = useState<'pdf' | 'texto'>('pdf');
  const [texto, setTexto] = useState('');
  const [cargando, setCargando] = useState(false);
  const [receta, setReceta] = useState<RecetaParseada | null>(null);
  const [seleccion, setSeleccion] = useState<boolean[]>([]);
  const [error, setError] = useState('');

  async function procesarPDF(file: File) {
    setCargando(true);
    setError('');
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await fetch('/api/parse-receta', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setReceta(data);
      setSeleccion(data.formulas.map(() => true));
    } catch (e: any) {
      setError(e.message ?? 'Error al leer la receta');
    } finally {
      setCargando(false);
    }
  }

  async function procesarTexto() {
    setCargando(true);
    setError('');
    try {
      const res = await fetch('/api/parse-receta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setReceta(data);
      setSeleccion(data.formulas.map(() => true));
    } catch (e: any) {
      setError(e.message ?? 'Error al procesar el texto');
    } finally {
      setCargando(false);
    }
  }

  async function crearRegistros() {
    if (!receta) return;
    setCargando(true);
    const grupo = `${receta.paciente}|${receta.dni}`;
    const fechaElab = hoyISO();
    // Próximo número de lote (correlativo dentro del prefijo)
    const nl = await fetch('/api/next-lote?prefijo=PT001').then((r) => r.json());
    let numero = nl.proximo as number;

    const items = receta.formulas
      .filter((_, i) => seleccion[i])
      .map((f) => ({
        estado: 'en_proceso',
        grupoPaciente: grupo,
        tituloFormula: f.titulo,
        paciente: receta.paciente,
        dni: receta.dni,
        medico: receta.medico,
        matricula: receta.matricula,
        fechaReceta: receta.fechaReceta,
        nroReceta: receta.nroReceta,
        diagnostico: receta.diagnostico,
        indicacion: f.indicacion,
        formula: f.activos,
        dosisCadaNCapsulas: 1,
        dias: f.dias,
        capsulasTotales: f.totalCapsulas ?? capsulasSugeridas(f.dias, 1),
        lotePrefijo: 'PT001',
        loteNumero: numero++,
        fechaElab,
        fechaVto: sumarMeses(fechaElab, MESES_VENCIMIENTO),
        fechaHoraInicio: '',
        fechaHoraFin: '',
      }));

    const res = await fetch('/api/registros', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(items),
    });
    setCargando(false);
    if (res.ok) {
      setReceta(null);
      setTexto('');
      onCreados();
    } else {
      setError('No se pudieron crear los registros');
    }
  }

  const color = receta ? colorDeGrupo(`${receta.paciente}|${receta.dni}`) : null;

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="mb-4 flex gap-2">
          <button
            className={modo === 'pdf' ? 'btn-primary' : 'btn-ghost'}
            onClick={() => setModo('pdf')}
          >
            Subir PDF de receta
          </button>
          <button
            className={modo === 'texto' ? 'btn-primary' : 'btn-ghost'}
            onClick={() => setModo('texto')}
          >
            Pegar texto (recetas por foto)
          </button>
        </div>

        {modo === 'pdf' ? (
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-stone-300 bg-stone-50 p-10 text-center hover:border-pill">
            <span className="text-3xl">📄</span>
            <span className="mt-2 font-semibold">Elegí o arrastrá el PDF de la receta</span>
            <span className="text-sm text-stone-500">
              La receta se procesa en memoria: no se guarda ninguna imagen ni archivo.
            </span>
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && procesarPDF(e.target.files[0])}
            />
          </label>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-stone-600">
              Si la receta vino por foto: pasala por una IA, copiá el texto resultante y pegalo acá.
            </p>
            <textarea
              className="input min-h-[220px] font-mono text-xs"
              placeholder={'PAGNAN, MONICA 13725924 RECETA\n- Vit. C: 250 mg\nIndicaciones: mañana ...'}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
            />
            <button className="btn-primary" onClick={procesarTexto} disabled={!texto.trim() || cargando}>
              Interpretar texto
            </button>
          </div>
        )}
        {cargando && <p className="mt-3 text-sm text-stone-500">Procesando…</p>}
        {error && <p className="mt-3 text-sm font-medium text-red-600">{error}</p>}
      </div>

      {receta && (
        <div className="card overflow-hidden">
          <div
            className="flex items-center justify-between px-5 py-3"
            style={{ background: color!.bg, borderBottom: `3px solid ${color!.border}` }}
          >
            <div>
              <p className="text-xl font-black uppercase leading-tight">{receta.paciente || '—'}</p>
              <p className="text-sm">
                DNI {receta.dni || '—'} · Dr/a. {receta.medico || '—'} (MP {receta.matricula || '—'}) ·
                Receta {receta.nroReceta || '—'} del {receta.fechaReceta || '—'}
              </p>
            </div>
            <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-bold">
              {receta.formulas.length} fórmula{receta.formulas.length !== 1 && 's'}
            </span>
          </div>

          <div className="space-y-3 p-5">
            {receta.advertencias.length > 0 && (
              <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                {receta.advertencias.map((a, i) => (
                  <p key={i}>⚠ {a} Podés completarlo a mano en la tarjeta.</p>
                ))}
              </div>
            )}
            {receta.diagnostico && (
              <p className="text-sm">
                <b>Diagnóstico:</b> {receta.diagnostico}
              </p>
            )}
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {receta.formulas.map((f, i) => (
                <label
                  key={i}
                  className={`cursor-pointer rounded-lg border-2 p-3 text-sm ${
                    seleccion[i] ? 'border-pill bg-pill-light' : 'border-stone-200 opacity-60'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <b>Fórmula {f.titulo}</b>
                    <input
                      type="checkbox"
                      checked={seleccion[i] ?? false}
                      onChange={(e) =>
                        setSeleccion((s) => s.map((v, j) => (j === i ? e.target.checked : v)))
                      }
                    />
                  </div>
                  <ul className="list-inside list-disc text-stone-700">
                    {f.activos.map((a, j) => (
                      <li key={j}>
                        {a.activo}: {a.dosis} {a.unidad}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-xs text-stone-500">
                    {f.indicacion && <>Indicación: {f.indicacion} · </>}
                    {f.dias ? `${f.dias} días` : 'días: —'}
                  </p>
                </label>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-stone-500">
                Se crea una tarjeta (y un lote) por cada fórmula seleccionada, todas con el mismo
                color de paciente. Todo es editable después.
              </p>
              <button
                className="btn-primary"
                onClick={crearRegistros}
                disabled={cargando || seleccion.every((s) => !s)}
              >
                Crear {seleccion.filter(Boolean).length} registro
                {seleccion.filter(Boolean).length !== 1 && 's'} →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
