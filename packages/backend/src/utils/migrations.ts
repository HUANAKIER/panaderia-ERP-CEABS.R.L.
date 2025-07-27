import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import { createLogger } from './logger';

const logger = createLogger('migrations');

export interface Migration {
  id: string;
  filename: string;
  sql: string;
}

export class MigrationManager {
  constructor(private pool: Pool, private migrationsDir: string) {}

  async runMigrations(): Promise<void> {
    try {
      // Create migrations table if it doesn't exist
      await this.createMigrationsTable();

      // Get all migration files
      const migrationFiles = this.getMigrationFiles();
      
      // Get already applied migrations
      const appliedMigrations = await this.getAppliedMigrations();
      
      // Filter out already applied migrations
      const pendingMigrations = migrationFiles.filter(
        migration => !appliedMigrations.includes(migration.id)
      );

      if (pendingMigrations.length === 0) {
        logger.info('No pending migrations');
        return;
      }

      logger.info(`Running ${pendingMigrations.length} pending migrations`);

      // Run each pending migration
      for (const migration of pendingMigrations) {
        await this.runMigration(migration);
      }

      logger.info('All migrations completed successfully');
    } catch (error) {
      logger.error('Migration failed', error as Error);
      throw error;
    }
  }

  private async createMigrationsTable(): Promise<void> {
    const sql = `
      CREATE TABLE IF NOT EXISTS migrations (
        id VARCHAR(255) PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;
    
    await this.pool.query(sql);
  }

  private getMigrationFiles(): Migration[] {
    if (!fs.existsSync(this.migrationsDir)) {
      logger.warn(`Migrations directory does not exist: ${this.migrationsDir}`);
      return [];
    }

    const files = fs.readdirSync(this.migrationsDir)
      .filter(file => file.endsWith('.sql'))
      .sort();

    return files.map(filename => {
      const filePath = path.join(this.migrationsDir, filename);
      const sql = fs.readFileSync(filePath, 'utf8');
      const id = filename.replace('.sql', '');
      
      return { id, filename, sql };
    });
  }

  private async getAppliedMigrations(): Promise<string[]> {
    const result = await this.pool.query('SELECT id FROM migrations ORDER BY applied_at');
    return result.rows.map(row => row.id);
  }

  private async runMigration(migration: Migration): Promise<void> {
    const client = await this.pool.connect();
    
    try {
      await client.query('BEGIN');
      
      // Run the migration SQL
      await client.query(migration.sql);
      
      // Record the migration as applied
      await client.query(
        'INSERT INTO migrations (id, filename) VALUES ($1, $2)',
        [migration.id, migration.filename]
      );
      
      await client.query('COMMIT');
      
      logger.info(`Applied migration: ${migration.filename}`);
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error(`Failed to apply migration: ${migration.filename}`, error as Error);
      throw error;
    } finally {
      client.release();
    }
  }
}

export function createMigrationManager(pool: Pool, migrationsDir: string): MigrationManager {
  return new MigrationManager(pool, migrationsDir);
}