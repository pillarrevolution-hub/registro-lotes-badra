// ---------------------------------------------------------------
// Parser de recetas electrónicas (Colegio de Farmacéuticos de Córdoba)
// Recibe el TEXTO de la receta (extraído del PDF o pegado a mano)
// y devuelve los datos estructurados. Todo es editable después.
// ---------------------------------------------------------------

export type FormulaParseada = {
  titulo: string; // "1", "2", "antioxidante", "Cápsula 1", etc.
  activos: { activo: string; dosis: number; unidad: string }[];
  indicacion: string; // "En ayunas", "A la noche", "Con la cena"...
  dias: number | null; // "cantidad suficiente para N días" / "Duración: N días"
  totalCapsulas: number | null; // "Total de cápsulas: N" (formato nacional)
};

export type RecetaParseada = {
  paciente: string;
  dni: string;
  medico: string;
  matricula: string;
  fechaReceta: string;
  nroReceta: string;
  diagnostico: string;
  formulas: FormulaParseada[];
  advertencias: string[];
};

const RE_ACTIVO = /^[-•*]\s*(.+?):\s*([\d.,]+)\s*(µg|μg|ug|mcg|mg|g|ui|ml|%)\b/i;
// Formato nacional: "Componente: Melatonina 12 mg" (sin guion, dosis pegada al nombre)
const RE_COMPONENTE = /^Componentes?\s*:\s*(.+?)\s+([\d.,]+)\s*(µg|μg|ug|mcg|mg|g|ui|ml)\b/i;
const RE_DURACION = /^Duraci[oó]n\s*:\s*(\d+)\s*d[ií]as?/i;
const RE_TOTAL_CAPS = /^Total\s+de\s+c[aá]psulas\s*:\s*(\d+)/i;
const RE_INDICACIONES = /^Indicaciones?\s*:\s*(.+)$/i;
const RE_DIAS = /cantidad\s+suficiente\s+para\s+(\d+)\s*d[ií]as/i;
const RE_LABEL = /^([^\-•*].{0,50}?)\s*:\s*$/; // línea corta que termina en ":"

// Palabras clave ante las que siempre cortamos línea (el texto extraído
// de los PDF del CFC suele venir todo en un solo renglón).
const KEYWORDS_CORTE = [
  'Plan Medico:',
  // --- formato CMPC (Consejo de Médicos de Córdoba) ---
  'Receta Magistral Electr', 'ORIGINAL', 'Nro:', 'Fecha:', 'VTO:',
  'Paciente', 'Fórmulas Magistrales', 'Formulas Magistrales',
  'Cantidad Principio Activo', 'LIC ', 'CUIPS', 'Córdoba Capital', 'Cordoba Capital',
  'Diagnóstico', 'Diagnostico',
  'Esta receta debe', 'Número de Receta', 'Numero de Receta',
  'Número de Afiliado', 'Numero de Afiliado', 'Desarrollado por',
  // --- formato nacional (MRx / recetario electrónico) ---
  'Fecha Órden', 'Fecha Orden', 'Órden Nro', 'Orden Nro', 'NroAfiliado', 'Nro Afiliado',
  'Obra Social:', 'OS:', 'Afiliado:', 'D.N.I.', 'DNI:', 'CUIL', 'Sexo:', 'Fecha Nacimiento',
  'RP/', 'Tratamiento:', 'Componente', 'Duracion:', 'Duración:',
  'Total de capsulas', 'Total de cápsulas', 'TOTAL GENERAL',
  'Medico:', 'Médico:', 'REFEPS', 'Matricula:', 'Matrícula:', 'Profesion', 'Profesión',
  'Fecha y hora de emision', 'Fecha y hora de emisión', 'Firmado electr', 'Dr/a', 'Emitida:',
  'Firma Electrónica', 'Cápsula ', 'Capsula ', 'Direccion:', 'Dirección:',
  'Diagnostico:', 'Diagnóstico:',
  // --- formato CFC ---
  'APELLIDO Y NOMBRE DNI',
  'DETALLE DE FORMULA MAGISTRAL',
  'Indicaciones:',
  'Cápsulas multicapa',
  'Capsulas multicapa',
  'CÁPSULAS MULTICAPA',
  'DIAGNOSTICO',
  'DIAGNÓSTICO',
  'FIRMA Y SELLOS',
  'MATRICULA PROVINCIAL',
  'ESPECIALIDAD:',
  'ORIGEN APTO',
  'Firma Especialista',
  'FECHA VENCIMIENTO:',
  'Este documento ha sido firmado',
  'Ley 27553',
];

