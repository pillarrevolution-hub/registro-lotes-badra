// Carga inicial de catálogos. Correr una sola vez: npm run db:seed
import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { excipientes, operadores, tintas } from '../src/db/schema';

const db = drizzle(neon(process.env.DATABASE_URL!));

async function main() {
  await db.insert(excipientes).values([
    { nombre: 'PEG 4000' },
    { nombre: 'Agua bidestilada' },
    { nombre: 'Cera carnauba' },
    { nombre: 'Aceite de girasol' },
    { nombre: 'Propilenglicol' },
  ]);

  await db.insert(operadores).values([
    { nombre: 'Tomás Palmieri', rol: 'produce' },
    { nombre: 'Julieta Ferrucci', rol: 'produce' },
    { nombre: 'Gonzalo Angeleri', rol: 'produce' },
    { nombre: 'DT: Farm. Gonzalo A. Azategui MP 8288', rol: 'revisa' },
  ]);

  await db.insert(tintas).values([
    { nombre: 'Tinta de selenio + zinc', poe: 'FPI.01.PI040' },
    { nombre: 'Tinta de vitamina K2', poe: 'FPI.01.PI030' },
    { nombre: 'Tinta de vitamina D3', poe: 'FPI.01.PI007' },
    { nombre: 'Tinta de vitamina B6', poe: 'FPI.01.PI019' },
    { nombre: 'Tinta de L-Cistina', poe: 'FPI.01.PI043' },
    { nombre: 'Tinta de Biotina', poe: 'FPI.01.PI043' },
  ]);

  console.log('✔ Catálogos iniciales cargados');
}

main();
