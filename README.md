# Registro de Lotes — Nueva Farmacia Badra (PILL.AR)

Sistema web para registrar lotes de producción de fórmulas magistrales
(cápsulas multicapa de impresión 3D). Reemplaza el flujo en Word.

## Qué hace

- **Lector de recetas**: subís el PDF de la receta electrónica (CFC) y extrae
  paciente, DNI, médico, matrícula, fecha, diagnóstico y todas las fórmulas
  con sus dosis, indicaciones y días. Sin OCR pago: lee el texto embebido del
  PDF. Para recetas por foto, hay un modo "Pegar texto". **Las recetas no se
  guardan**: se procesan en memoria y se descartan.
- **Una tarjeta por fórmula**: si la receta trae 3 fórmulas, se crean 3
  registros con 3 lotes correlativos, todos con el **mismo color de paciente**.
- **En proceso**: grilla de tarjetas con nombre del paciente en grande y color
  propio. Cada tarjeta abre el editor completo. Podés trabajar varias a la vez.
- **Lote autoincremental**: `PT001 / P###` sigue del último de la base.
  Prefijo y número editables.
- **Selector "cada 1 / cada 2 cápsulas"**: divide la dosis por cápsula y
  recalcula las cápsulas totales (60 días × cada 2 = 120 cápsulas).
- **Validación estricta**: no se puede marcar TERMINADO si falta cualquier
  campo. Muestra la lista exacta de lo que falta. Se valida también en el
  servidor.
- **Persistencia híbrida**: todo cambio se guarda al instante en el navegador
  (localStorage) y se sincroniza a Neon. Si se corta internet, seguís
  trabajando y sincroniza al reconectar.
- **Documento legal**: botón "Documento" abre la versión imprimible (mismo
  formato que el Word original). Ctrl+P → Guardar como PDF.
- **Rótulo**: botón "Rótulo" arma el bloque de 4 apartados listo para copiar
  y pegar en la rotuladora.
- **Gestión**: ABM de tintas (con Nº POE), excipientes, médicos y operadores.

## Instalación local

```bash
npm install
cp .env.example .env      # completar DATABASE_URL y APP_PASSWORD
npm run db:push           # crea las tablas en Neon
npm run db:seed           # carga excipientes, operadores y tintas iniciales
npm run dev               # http://localhost:3000
```

### Arrancar el contador de lote en P166

El contador sigue al número más alto de la base. Para que el próximo sea
P166, creá el primer registro y editá su Nº de lote a 166 (o insertá un
registro previo con 165). De ahí en adelante es automático.

## Deploy en Vercel + Neon

1. Subir este repo a GitHub.
2. En [vercel.com](https://vercel.com): **New Project** → importar el repo.
3. En el proyecto: **Storage → Create Database → Neon** (o pegar el
   `DATABASE_URL` de una base existente en Environment Variables).
4. Agregar la variable `APP_PASSWORD` en **Settings → Environment Variables**.
5. Deploy. Después, desde tu máquina con el `.env` apuntando a esa base:
   `npm run db:push && npm run db:seed`.

## Probar el parser

```bash
npm run test:parser
```

## Estructura

```
src/lib/parser.ts       ← parser de recetas del CFC (el corazón del lector)
src/lib/rotulo.ts       ← generador del rótulo de 4 apartados
src/lib/validation.ts   ← validación estricta (Zod)
src/lib/config.ts       ← sucursales, leyendas, meses de vencimiento (EDITAR ACÁ)
src/db/schema.ts        ← modelo de datos (Drizzle)
src/app/registro/[id]/print  ← documento legal imprimible
src/components/         ← los 4 sectores de la interfaz
scripts/seed.ts         ← catálogos iniciales
```

## Ajustes rápidos

- **Agregar sucursal**: editar `SUCURSALES` en `src/lib/config.ts`.
- **Cambiar vencimiento**: `MESES_VENCIMIENTO` en el mismo archivo.
- **Leyendas del rótulo**: `LEYENDAS_ROTULO`, ídem.
