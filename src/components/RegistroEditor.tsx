'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Registro, CapaTinta, ActivoFormula } from '@/db/schema';
import type { Catalogos } from '@/app/page';
import { dosisPorCapsula, capsulasSugeridas, sumarMeses, hoyISO } from '@/lib/utils';
import { MESES_VENCIMIENTO } from '@/lib/config';
import { faltantes } from '@/lib/validation';

type Color = { bg: string; border: string; name: string };

const DRAFT_KEY = (id: number) => `draft-registro-${id}`;

export default function RegistroEditor({
  registro,
  catalogos,
  colorPaciente,
  onCambio,
}: {
  registro: Registro;
  catalogos: Catalogos;
  colorPaciente: Color;
  onCambio: () => void;
}) {
  // ---------------- Estado + persistencia híbrida ----------------
  // 1) Cada cambio se guarda al instante en localStorage (nunca se pierde nada).
  // 2) Con un debounce corto se sincroniza a la nube; si falla, reintenta
  //    cuando vuelve la conexión.
  const [r, setR] = useState<Registro>(() => {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(DRAFT_KEY(registro.id));
      if (raw) {
        try {
          const draft = JSON.parse(raw);
          if (new Date(draft.updatedAt) > new Date(registro.updatedAt)) return draft;
        } catch {}
      }
    }
    return registro;
  });
  const [sync, setSync] = useState<'ok' | 'guardando' | 'pendiente'>('ok');
  const [errores, setErrores] = useState<string[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const sincronizar = useCallback(async (data: Registro) => {
    setSync('guardando');
    try {
      const res = await fetch(`/api/registros/${data.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error();
      localStorage.removeItem(DRAFT_KEY(data.id));
      setSync('ok');
    } catch {
      setSync('pendiente'); // queda el borrador local, se reintenta al volver online
    }
  }, []);

  const set = useCallback(
    (patch: Partial<Registro>) => {
      setR((prev) => {
        const next = { ...prev, ...patch, updatedAt: new Date() } as Registro;
        localStorage.setItem(DRAFT_KEY(next.id), JSON.stringify(next));
        clearTimeout(timer.current);
        timer.current = setTimeout(() => sincronizar(next), 700);
        return next;
      });
    },
    [sincronizar]
  );

  useEffect(() => {
    const reintentar = () => {
      const raw = localStorage.getItem(DRAFT_KEY(registro.id));
      if (raw) sincronizar(JSON.parse(raw));
    };
    window.addEventListener('online', reintentar);
    return () => window.removeEventListener('online', reintentar);
  }, [registro.id, sincronizar]);

  // ---------------- Acciones ----------------
  async function marcarTerminado() {
    const faltan = faltantes(r);
    if (faltan) {
      setErrores(faltan);
      return;
    }
    setErrores(null);
    const res = await fetch(`/api/registros/${r.id}?terminar=1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(r),
    });
    if (res.ok) {
      localStorage.removeItem(DRAFT_KEY(r.id));
      onCambio();
    } else {
      const data = await res.json();
      setErrores(data.faltantes ?? ['Error del servidor']);
    }
  }

  async function eliminar() {
    if (!confirm(`¿Eliminar el registro de ${r.paciente}?`)) return;
    await fetch(`/api/registros/${r.id}`, { method: 'DELETE' });
    localStorage.removeItem(DRAFT_KEY(r.id));
    onCambio();
  }

  // ---------------- Helpers de fórmula / capas ----------------
  const setActivo = (i: number, patch: Partial<ActivoFormula>) =>
    set({ formula: r.formula.map((a, j) => (j === i ? { ...a, ...patch } : a)) });

  const setCapa = (i: number, patch: Partial<CapaTinta>) =>
    set({ capas: r.capas.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  const agregarCapa = () =>
    set({
      capas: [
        ...r.capas,
        { ref: r.capas.length + 1, tinta: '', lote: '', poe: '', extrusionMl: '' },
      ],
    });

  const elegirTinta = (i: number, nombre: string) => {
    const t = catalogos.tintas.find((x) => x.nombre === nombre);
    setCapa(i, { tinta: nombre, poe: t?.poe ?? '' });
  };

  const cambiarCadaN = (n: number) => {
    // Ajusta también las cápsulas sugeridas: 60 días × cada 2 = 120 cápsulas
    const sugeridas = capsulasSugeridas(r.dias, n);
    set({
      dosisCadaNCapsulas: n,
      capsulasTotales: sugeridas ?? r.capsulasTotales,
      aprobadas: sugeridas ?? r.aprobadas,
    });
  };

  const toggleExcipiente = (nombre: string) => {
    const tiene = (r.excipientes ?? []).includes(nombre);
    set({
      excipientes: tiene
        ? r.excipientes.filter((e) => e !== nombre)
        : [...r.excipientes, nombre],
    });
  };

  const chip = (
    <span
      className="rounded px-2 py-0.5 text-xs font-bold uppercase"
      style={{ background: colorPaciente.bg, border: `1px solid ${colorPaciente.border}` }}
    >
      {r.paciente}
    </span>
  );

  const estadoSync =
    sync === 'ok' ? '✔ guardado' : sync === 'guardando' ? '… guardando' : '⚠ pendiente de sincronizar (guardado local)';

  return (
    <div className="space-y-5 p-4">
      <div className="flex items-center justify-between text-xs text-stone-500">
        <span>{estadoSync}</span>
        <button className="text-red-600 hover:underline" onClick={eliminar}>
          Eliminar registro
        </button>
      </div>

      {/* ---------- Datos de la receta ---------- */}
      <section>
        <h3 className="mb-2 text-sm font-bold uppercase text-pill">1 · Datos de la receta</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label">Paciente</label>
            <input className="input" list="dl-pacientes" value={r.paciente}
              onChange={(e) => set({ paciente: e.target.value })} />
            <datalist id="dl-pacientes">
              {catalogos.pacientes.map((p) => <option key={p.id} value={p.nombre} />)}
            </datalist>
          </div>
          <div>
            <label className="label">DNI</label>
            <input className="input" value={r.dni} onChange={(e) => set({ dni: e.target.value })} />
          </div>
          <div>
            <label className="label">Fecha receta</label>
            <input className="input" value={r.fechaReceta}
              onChange={(e) => set({ fechaReceta: e.target.value })} />
          </div>
          <div>
            <label className="label">Médico</label>
            <input className="input" list="dl-medicos" value={r.medico}
              onChange={(e) => {
                const m = catalogos.medicos.find((x) => x.nombre === e.target.value);
                set({ medico: e.target.value, ...(m ? { matricula: m.matricula } : {}) });
              }} />
            <datalist id="dl-medicos">
              {catalogos.medicos.map((m) => <option key={m.id} value={m.nombre} />)}
            </datalist>
          </div>
          <div>
            <label className="label">Matrícula (MP)</label>
            <input className="input" value={r.matricula}
              onChange={(e) => set({ matricula: e.target.value })} />
          </div>
          <div>
            <label className="label">Indicación médica</label>
            <input className="input" value={r.indicacion}
              onChange={(e) => set({ indicacion: e.target.value })} />
          </div>
        </div>
      </section>

      {/* ---------- Fórmula ---------- */}
      <section>
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <h3 className="text-sm font-bold uppercase text-pill">2 · Fórmula de {chip}</h3>
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold">Contiene:</span>
            <select
              className="input w-auto"
              value={r.dosisCadaNCapsulas}
              onChange={(e) => cambiarCadaN(Number(e.target.value))}
            >
              <option value={1}>cada 1 cápsula</option>
              <option value={2}>cada 2 cápsulas</option>
            </select>
          </div>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-stone-500">
              <th className="py-1">Activo</th>
              <th>Dosis (receta)</th>
              <th>Unidad</th>
              <th className="text-pill">Por cápsula</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {r.formula.map((a, i) => (
              <tr key={i} className="border-t border-stone-100">
                <td className="py-1 pr-2">
                  <input className="input" value={a.activo}
                    onChange={(e) => setActivo(i, { activo: e.target.value })} />
                </td>
                <td className="pr-2">
                  <input className="input w-24" type="number" step="any" value={a.dosis}
                    onChange={(e) => setActivo(i, { dosis: Number(e.target.value) })} />
                </td>
                <td className="pr-2">
                  <input className="input w-16" value={a.unidad}
                    onChange={(e) => setActivo(i, { unidad: e.target.value })} />
                </td>
                <td className="pr-2 font-semibold text-pill">
                  {dosisPorCapsula(a, r.dosisCadaNCapsulas)}
                </td>
                <td>
                  <button className="text-red-500"
                    onClick={() => set({ formula: r.formula.filter((_, j) => j !== i) })}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="btn-ghost mt-2 text-xs"
          onClick={() => set({ formula: [...r.formula, { activo: '', dosis: 0, unidad: 'mg' }] })}>
          + Agregar activo
        </button>

        <div className="mt-3">
          <label className="label">Excipientes (click para agregar al rótulo) — c.s.p.</label>
          <div className="flex flex-wrap gap-2">
            {catalogos.excipientes.map((e) => {
              const on = (r.excipientes ?? []).includes(e.nombre);
              return (
                <button key={e.id}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    on ? 'border-pill bg-pill text-white' : 'border-stone-300 bg-white'
                  }`}
                  onClick={() => toggleExcipiente(e.nombre)}>
                  {on && '✓ '}{e.nombre}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Producción ---------- */}
      <section>
        <h3 className="mb-2 text-sm font-bold uppercase text-pill">3 · Producción</h3>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <div>
            <label className="label">Días de tratamiento</label>
            <input className="input" type="number" value={r.dias ?? ''}
              onChange={(e) => {
                const dias = e.target.value ? Number(e.target.value) : null;
                const sug = capsulasSugeridas(dias, r.dosisCadaNCapsulas);
                set({ dias, capsulasTotales: sug ?? r.capsulasTotales, aprobadas: sug ?? r.aprobadas });
              }} />
          </div>
          <div>
            <label className="label">Cápsulas totales</label>
            <input className="input" type="number" value={r.capsulasTotales ?? ''}
              onChange={(e) => set({ capsulasTotales: Number(e.target.value) || null,
                aprobadas: Number(e.target.value) || null })} />
          </div>
          <div>
            <label className="label">Envases</label>
            <input className="input" type="number" value={r.envases ?? ''}
              onChange={(e) => {
                const envases = Number(e.target.value) || null;
                const porEnvase = envases && r.capsulasTotales
                  ? Math.round(r.capsulasTotales / envases) : r.capsulasPorEnvase;
                set({ envases, capsulasPorEnvase: porEnvase });
              }} />
          </div>
          <div>
            <label className="label">Cápsulas por envase</label>
            <input className="input" type="number" value={r.capsulasPorEnvase ?? ''}
              onChange={(e) => set({ capsulasPorEnvase: Number(e.target.value) || null })} />
          </div>
          <div>
            <label className="label">Prefijo de lote</label>
            <input className="input" value={r.lotePrefijo}
              onChange={(e) => set({ lotePrefijo: e.target.value })} />
          </div>
          <div>
            <label className="label">Nº de lote (P…)</label>
            <input className="input" type="number" value={r.loteNumero ?? ''}
              onChange={(e) => set({ loteNumero: Number(e.target.value) || null })} />
          </div>
          <div>
            <label className="label">Inicio producción</label>
            <input className="input" type="datetime-local" value={r.fechaHoraInicio}
              onChange={(e) => set({ fechaHoraInicio: e.target.value })} />
          </div>
          <div>
            <label className="label">Fin producción</label>
            <input className="input" type="datetime-local" value={r.fechaHoraFin}
              onChange={(e) => set({ fechaHoraFin: e.target.value })} />
          </div>
          <div>
            <label className="label">Fecha elaboración</label>
            <input className="input" type="date" value={r.fechaElab}
              onChange={(e) => set({ fechaElab: e.target.value, fechaVto: sumarMeses(e.target.value || hoyISO(), MESES_VENCIMIENTO) })} />
          </div>
          <div>
            <label className="label">Fecha vencimiento (+{MESES_VENCIMIENTO} meses)</label>
            <input className="input" type="date" value={r.fechaVto}
              onChange={(e) => set({ fechaVto: e.target.value })} />
          </div>
          <div>
            <label className="label">Operador (produjo)</label>
            <select className="input" value={r.operador} onChange={(e) => set({ operador: e.target.value })}>
              <option value="">—</option>
              {catalogos.operadores.filter((o) => o.rol === 'produce')
                .map((o) => <option key={o.id} value={o.nombre}>{o.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Supervisor (revisó)</label>
            <select className="input" value={r.supervisor} onChange={(e) => set({ supervisor: e.target.value })}>
              {catalogos.operadores.filter((o) => o.rol === 'revisa')
                .map((o) => <option key={o.id} value={o.nombre}>{o.nombre}</option>)}
              <option value={r.supervisor}>{r.supervisor}</option>
            </select>
          </div>
        </div>
      </section>

      {/* ---------- Productos intermedios ---------- */}
      <section>
        <h3 className="mb-2 text-sm font-bold uppercase text-pill">
          4 · Productos intermedios (tintas por capa) de {chip}
        </h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-stone-500">
              <th className="py-1">Nº</th><th>Producto intermedio</th><th>Nº lote</th>
              <th>Nº POE</th><th>Extrusión/cáps (ml)</th><th></th>
            </tr>
          </thead>
          <tbody>
            {r.capas.map((c, i) => (
              <tr key={i} className="border-t border-stone-100">
                <td className="py-1 pr-2 font-bold">{i + 1}</td>
                <td className="pr-2">
                  <input className="input" list="dl-tintas" value={c.tinta}
                    onChange={(e) => elegirTinta(i, e.target.value)} />
                </td>
                <td className="pr-2">
                  <input className="input" placeholder="FPI.01.PI040 / P001" value={c.lote}
                    onChange={(e) => setCapa(i, { lote: e.target.value })} />
                </td>
                <td className="pr-2">
                  <input className="input w-32" value={c.poe}
                    onChange={(e) => setCapa(i, { poe: e.target.value })} />
                </td>
                <td className="pr-2">
                  <input className="input w-24" value={c.extrusionMl}
                    onChange={(e) => setCapa(i, { extrusionMl: e.target.value })} />
                </td>
                <td>
                  <button className="text-red-500"
                    onClick={() => set({ capas: r.capas.filter((_, j) => j !== i).map((c2, j) => ({ ...c2, ref: j + 1 })) })}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <datalist id="dl-tintas">
          {catalogos.tintas.map((t) => <option key={t.id} value={t.nombre} />)}
        </datalist>
        <button className="btn-ghost mt-2 text-xs" onClick={agregarCapa}>+ Agregar capa</button>
      </section>

      {/* ---------- Proceso y controles ---------- */}
      <section>
        <h3 className="mb-2 text-sm font-bold uppercase text-pill">5 · Proceso y controles</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className="label">Temperatura (ºC)</label>
            <input className="input" value={r.proceso.temperatura}
              onChange={(e) => set({ proceso: { ...r.proceso, temperatura: e.target.value } })} />
          </div>
          <div>
            <label className="label">T. mezclado (min)</label>
            <input className="input" value={r.proceso.tiempoMezclado}
              onChange={(e) => set({ proceso: { ...r.proceso, tiempoMezclado: e.target.value } })} />
          </div>
          <div>
            <label className="label">T. reposo (min)</label>
            <input className="input" value={r.proceso.tiempoReposo}
              onChange={(e) => set({ proceso: { ...r.proceso, tiempoReposo: e.target.value } })} />
          </div>
          <div>
            <label className="label">Otros</label>
            <input className="input" value={r.proceso.otros}
              onChange={(e) => set({ proceso: { ...r.proceso, otros: e.target.value } })} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
          {([['peso', 'Peso'], ['visual', 'Visual'], ['vestimenta', 'Vestimenta'], ['higiene', 'Higiene']] as const)
            .map(([k, label]) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="checkbox" checked={r.controles[k]}
                onChange={(e) => set({ controles: { ...r.controles, [k]: e.target.checked } })} />
              {label} cumple
            </label>
          ))}
          <label className="flex items-center gap-1.5">
            Aprobadas
            <input className="input w-20" type="number" value={r.aprobadas ?? ''}
              onChange={(e) => set({ aprobadas: Number(e.target.value) || 0 })} />
          </label>
          <label className="flex items-center gap-1.5">
            Rechazadas
            <input className="input w-20" type="number" value={r.rechazadas}
              onChange={(e) => set({ rechazadas: Number(e.target.value) || 0 })} />
          </label>
        </div>
      </section>

      {/* ---------- Validación estricta + terminar ---------- */}
      {errores && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p className="mb-1 font-bold">⛔ No se puede terminar: faltan datos obligatorios</p>
          <ul className="list-inside list-disc">
            {errores.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </div>
      )}
      <div className="flex justify-end border-t border-stone-100 pt-3">
        <button className="btn-primary text-base" onClick={marcarTerminado}>
          ✅ Marcar como TERMINADO — {r.paciente}
        </button>
      </div>
    </div>
  );
}