const RE_CMPC = /F[oó]rmulas\s+Magistrales/i;

// ---------------------------------------------------------------
// Formato CMPC: tabla "Cantidad | Principio Activo | Forma | Instrucciones | Observaciones"
// Filas tipo: "30 unidades RIBOFLAVINA (400mg) Cápsulas tomar todos los días..."
// Tolera errores humanos: "90 mg" o "90 gramos" en la columna Cantidad
// (se interpretan como cápsulas), dosis sin unidad, "microgram0", etc.
// "Combinar con la anterior" une la fila con la fórmula previa (misma cápsula).
// ---------------------------------------------------------------
function extraerFormulasCMPC(lineas: string[], advertencias: string[]): FormulaParseada[] {
  const iIni = lineas.findIndex((l) => /F[oó]rmulas\s+Magistrales/i.test(l));
  let iFin = lineas.findIndex((l, i) => i > iIni && /^Diagn[oó]stico/i.test(l));
  if (iFin < 0) iFin = lineas.findIndex((l, i) => i > iIni && /^M[eé]dico\s*:/i.test(l));
  if (iFin < 0) iFin = lineas.length;
  if (iIni < 0) return [];

  // Unimos la sección en un solo renglón (las filas pueden venir cortadas)
  let seccion = lineas.slice(iIni + 1, iFin).join(' ');
  seccion = seccion.replace(
    /Cantidad\s+Principio\s+Activo\s+Forma\s+Farmac[eé]utica\s+Instrucciones\s+de\s+Uso(\s+Observaciones)?/i,
    ' '
  );

  const PALABRA_CANT = '(?:unidades|unidad|u\\.|mg|miligramos?|gramos?|grs?|g|c[aá]psulas?|caps?|comprimidos?)';
  const trozos = seccion
    .split(new RegExp(`(?=\\b\\d+\\s*${PALABRA_CANT}\\b\\s+[A-ZÁÉÍÓÚÑ(])`, 'g'))
    .map((t) => t.trim())
    .filter(Boolean);

  const formulas: FormulaParseada[] = [];
  const RE_FILA = new RegExp(
    `^(\\d+)\\s*(${PALABRA_CANT})?\\s+(.+?)\\s+C[aá]psulas?\\b\\s*(.*)$`,
    'is'
  );

  for (const trozo of trozos) {
    const m = trozo.match(RE_FILA);
    if (!m) continue;
    const cantidad = parseInt(m[1], 10);
    const palabraCant = (m[2] ?? '').toLowerCase();
    const cuerpo = m[3].trim();
    let resto = (m[4] ?? '').trim();

    if (palabraCant && !/unidad|c[aá]psula|cap|comprimido/.test(palabraCant)) {
      advertencias.push(
        `Interpreté "${m[1]} ${m[2]}" como ${cantidad} cápsulas (error típico de la receta).`
      );
    }

    // Dosis: el ÚLTIMO paréntesis con número, ej "(400mg)", "(100 microgram0)", "(1500)", "(0.5)"
    let activo = cuerpo;
    let dosis = 0;
    let unidad = 'mg';
    const mDosis = cuerpo.match(/\(\s*([\d.,]+)\s*([a-zA-Zµμ0-9.]*?)\s*\)\s*$/);
    if (mDosis) {
      activo = cuerpo.slice(0, cuerpo.lastIndexOf('(')).trim();
      dosis = parseFloat(mDosis[1].replace(',', '.'));
      const u = (mDosis[2] ?? '').toLowerCase().replace('μ', 'µ');
      if (/^microgram|^mcg|^ug|^µg/.test(u)) unidad = 'µg';
      else if (/^ui$|^u\.?i\.?$/.test(u)) unidad = 'UI';
      else if (/^g$|^gramos?$/.test(u)) unidad = 'g';
      else if (/^mg/.test(u)) unidad = 'mg';
      else if (u === '') {
        if (/vitamina\s*d\b|vit\.?\s*d\b/i.test(activo)) {
          unidad = 'UI';
          advertencias.push(`"${activo}": dosis ${dosis} sin unidad — asumí UI, verificá.`);
        } else {
          unidad = 'mg';
          advertencias.push(`"${activo}": dosis ${dosis} sin unidad — asumí mg, verificá.`);
        }
      } else {
        unidad = u;
        advertencias.push(`"${activo}": unidad "${mDosis[2]}" no reconocida — revisá.`);
      }
    } else {
      advertencias.push(`"${activo}": no encontré la dosis entre paréntesis — cargala a mano.`);
    }

    // "Combinar con la anterior" → mismo frasco/cápsula que la fila previa
    const combinar = /combinar\s+con\s+la\s+anterior/i.test(resto);
    resto = resto.replace(/combinar\s+con\s+la\s+anterior\.?/i, '').trim();

    const activoItem = { activo: limpiarNombre(activo), dosis, unidad };
    if (combinar && formulas.length > 0) {
      const prev = formulas[formulas.length - 1];
      prev.activos.push(activoItem);
      if (!prev.indicacion && resto) prev.indicacion = limpiarNombre(resto);
    } else {
      formulas.push({
        titulo: `${formulas.length + 1}`,
        activos: [activoItem],
        indicacion: limpiarNombre(resto),
        dias: null,
        totalCapsulas: cantidad || null,
      });
    }
  }
  return formulas;
}

