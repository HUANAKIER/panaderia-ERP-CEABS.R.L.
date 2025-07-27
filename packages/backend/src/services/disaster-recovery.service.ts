import { StructuredLogger } from '../utils/logger';
import DatabaseService from '../utils/database';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs/promises';
import * as path from 'path';

const execAsync = promisify(exec);
const logger = new StructuredLogger('disaster-recovery-service');

export interface BackupInfo {
  id: string;
  filename: string;
  size: number;
  createdAt: Date;
  type: 'full' | 'incremental';
  status: 'completed' | 'failed' | 'in_progress';
  location: 'local' | 's3' | 'both';
  checksum: string;
}

export interface RestorePoint {
  id: string;
  timestamp: Date;
  description: string;
  backupId: string;
  tenantId?: string;
}

export class DisasterRecoveryService {
  private static backupDir = process.env.BACKUP_DIR || '/backups';
  private static s3Bucket = process.env.S3_BUCKET || 'bakery-crm-backups';

  /**
   * Create a full database backup
   */
  static async createFullBackup(description?: string): Promise<BackupInfo> {
    const backupId = `backup_${Date.now()}`;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `bakery_crm_backup_${timestamp}.sql.gz`;

    logger.info('Starting full database backup', { backupId, filename });

    try {
      // Execute backup script
      const { stdout, stderr } = await execAsync(`${process.cwd()}/scripts/backup-database.sh`, {
        env: {
          ...process.env,
          BACKUP_DIR: this.backupDir,
          S3_BUCKET: this.s3Bucket,
        },
      });

      logger.info('Backup script output', { stdout, stderr });

      // Get backup file info
      const backupPath = path.join(this.backupDir, filename);
      const stats = await fs.stat(backupPath);
      const checksum = await this.calculateChecksum(backupPath);

      const backupInfo: BackupInfo = {
        id: backupId,
        filename,
        size: stats.size,
        createdAt: new Date(),
        type: 'full',
        status: 'completed',
        location: process.env.S3_BUCKET ? 'both' : 'local',
        checksum,
      };

      // Store backup metadata in database
      await this.storeBackupMetadata(backupInfo, description);

      logger.info('Full backup completed successfully', { backupInfo });
      return backupInfo;
    } catch (error) {
      logger.error('Full backup failed', error as Error, { backupId });
      
      const failedBackup: BackupInfo = {
        id: backupId,
        filename,
        size: 0,
        createdAt: new Date(),
        type: 'full',
        status: 'failed',
        location: 'local',
        checksum: '',
      };

      await this.storeBackupMetadata(failedBackup, description);
      throw error;
    }
  }

  /**
   * Restore database from backup
   */
  static async restoreFromBackup(backupId: string, force: boolean = false): Promise<void> {
    logger.info('Starting database restore', { backupId, force });

    try {
      // Get backup metadata
      const backup = await this.getBackupMetadata(backupId);
      if (!backup) {
        throw new Error(`Backup not found: ${backupId}`);
      }

      if (backup.status !== 'completed') {
        throw new Error(`Cannot restore from incomplete backup: ${backup.status}`);
      }

      // Verify backup file exists
      const backupPath = path.join(this.backupDir, backup.filename);
      try {
        await fs.access(backupPath);
      } catch {
        // Try to download from S3 if not local
        if (backup.location === 's3' || backup.location === 'both') {
          await this.downloadBackupFromS3(backup.filename);
        } else {
          throw new Error(`Backup file not found: ${backup.filename}`);
        }
      }

      // Verify checksum
      const currentChecksum = await this.calculateChecksum(backupPath);
      if (currentChecksum !== backup.checksum) {
        throw new Error('Backup file checksum mismatch - file may be corrupted');
      }

      // Execute restore script
      const { stdout, stderr } = await execAsync(`${process.cwd()}/scripts/restore-database.sh ${backup.filename}`, {
        env: {
          ...process.env,
          BACKUP_DIR: this.backupDir,
          S3_BUCKET: this.s3Bucket,
          FORCE_RESTORE: force.toString(),
        },
      });

      logger.info('Restore script output', { stdout, stderr });

      // Create restore point record
      await this.createRestorePoint(backupId, `Restored from backup ${backup.filename}`);

      logger.info('Database restore completed successfully', { backupId });
    } catch (error) {
      logger.error('Database restore failed', error as Error, { backupId });
      throw error;
    }
  }

  /**
   * List available backups
   */
  static async listBackups(limit: number = 50): Promise<BackupInfo[]> {
    try {
      const query = `
        SELECT id, filename, size, created_at, type, status, location, checksum, description
        FROM backup_metadata
        ORDER BY created_at DESC
        LIMIT $1
      `;

      const result = await DatabaseService.query(query, [limit]);
      return result.rows.map(row => ({
        id: row.id,
        filename: row.filename,
        size: parseInt(row.size),
        createdAt: new Date(row.created_at),
        type: row.type,
        status: row.status,
        location: row.location,
        checksum: row.checksum,
      }));
    } catch (error) {
      logger.error('Failed to list backups', error as Error);
      throw error;
    }
  }

