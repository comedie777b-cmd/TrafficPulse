import pg from 'pg';
const { Pool } = pg;
export const pool = process.env.DATABASE_URL ? new Pool({
 connectionString: process.env.DATABASE_URL,
 ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined
}) : null;
export async function query(sql, params = []) {
 if (!pool) throw new Error('DATABASE_URL is not configured');
 return pool.query(sql, params);
}