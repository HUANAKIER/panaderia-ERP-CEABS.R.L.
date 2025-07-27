#!/bin/bash

# Database restore script for Bakery CRM ERP
# This script restores database from backup files

set -e

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/backups}"
S3_BUCKET="${S3_BUCKET:-bakery-crm-backups}"
ENCRYPTION_KEY="${ENCRYPTION_KEY:-}"

# Database connection details
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-bakery_crm}"
DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-}"

# Restore options
BACKUP_FILE="${1}"
FORCE_RESTORE="${FORCE_RESTORE:-false}"

# Logging
LOG_FILE="${BACKUP_DIR}/restore.log"
TIMESTAMP=$(date '+%Y-%m-%d_%H-%M-%S')

# Function to log messages
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "${LOG_FILE}"
}

# Function to show usage
usage() {
    echo "Usage: $0 <backup_file>"
    echo "       $0 --list-backups"
    echo "       $0 --download-from-s3 <backup_name>"
    echo ""
    echo "Environment variables:"
    echo "  DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD"
    echo "  BACKUP_DIR, S3_BUCKET, ENCRYPTION_KEY"
    echo "  FORCE_RESTORE=true (skip confirmation)"
    exit 1
}

# Function to list available backups
list_backups() {
    log "Available local backups:"
    ls -la "${BACKUP_DIR}"/bakery_crm_backup_*.sql.gz* 2>/dev/null || echo "No local backups found"
    
    if [ -n "${S3_BUCKET}" ] && command -v aws >/dev/null 2>&1; then
        log "Available S3 backups:"
        aws s3 ls "s3://${S3_BUCKET}/database-backups/" | grep "bakery_crm_backup_"
    fi
}

# Function to download backup from S3
download_from_s3() {
    local backup_name="$1"
    log "Downloading backup from S3: ${backup_name}"
    
    aws s3 cp "s3://${S3_BUCKET}/database-backups/${backup_name}" "${BACKUP_DIR}/${backup_name}"
    
    if [ $? -eq 0 ]; then
        log "Backup downloaded successfully"
        echo "${BACKUP_DIR}/${backup_name}"
    else
        log "ERROR: Failed to download backup from S3"
        exit 1
    fi
}

# Function to decrypt backup if needed
decrypt_backup() {
    local file="$1"
    
    if [[ "$file" == *.enc ]]; then
        if [ -z "${ENCRYPTION_KEY}" ]; then
            log "ERROR: Backup is encrypted but no encryption key provided"
            exit 1
        fi
        
        log "Decrypting backup..."
        local decrypted_file="${file%.enc}"
        openssl enc -aes-256-cbc -d -in "$file" -out "$decrypted_file" -k "${ENCRYPTION_KEY}"
        
        if [ $? -eq 0 ]; then
            log "Backup decrypted successfully"
            echo "$decrypted_file"
        else
            log "ERROR: Failed to decrypt backup"
            exit 1
        fi
    else
        echo "$file"
    fi
}

# Function to decompress backup
decompress_backup() {
    local file="$1"
    
    if [[ "$file" == *.gz ]]; then
        log "Decompressing backup..."
        local decompressed_file="${file%.gz}"
        gunzip -c "$file" > "$decompressed_file"
        
        if [ $? -eq 0 ]; then
            log "Backup decompressed successfully"
            echo "$decompressed_file"
        else
            log "ERROR: Failed to decompress backup"
            exit 1
        fi
    else
        echo "$file"
    fi
}

# Function to validate backup file
validate_backup() {
    local file="$1"
    
    log "Validating backup file..."
    
    # Check if file exists
    if [ ! -f "$file" ]; then
        log "ERROR: Backup file not found: $file"
        exit 1
    fi
    
    # Check if file is a valid SQL dump
    if ! head -n 10 "$file" | grep -q "PostgreSQL database dump"; then
        log "ERROR: File does not appear to be a valid PostgreSQL dump"
        exit 1
    fi
    
    log "Backup file validation passed"
}

