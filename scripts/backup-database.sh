#!/bin/bash

# Database backup script for Bakery CRM ERP
# This script creates automated backups with retention policies

set -e

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
S3_BUCKET="${S3_BUCKET:-bakery-crm-backups}"
ENCRYPTION_KEY="${ENCRYPTION_KEY:-}"

# Database connection details
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-bakery_crm}"
DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-}"

# Logging
LOG_FILE="${BACKUP_DIR}/backup.log"
TIMESTAMP=$(date '+%Y-%m-%d_%H-%M-%S')
BACKUP_FILE="bakery_crm_backup_${TIMESTAMP}.sql"
COMPRESSED_FILE="${BACKUP_FILE}.gz"

# Create backup directory if it doesn't exist
mkdir -p "${BACKUP_DIR}"

# Function to log messages
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "${LOG_FILE}"
}

# Function to cleanup on exit
cleanup() {
    if [ -f "${BACKUP_DIR}/${BACKUP_FILE}" ]; then
        rm -f "${BACKUP_DIR}/${BACKUP_FILE}"
    fi
}
trap cleanup EXIT

log "Starting database backup for ${DB_NAME}"

# Set PostgreSQL password
export PGPASSWORD="${DB_PASSWORD}"

# Create database dump
log "Creating database dump..."
pg_dump \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --username="${DB_USER}" \
    --dbname="${DB_NAME}" \
    --verbose \
    --clean \
    --if-exists \
    --create \
    --format=plain \
    --file="${BACKUP_DIR}/${BACKUP_FILE}"

if [ $? -ne 0 ]; then
    log "ERROR: Database dump failed"
    exit 1
fi

log "Database dump completed successfully"

# Compress the backup
log "Compressing backup file..."
gzip "${BACKUP_DIR}/${BACKUP_FILE}"

if [ $? -ne 0 ]; then
    log "ERROR: Backup compression failed"
    exit 1
fi

log "Backup compressed successfully"

# Encrypt backup if encryption key is provided
if [ -n "${ENCRYPTION_KEY}" ]; then
    log "Encrypting backup..."
    openssl enc -aes-256-cbc -salt -in "${BACKUP_DIR}/${COMPRESSED_FILE}" -out "${BACKUP_DIR}/${COMPRESSED_FILE}.enc" -k "${ENCRYPTION_KEY}"
    
    if [ $? -eq 0 ]; then
        rm "${BACKUP_DIR}/${COMPRESSED_FILE}"
        COMPRESSED_FILE="${COMPRESSED_FILE}.enc"
        log "Backup encrypted successfully"
    else
        log "WARNING: Backup encryption failed, keeping unencrypted backup"
    fi
fi

# Upload to S3 if configured
if [ -n "${S3_BUCKET}" ] && command -v aws >/dev/null 2>&1; then
    log "Uploading backup to S3..."
    aws s3 cp "${BACKUP_DIR}/${COMPRESSED_FILE}" "s3://${S3_BUCKET}/database-backups/${COMPRESSED_FILE}"
    
    if [ $? -eq 0 ]; then
        log "Backup uploaded to S3 successfully"
    else
        log "WARNING: S3 upload failed, backup stored locally only"
    fi
fi

# Clean up old backups
log "Cleaning up old backups (older than ${RETENTION_DAYS} days)..."
find "${BACKUP_DIR}" -name "bakery_crm_backup_*.sql.gz*" -type f -mtime +${RETENTION_DAYS} -delete

# Clean up old S3 backups if configured
if [ -n "${S3_BUCKET}" ] && command -v aws >/dev/null 2>&1; then
    CUTOFF_DATE=$(date -d "${RETENTION_DAYS} days ago" '+%Y-%m-%d')
    aws s3 ls "s3://${S3_BUCKET}/database-backups/" | while read -r line; do
        BACKUP_DATE=$(echo "$line" | awk '{print $1}')
        BACKUP_NAME=$(echo "$line" | awk '{print $4}')
        
        if [[ "$BACKUP_DATE" < "$CUTOFF_DATE" ]]; then
            aws s3 rm "s3://${S3_BUCKET}/database-backups/${BACKUP_NAME}"
            log "Deleted old S3 backup: ${BACKUP_NAME}"
        fi
    done
fi

# Get backup file size
BACKUP_SIZE=$(du -h "${BACKUP_DIR}/${COMPRESSED_FILE}" | cut -f1)

log "Backup completed successfully"
log "Backup file: ${COMPRESSED_FILE}"
log "Backup size: ${BACKUP_SIZE}"

# Send notification (if configured)
if [ -n "${WEBHOOK_URL}" ]; then
    curl -X POST "${WEBHOOK_URL}" \
        -H "Content-Type: application/json" \
        -d "{\"text\":\"Database backup completed successfully. File: ${COMPRESSED_FILE}, Size: ${BACKUP_SIZE}\"}"
fi

log "Backup process finished"