  /**
   * Create a restore point
   */
  static async createRestorePoint(backupId: string, description: string, tenantId?: string): Promise<RestorePoint> {
    const restorePoint: RestorePoint = {
      id: `restore_${Date.now()}`,
      timestamp: new Date(),
      description,
      backupId,
      tenantId,
    };

    try {
      const query = `
        INSERT INTO restore_points (id, timestamp, description, backup_id, tenant_id)
        VALUES ($1, $2, $3, $4, $5)
      `;

      await DatabaseService.query(query, [
        restorePoint.id,
        restorePoint.timestamp,
        restorePoint.description,
        restorePoint.backupId,
        restorePoint.tenantId,
      ]);

      logger.info('Restore point created', { restorePoint });
      return restorePoint;
    } catch (error) {
      logger.error('Failed to create restore point', error as Error);
      throw error;
    }
  }

  /**
   * Get disaster recovery status
   */
  static async getRecoveryStatus(): Promise<{
    lastBackup: BackupInfo | null;
    backupCount: number;
    totalBackupSize: number;
    lastRestore: RestorePoint | null;
    healthStatus: 'healthy' | 'warning' | 'critical';
  }> {
    try {
      // Get last backup
      const lastBackupQuery = `
        SELECT * FROM backup_metadata
        WHERE status = 'completed'
        ORDER BY created_at DESC
        LIMIT 1
      `;
      const lastBackupResult = await DatabaseService.query(lastBackupQuery);
      const lastBackup = lastBackupResult.rows[0] || null;

      // Get backup statistics
      const statsQuery = `
        SELECT 
          COUNT(*) as backup_count,
          COALESCE(SUM(size), 0) as total_size
        FROM backup_metadata
        WHERE status = 'completed'
      `;
      const statsResult = await DatabaseService.query(statsQuery);
      const stats = statsResult.rows[0];

      // Get last restore
      const lastRestoreQuery = `
        SELECT * FROM restore_points
        ORDER BY timestamp DESC
        LIMIT 1
      `;
      const lastRestoreResult = await DatabaseService.query(lastRestoreQuery);
      const lastRestore = lastRestoreResult.rows[0] || null;

      // Determine health status
      let healthStatus: 'healthy' | 'warning' | 'critical' = 'healthy';
      
      if (!lastBackup) {
        healthStatus = 'critical';
      } else {
        const hoursSinceLastBackup = (Date.now() - new Date(lastBackup.created_at).getTime()) / (1000 * 60 * 60);
        if (hoursSinceLastBackup > 48) {
          healthStatus = 'critical';
        } else if (hoursSinceLastBackup > 24) {
          healthStatus = 'warning';
        }
      }

      return {
        lastBackup: lastBackup ? {
          id: lastBackup.id,
          filename: lastBackup.filename,
          size: parseInt(lastBackup.size),
          createdAt: new Date(lastBackup.created_at),
          type: lastBackup.type,
          status: lastBackup.status,
          location: lastBackup.location,
          checksum: lastBackup.checksum,
        } : null,
        backupCount: parseInt(stats.backup_count),
        totalBackupSize: parseInt(stats.total_size),
        lastRestore: lastRestore ? {
          id: lastRestore.id,
          timestamp: new Date(lastRestore.timestamp),
          description: lastRestore.description,
          backupId: lastRestore.backup_id,
          tenantId: lastRestore.tenant_id,
        } : null,
        healthStatus,
      };
    } catch (error) {
      logger.error('Failed to get recovery status', error as Error);
      throw error;
    }
  }

  /**
   * Schedule automated backups
   */
  static scheduleAutomatedBackups() {
    // Daily full backup at 2 AM
    const dailyBackup = setInterval(async () => {
      try {
        await this.createFullBackup('Automated daily backup');
      } catch (error) {
        logger.error('Automated backup failed', error as Error);
      }
    }, 24 * 60 * 60 * 1000); // 24 hours

    logger.info('Automated backup scheduling started');
    return dailyBackup;
  }

  /**
   * Store backup metadata in database
   */
  private static async storeBackupMetadata(backup: BackupInfo, description?: string): Promise<void> {
    const query = `
      INSERT INTO backup_metadata (id, filename, size, created_at, type, status, location, checksum, description)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        size = EXCLUDED.size,
        checksum = EXCLUDED.checksum
    `;

    await DatabaseService.query(query, [
      backup.id,
      backup.filename,
      backup.size,
      backup.createdAt,
      backup.type,
      backup.status,
      backup.location,
      backup.checksum,
      description || '',
    ]);
  }

  /**
   * Get backup metadata from database
   */
  private static async getBackupMetadata(backupId: string): Promise<BackupInfo | null> {
    const query = `
      SELECT * FROM backup_metadata WHERE id = $1
    `;

    const result = await DatabaseService.query(query, [backupId]);
    const row = result.rows[0];

    if (!row) return null;

    return {
      id: row.id,
      filename: row.filename,
      size: parseInt(row.size),
      createdAt: new Date(row.created_at),
      type: row.type,
      status: row.status,
      location: row.location,
      checksum: row.checksum,
    };
  }

  /**
   * Calculate file checksum
   */
  private static async calculateChecksum(filePath: string): Promise<string> {
    const { stdout } = await execAsync(`sha256sum "${filePath}"`);
    return stdout.split(' ')[0];
  }

  /**
   * Download backup from S3
   */
  private static async downloadBackupFromS3(filename: string): Promise<void> {
    const { stdout, stderr } = await execAsync(`aws s3 cp "s3://${this.s3Bucket}/database-backups/${filename}" "${this.backupDir}/${filename}"`);
    logger.info('Downloaded backup from S3', { filename, stdout, stderr });
  }
}