# Function to create database backup before restore
create_pre_restore_backup() {
    log "Creating pre-restore backup..."
    local pre_restore_backup="bakery_crm_pre_restore_${TIMESTAMP}.sql"
    
    export PGPASSWORD="${DB_PASSWORD}"
    pg_dump \
        --host="${DB_HOST}" \
        --port="${DB_PORT}" \
        --username="${DB_USER}" \
        --dbname="${DB_NAME}" \
        --file="${BACKUP_DIR}/${pre_restore_backup}"
    
    if [ $? -eq 0 ]; then
        gzip "${BACKUP_DIR}/${pre_restore_backup}"
        log "Pre-restore backup created: ${pre_restore_backup}.gz"
    else
        log "WARNING: Failed to create pre-restore backup"
    fi
}

# Function to restore database
restore_database() {
    local backup_file="$1"
    
    log "Starting database restore from: $backup_file"
    
    # Set PostgreSQL password
    export PGPASSWORD="${DB_PASSWORD}"
    
    # Restore database
    psql \
        --host="${DB_HOST}" \
        --port="${DB_PORT}" \
        --username="${DB_USER}" \
        --dbname="postgres" \
        --file="$backup_file" \
        --verbose
    
    if [ $? -eq 0 ]; then
        log "Database restore completed successfully"
    else
        log "ERROR: Database restore failed"
        exit 1
    fi
}

# Function to verify restore
verify_restore() {
    log "Verifying database restore..."
    
    export PGPASSWORD="${DB_PASSWORD}"
    
    # Check if database exists and has tables
    table_count=$(psql \
        --host="${DB_HOST}" \
        --port="${DB_PORT}" \
        --username="${DB_USER}" \
        --dbname="${DB_NAME}" \
        --tuples-only \
        --command="SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" | tr -d ' ')
    
    if [ "$table_count" -gt 0 ]; then
        log "Restore verification passed: $table_count tables found"
    else
        log "WARNING: Restore verification failed: no tables found"
    fi
}

# Main script logic
case "${1:-}" in
    --list-backups)
        list_backups
        exit 0
        ;;
    --download-from-s3)
        if [ -z "$2" ]; then
            echo "ERROR: Backup name required"
            usage
        fi
        download_from_s3 "$2"
        exit 0
        ;;
    "")
        echo "ERROR: Backup file required"
        usage
        ;;
    *)
        BACKUP_FILE="$1"
        ;;
esac

# Create backup directory if it doesn't exist
mkdir -p "${BACKUP_DIR}"

log "Starting database restore process"

# Check if backup file is a full path or just filename
if [[ "$BACKUP_FILE" != /* ]]; then
    BACKUP_FILE="${BACKUP_DIR}/${BACKUP_FILE}"
fi

# Process backup file (decrypt and decompress if needed)
PROCESSED_FILE="$BACKUP_FILE"
PROCESSED_FILE=$(decrypt_backup "$PROCESSED_FILE")
PROCESSED_FILE=$(decompress_backup "$PROCESSED_FILE")

# Validate backup file
validate_backup "$PROCESSED_FILE"

# Confirmation prompt (unless forced)
if [ "$FORCE_RESTORE" != "true" ]; then
    echo "WARNING: This will replace the current database: $DB_NAME"
    echo "Backup file: $BACKUP_FILE"
    echo "Processed file: $PROCESSED_FILE"
    read -p "Are you sure you want to continue? (yes/no): " confirmation
    
    if [ "$confirmation" != "yes" ]; then
        log "Restore cancelled by user"
        exit 0
    fi
fi

# Create pre-restore backup
create_pre_restore_backup

# Perform restore
restore_database "$PROCESSED_FILE"

# Verify restore
verify_restore

# Cleanup temporary files
if [ "$PROCESSED_FILE" != "$BACKUP_FILE" ]; then
    rm -f "$PROCESSED_FILE"
fi

log "Database restore process completed successfully"

# Send notification (if configured)
if [ -n "${WEBHOOK_URL}" ]; then
    curl -X POST "${WEBHOOK_URL}" \
        -H "Content-Type: application/json" \
        -d "{\"text\":\"Database restore completed successfully from: $(basename $BACKUP_FILE)\"}"
fi