// Convierte el texto "plano" del PDF en líneas lógicas que el parser entiende.
export function segmentarTexto(texto: string): string {
  let t = texto.replace(/\r/g, '');
  // 1) Cortar antes de cada palabra clave
  for (const kw of KEYWORDS_CORTE) {
    t = t.split(kw).join('\n' + kw);
  }
  // 2) Cortar antes de cada ítem de fórmula " - Activo: ..."
  t = t.replace(/\s-\s(?=[^\s])/g, '\n- ');
  // 3) En líneas que no son ítems, cortar después de punto y aparte
  t = t
    .split('\n')
    .map((l) => (l.trim().startsWith('-') ? l : l.replace(/\.\s+/g, '.\n')))
    .join('\n');
  return t;
}

function normalizarUnidad(u: string): string {
  const x = u.toLowerCase().replace('μ', 'µ');
  if (x === 'ug' || x === 'mcg' || x === 'µg') return 'µg';
  if (x === 'ui') return 'UI';
  return x; // mg, g, ml, %
}

function limpiarNombre(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

export function parseReceta(textoCrudo: string): RecetaParseada {
  const advertencias: string[] = [];
  const texto = segmentarTexto(textoCrudo);
  const lineas = texto
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const res: RecetaParseada = {
    paciente: '',
    dni: '',
    medico: '',
    matricula: '',
    fechaReceta: '',
    nroReceta: '',
    diagnostico: '',
    formulas: [],
    advertencias,
  };

  // ---- Encabezado ----
  const mFecha =
    texto.match(/FECHA\s+RECETA:\s*([\d/-]+)/i) ||
    texto.match(/Fecha\s+[ÓO]rden\s*:\s*([\d/-]+)/i) ||
    texto.match(/Fecha y hora de emisi[oó]n\s*:\s*([\d/-]+)/i) ||
    texto.match(/(?:^|\n)Fecha\s*:\s*([\d/-]+)/i);
  if (mFecha) res.fechaReceta = mFecha[1];

  const mNro =
    texto.match(/\bNRO:\s*(\d+)/i) || texto.match(/[ÓO]rden\s+Nro\s*:?\s*(\d+)/i);
  if (mNro) res.nroReceta = mNro[1];

  // Paciente: línea con "APELLIDO, NOMBRE  DNI  RECETA"
  // (puede venir con el encabezado de tabla pegado adelante)
  for (const l of lineas) {
    const sinEncabezado = l.replace(/^APELLIDO\s+Y\s+NOMBRE\s+DNI\s+MAGISTRAL\s*/i, '');
    const m = sinEncabezado.match(/^(.+?)\s+(\d{6,9})\s+RECETA\b/i);
    if (m && !/APELLIDO\s+Y\s+NOMBRE/i.test(m[1])) {
      res.paciente = limpiarNombre(m[1]);
      res.dni = m[2];
      break;
    }
  }
  // Fallback: línea siguiente al encabezado de tabla
  if (!res.paciente) {
    const idx = lineas.findIndex((l) => /APELLIDO\s+Y\s+NOMBRE\s+DNI/i.test(l));
    if (idx >= 0 && lineas[idx + 1]) {
      const m = lineas[idx + 1].match(/^(.+?)\s+(\d{6,9})\b/);
      if (m) {
        res.paciente = limpiarNombre(m[1]);
        res.dni = m[2];
      }
    }
  }
  // Fallback formato nacional: "Afiliado: APELLIDO, NOMBRE" + "D.N.I.: 12345678"
  if (!res.paciente) {
    const todos = Array.from(texto.matchAll(/^(?:Nro\s*)?Afiliado\s*:\s*(.+)$/gim));
    const esNombre = (v: string) => /,/.test(v) || v.trim().split(/\s+/).filter((w) => /[a-záéíóúñ]{2,}/i.test(w)).length >= 2;
    const candidato = todos.map((m) => m[1]).find(esNombre);
    if (candidato) res.paciente = limpiarNombre(candidato.replace(/\s+,/g, ','));
  }
  if (!res.dni) {
    const mDni = texto.match(/D\.?\s?N\.?\s?I\.?\s*:?\s*(\d{6,9})/i);
    if (mDni) res.dni = mDni[1];
  }
  // Fallback formato CMPC: "Paciente Dumas Ocaña Teresita María DNI: 36802289 CUIL/T: ..."
  // (el DNI puede haber quedado en la línea siguiente por la segmentación)
  if (!res.paciente) {
    const m = texto.match(/(?:^|\n)Paciente\s+([^\n]{3,60}?)\s*(?:\n\s*)?DNI\s*:?\s*(\d{6,9})/i);
    if (m) {
      res.paciente = limpiarNombre(m[1]);
      res.dni = m[2];
    }
  }
  if (!res.paciente) {
    for (const l of lineas) {
      if (/Afiliado/i.test(l)) continue;
      const m = l.match(/^(.{3,60}?)\s+DNI\s*:\s*(\d{6,9})/i);
      if (m && m[1].trim().split(/\s+/).length >= 2) {
        res.paciente = limpiarNombre(m[1]);
        res.dni = m[2];
        break;
      }
    }
  }
  if (!res.paciente) advertencias.push('No pude detectar el nombre del paciente.');

  // Médico y matrícula
  const mMed = texto.match(
    /MATRICULA\s+PROVINCIAL\s*:?\s*(\d+)\s*\|\s*APELLIDO\s+Y\s+NOMBRE\s*:\s*(.+)/i
  );
  if (mMed) {
    res.matricula = mMed[1];
    res.medico = limpiarNombre(mMed[2]);
  } else {
    // Fallback formato nacional: "Medico: APELLIDO, NOMBRE" + "Matricula: MPX 37648 (...)"
    const mMed2 =
      texto.match(/^M[eé]dico\s*:\s*(.+)$/im) ||
      texto.match(/^Dr\/?a?\.?\s*:\s*(.+)$/im);
    if (mMed2) res.medico = limpiarNombre(mMed2[1]);
    const mMat2 = texto.match(/^Matr[ií]cula\s*:\s*([A-Z]{0,4}\s?\d+)/im);
    if (mMat2) res.matricula = limpiarNombre(mMat2[1]);
    if (!res.matricula) {
      const mMp = texto.match(/\bMP\.?\s*:?\s*(\d{4,7})\b/);
      if (mMp) res.matricula = mMp[1];
    }
    if (!res.medico && !res.matricula) advertencias.push('No pude detectar médico/matrícula.');
  }

  // Diagnóstico: entre "DIAGNOSTICO" y "FIRMA Y SELLOS"
  const iDx = lineas.findIndex((l) => /^DIAGN[ÓO]STICO/i.test(l));
  if (iDx >= 0) {
    const partes: string[] = [];
    // ¿"DIAGNOSTICO : texto" en la misma línea?
    const inline = lineas[iDx].replace(/^DIAGN[ÓO]STICO\s*:?\s*/i, '').replace(/^[•·▪-]\s*/, '').trim();
    if (inline) partes.push(inline);
    const CORTE_DX = /^(FIRMA\s+Y\s+SELLOS|Tratamiento\s*:|RP\/|C[aá]psula\s|Componente|Duraci[oó]n\s*:|Total\s+de|TOTAL\s+GENERAL|M[eé]dico\s*:|LIC\s|CUIPS|REFEPS|Matr[ií]cula|Profesi[oó]n|Firmado|Fecha y hora|Indicaciones\s*:)/i;
    for (let i = iDx + 1; i < lineas.length; i++) {
      if (CORTE_DX.test(lineas[i])) break;
      partes.push(lineas[i].replace(/^[•·▪-]\s*/, ''));
    }
    res.diagnostico = limpiarNombre(partes.join(' '));
  }

  // ---- Fórmulas: entre "DETALLE DE FORMULA MAGISTRAL" y "DIAGNOSTICO" ----
  const iDet = lineas.findIndex((l) => /DETALLE\s+DE\s+FORMULA\s+MAGISTRAL/i.test(l));
  // CFC: las fórmulas terminan en DIAGNOSTICO. Formato nacional: el diagnóstico
  // viene ANTES del tratamiento, así que se escanea el texto completo.
  const iFin = iDet >= 0 && iDx > iDet ? iDx : lineas.length;
  const cuerpo = lineas.slice(iDet >= 0 ? iDet + 1 : 0, iFin);

  // Formato CMPC: tabla de fórmulas magistrales → extractor dedicado
  if (RE_CMPC.test(texto)) {
    res.formulas = extraerFormulasCMPC(lineas, advertencias);
    if (res.formulas.length === 0)
      advertencias.push('No detecté fórmulas en la tabla. Revisá el texto pegado.');
    // El resto de los campos (paciente, médico, etc.) sigue el flujo común de fallbacks
    return finalizar(res);
  }

  let actual: FormulaParseada | null = null;
  const cerrar = () => {
    if (actual && actual.activos.length > 0) res.formulas.push(actual);
    actual = null;
  };

  for (const l of cuerpo) {
    const mAct = l.match(RE_ACTIVO) ?? l.match(RE_COMPONENTE);
    if (mAct) {
      if (!actual) actual = { titulo: '', activos: [], indicacion: '', dias: null, totalCapsulas: null };
      actual.activos.push({
        activo: limpiarNombre(mAct[1]),
        dosis: parseFloat(mAct[2].replace(',', '.')),
        unidad: normalizarUnidad(mAct[3]),
      });
      continue;
    }
    const mInd = l.match(RE_INDICACIONES);
    if (mInd && actual) {
      actual.indicacion = limpiarNombre(mInd[1]);
      continue;
    }
    const mDias = l.match(RE_DIAS);
    if (mDias) {
      if (actual) actual.dias = parseInt(mDias[1], 10);
      cerrar(); // la línea "cantidad suficiente para N días" cierra la fórmula
      continue;
    }
    // Formato nacional: "Duración: 30 días" (no cierra: puede venir el total después)
    const mDur = l.match(RE_DURACION);
    if (mDur && actual) {
      actual.dias = parseInt(mDur[1], 10);
      continue;
    }
    // "Total de cápsulas: 30" cierra la fórmula
    const mTot = l.match(RE_TOTAL_CAPS);
    if (mTot) {
      if (actual) actual.totalCapsulas = parseInt(mTot[1], 10);
      cerrar();
      continue;
    }
    if (/^TOTAL\s+GENERAL/i.test(l)) {
      cerrar();
      continue;
    }
    const mLabel = l.match(RE_LABEL);
    if (mLabel && !RE_INDICACIONES.test(l)) {
      cerrar();
      actual = { titulo: limpiarNombre(mLabel[1]), activos: [], indicacion: '', dias: null, totalCapsulas: null };
      continue;
    }
  }
  cerrar();

  // Numerar títulos vacíos
  res.formulas.forEach((f, i) => {
    if (!f.titulo) f.titulo = `Fórmula ${i + 1}`;
  });

  if (res.formulas.length === 0)
    advertencias.push('No detecté fórmulas con activos. Revisá el texto pegado.');

  return finalizar(res);
}

function finalizar(res: RecetaParseada): RecetaParseada {
  return res;
}
