import { Pool, PoolClient } from 'pg';
import { createLogger } from './logger';

const logger = createLogger('database');

// Create a PostgreSQL connection pool
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'bakery_crm_erp',
  password: process.env.DB_PASSWORD || 'postgres',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  max: parseInt(process.env.DB_POOL_SIZE || '20', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Log connection events
pool.on('connect', () => {
  logger.debug('New client connected to PostgreSQL');
});

pool.on('error', (err) => {
  logger.error('Unexpected error on idle PostgreSQL client', err);
  process.exit(-1);
});

/**
 * Execute a query with tenant isolation
 * @param text SQL query text
 * @param params Query parameters
 * @param tenantId Current tenant ID for row-level security
 * @returns Query result
 */
export async function query(text: string, params: any[] = [], tenantId?: string) {
  const start = Date.now();
  
  try {
    // Set the tenant ID in the session if provided
    let client: PoolClient;
    
    if (tenantId) {
      client = await pool.connect();
      await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
    } else {
      client = await pool.connect();
    }
    
    try {
      const result = await client.query(text, params);
      const duration = Date.now() - start;
      
      logger.debug('Executed query', { 
        text, 
        duration, 
        rows: result.rowCount,
        tenantId 
      });
      
      return result;
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Database query error', { 
      text, 
      error, 
      tenantId 
    });
    throw error;
  }
}

/**
 * Execute a transaction with tenant isolation
 * @param callback Function that receives a client and executes queries
 * @param tenantId Current tenant ID for row-level security
 * @returns Result of the callback function
 */
export async function transaction<T>(
  callback: (client: PoolClient) => Promise<T>,
  tenantId?: string
): Promise<T> {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set the tenant ID in the session if provided
    if (tenantId) {
      await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
    }
    
    const result = await callback(client);
    await client.query('COMMIT');
    
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Transaction error', { error, tenantId });
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Initialize the database connection
 */
export async function initializeDatabase() {
  try {
    // Test the connection
    const client = await pool.connect();
    const result = await client.query('SELECT NOW()');
    client.release();
    
    logger.info('Database connection established successfully', {
      timestamp: result.rows[0].now
    });
    
    return true;
  } catch (error) {
    logger.error('Failed to connect to database', { error });
    throw error;
  }
}

export default {
  query,
  transaction,
  initializeDatabase,
  pool
};