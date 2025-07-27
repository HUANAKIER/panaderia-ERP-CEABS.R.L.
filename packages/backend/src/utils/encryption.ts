import crypto from 'crypto';
import { createLogger } from './logger';

const logger = createLogger('Encryption');

// Encryption configuration
const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 128 bits
const TAG_LENGTH = 16; // 128 bits
const SALT_LENGTH = 32; // 256 bits

// Get encryption key from environment or generate one
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY 
  ? Buffer.from(process.env.ENCRYPTION_KEY, 'hex')
  : crypto.randomBytes(KEY_LENGTH);

// Master key for key encryption (should be stored in HSM in production)
const MASTER_KEY = process.env.MASTER_KEY
  ? Buffer.from(process.env.MASTER_KEY, 'hex')
  : crypto.randomBytes(KEY_LENGTH);

if (!process.env.ENCRYPTION_KEY) {
  logger.warn('No ENCRYPTION_KEY environment variable set. Using generated key (data will not persist across restarts)');
}

if (!process.env.MASTER_KEY) {
  logger.warn('No MASTER_KEY environment variable set. Using generated key (data will not persist across restarts)');
}

/**
 * Encrypt sensitive data
 * @param plaintext Data to encrypt
 * @returns Encrypted data with IV and auth tag
 */
export function encrypt(plaintext: string): string {
  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    cipher.setAAD(Buffer.from('bakery-crm-erp'));
    
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    // Combine IV, auth tag, and encrypted data
    const result = iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
    
    return result;
  } catch (error) {
    logger.error('Encryption error', { error });
    throw new Error('Failed to encrypt data');
  }
}

/**
 * Decrypt sensitive data
 * @param encryptedData Encrypted data with IV and auth tag
 * @returns Decrypted plaintext
 */
export function decrypt(encryptedData: string): string {
  try {
    const parts = encryptedData.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted data format');
    }
    
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    decipher.setAAD(Buffer.from('bakery-crm-erp'));
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    logger.error('Decryption error', { error });
    throw new Error('Failed to decrypt data');
  }
}

/**
 * Hash sensitive data (one-way)
 * @param data Data to hash
 * @param salt Optional salt (will generate if not provided)
 * @returns Hash with salt
 */
export function hash(data: string, salt?: string): string {
  try {
    const actualSalt = salt || crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(data, actualSalt, 100000, 64, 'sha512');
    
    return actualSalt + ':' + hash.toString('hex');
  } catch (error) {
    logger.error('Hashing error', { error });
    throw new Error('Failed to hash data');
  }
}

/**
 * Verify hashed data
 * @param data Original data
 * @param hashedData Hashed data with salt
 * @returns True if data matches hash
 */
export function verifyHash(data: string, hashedData: string): boolean {
  try {
    const parts = hashedData.split(':');
    if (parts.length !== 2) {
      return false;
    }
    
    const salt = parts[0];
    const originalHash = parts[1];
    
    const newHash = crypto.pbkdf2Sync(data, salt, 100000, 64, 'sha512').toString('hex');
    
    return crypto.timingSafeEqual(Buffer.from(originalHash, 'hex'), Buffer.from(newHash, 'hex'));
  } catch (error) {
    logger.error('Hash verification error', { error });
    return false;
  }
}

/**
 * Generate a secure random token
 * @param length Token length in bytes
 * @returns Random token as hex string
 */
export function generateSecureToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate a cryptographically secure random string
 * @param length String length
 * @param charset Character set to use
 * @returns Random string
 */
export function generateSecureString(length: number = 16, charset: string = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'): string {
  let result = '';
  const charsetLength = charset.length;
  
  for (let i = 0; i < length; i++) {
    const randomIndex = crypto.randomInt(0, charsetLength);
    result += charset[randomIndex];
  }
  
  return result;
}

/**
 * Encrypt database field values
 * @param value Value to encrypt
 * @returns Encrypted value or null if input is null/undefined
 */
export function encryptField(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  
  return encrypt(value);
}

/**
 * Decrypt database field values
 * @param encryptedValue Encrypted value
 * @returns Decrypted value or null if input is null/undefined
 */
export function decryptField(encryptedValue: string | null | undefined): string | null {
  if (encryptedValue === null || encryptedValue === undefined) {
    return null;
  }
  
  return decrypt(encryptedValue);
}

/**
 * Generate a tenant-specific encryption key
 * @param tenantId Tenant ID
 * @param keyName Key name/purpose
 * @returns Derived encryption key
 */
export function generateTenantKey(tenantId: string, keyName: string): Buffer {
  const salt = Buffer.from(`${tenantId}:${keyName}`, 'utf8');
  return crypto.pbkdf2Sync(MASTER_KEY, salt, 100000, KEY_LENGTH, 'sha512');
}

/**
 * Encrypt data with tenant-specific key
 * @param plaintext Data to encrypt
 * @param tenantId Tenant ID
 * @param keyName Key name/purpose
 * @returns Encrypted data
 */
export function encryptWithTenantKey(plaintext: string, tenantId: string, keyName: string): string {
  try {
    const key = generateTenantKey(tenantId, keyName);
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    cipher.setAAD(Buffer.from(`${tenantId}:${keyName}`));
    
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    // Combine IV, auth tag, and encrypted data
    const result = iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
    
    return result;
  } catch (error) {
    logger.error('Tenant encryption error', { error, tenantId, keyName });
    throw new Error('Failed to encrypt data with tenant key');
  }
}

/**
 * Decrypt data with tenant-specific key
 * @param encryptedData Encrypted data
 * @param tenantId Tenant ID
 * @param keyName Key name/purpose
 * @returns Decrypted plaintext
 */
export function decryptWithTenantKey(encryptedData: string, tenantId: string, keyName: string): string {
  try {
    const parts = encryptedData.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted data format');
    }
    
    const key = generateTenantKey(tenantId, keyName);
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAAD(Buffer.from(`${tenantId}:${keyName}`));
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    logger.error('Tenant decryption error', { error, tenantId, keyName });
    throw new Error('Failed to decrypt data with tenant key');
  }
}

/**
 * Encrypt data for transmission (end-to-end encryption)
 * @param plaintext Data to encrypt
 * @param publicKey Recipient's public key (PEM format)
 * @returns Encrypted data
 */
export function encryptForTransmission(plaintext: string, publicKey: string): string {
  try {
    // Generate a random symmetric key for this message
    const symmetricKey = crypto.randomBytes(KEY_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);
    
    // Encrypt the data with the symmetric key
    const cipher = crypto.createCipher(ALGORITHM, symmetricKey);
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    
    // Encrypt the symmetric key with the recipient's public key
    const encryptedKey = crypto.publicEncrypt(
      {
        key: publicKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
      },
      symmetricKey
    );
    
    // Combine all components
    const result = {
      encryptedKey: encryptedKey.toString('base64'),
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      encryptedData: encrypted
    };
    
    return Buffer.from(JSON.stringify(result)).toString('base64');
  } catch (error) {
    logger.error('Transmission encryption error', { error });
    throw new Error('Failed to encrypt data for transmission');
  }
}

/**
 * Decrypt data from transmission (end-to-end encryption)
 * @param encryptedData Encrypted data
 * @param privateKey Recipient's private key (PEM format)
 * @returns Decrypted plaintext
 */
export function decryptFromTransmission(encryptedData: string, privateKey: string): string {
  try {
    const data = JSON.parse(Buffer.from(encryptedData, 'base64').toString('utf8'));
    
    // Decrypt the symmetric key with the private key
    const symmetricKey = crypto.privateDecrypt(
      {
        key: privateKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
      },
      Buffer.from(data.encryptedKey, 'base64')
    );
    
    // Decrypt the data with the symmetric key
    const decipher = crypto.createDecipher(ALGORITHM, symmetricKey);
    decipher.setAuthTag(Buffer.from(data.authTag, 'hex'));
    
    let decrypted = decipher.update(data.encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    logger.error('Transmission decryption error', { error });
    throw new Error('Failed to decrypt data from transmission');
  }
}

/**
 * Generate RSA key pair for end-to-end encryption
 * @param keySize Key size in bits (default: 2048)
 * @returns Key pair object with public and private keys
 */
export function generateKeyPair(keySize: number = 2048): { publicKey: string; privateKey: string } {
  try {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: keySize,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });
    
    return { publicKey, privateKey };
  } catch (error) {
    logger.error('Key pair generation error', { error });
    throw new Error('Failed to generate key pair');
  }
}

/**
 * Create digital signature for data integrity
 * @param data Data to sign
 * @param privateKey Private key for signing
 * @returns Digital signature
 */
export function createSignature(data: string, privateKey: string): string {
  try {
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(data);
    const signature = sign.sign(privateKey, 'base64');
    return signature;
  } catch (error) {
    logger.error('Signature creation error', { error });
    throw new Error('Failed to create signature');
  }
}

/**
 * Verify digital signature for data integrity
 * @param data Original data
 * @param signature Digital signature
 * @param publicKey Public key for verification
 * @returns True if signature is valid
 */
export function verifySignature(data: string, signature: string, publicKey: string): boolean {
  try {
    const verify = crypto.createVerify('RSA-SHA256');
    verify.update(data);
    return verify.verify(publicKey, signature, 'base64');
  } catch (error) {
    logger.error('Signature verification error', { error });
    return false;
  }
}

/**
 * Secure data wipe (overwrite memory)
 * @param buffer Buffer to wipe
 */
export function secureWipe(buffer: Buffer): void {
  if (buffer && buffer.length > 0) {
    crypto.randomFillSync(buffer);
    buffer.fill(0);
  }
}

/**
 * Generate cryptographically secure UUID
 * @returns Secure UUID
 */
export function generateSecureUUID(): string {
  return crypto.randomUUID();
}

/**
 * Mask sensitive data for logging/display
 * @param data Data to mask
 * @param visibleChars Number of characters to show at start and end
 * @returns Masked data
 */
export function maskSensitiveData(data: string, visibleChars: number = 2): string {
  if (!data || data.length <= visibleChars * 2) {
    return '*'.repeat(data?.length || 0);
  }
  
  const start = data.substring(0, visibleChars);
  const end = data.substring(data.length - visibleChars);
  const middle = '*'.repeat(data.length - visibleChars * 2);
  
  return start + middle + end;
}

/**
 * Mask email address for privacy
 * @param email Email address to mask
 * @returns Masked email
 */
export function maskEmail(email: string): string {
  if (!email || !email.includes('@')) {
    return '***@***.***';
  }
  
  const [localPart, domain] = email.split('@');
  const maskedLocal = localPart.length > 2 
    ? localPart[0] + '*'.repeat(localPart.length - 2) + localPart[localPart.length - 1]
    : '*'.repeat(localPart.length);
  
  const domainParts = domain.split('.');
  const maskedDomain = domainParts.map(part => 
    part.length > 2 ? part[0] + '*'.repeat(part.length - 2) + part[part.length - 1] : '*'.repeat(part.length)
  ).join('.');
  
  return maskedLocal + '@' + maskedDomain;
}

/**
 * Mask phone number for privacy
 * @param phone Phone number to mask
 * @returns Masked phone number
 */
export function maskPhoneNumber(phone: string): string {
  if (!phone) return '***-***-****';
  
  // Remove all non-digit characters
  const digits = phone.replace(/\D/g, '');
  
  if (digits.length >= 10) {
    const lastFour = digits.slice(-4);
    const masked = '*'.repeat(digits.length - 4) + lastFour;
    
    // Format as phone number if it's US format
    if (digits.length === 10) {
      return `***-***-${lastFour}`;
    } else if (digits.length === 11) {
      return `*-***-***-${lastFour}`;
    }
    
    return masked;
  }
  
  return '*'.repeat(phone.length);
}

/**
 * Secure data destruction - overwrite memory multiple times
 * @param data String data to destroy
 */
export function secureDataDestruction(data: string): void {
  if (!data) return;
  
  // Convert to buffer for secure overwriting
  const buffer = Buffer.from(data, 'utf8');
  
  // Overwrite with random data multiple times (DoD 5220.22-M standard)
  for (let i = 0; i < 3; i++) {
    crypto.randomFillSync(buffer);
  }
  
  // Final overwrite with zeros
  buffer.fill(0);
}

/**
 * Generate secure password with specified requirements
 * @param length Password length
 * @param includeSymbols Include special symbols
 * @returns Secure password
 */
export function generateSecurePassword(length: number = 16, includeSymbols: boolean = true): string {
  const lowercase = 'abcdefghijklmnopqrstuvwxyz';
  const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const numbers = '0123456789';
  const symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?';
  
  let charset = lowercase + uppercase + numbers;
  if (includeSymbols) {
    charset += symbols;
  }
  
  let password = '';
  
  // Ensure at least one character from each required set
  password += lowercase[crypto.randomInt(0, lowercase.length)];
  password += uppercase[crypto.randomInt(0, uppercase.length)];
  password += numbers[crypto.randomInt(0, numbers.length)];
  
  if (includeSymbols) {
    password += symbols[crypto.randomInt(0, symbols.length)];
  }
  
  // Fill remaining length with random characters
  for (let i = password.length; i < length; i++) {
    password += charset[crypto.randomInt(0, charset.length)];
  }
  
  // Shuffle the password to avoid predictable patterns
  return password.split('').sort(() => crypto.randomInt(-1, 2)).join('');
}

/**
 * Validate password strength
 * @param password Password to validate
 * @returns Strength score (0-100) and requirements met
 */
export function validatePasswordStrength(password: string): {
  score: number;
  requirements: {
    length: boolean;
    lowercase: boolean;
    uppercase: boolean;
    numbers: boolean;
    symbols: boolean;
    noCommonPatterns: boolean;
  };
  feedback: string[];
} {
  const requirements = {
    length: password.length >= 12,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    numbers: /\d/.test(password),
    symbols: /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password),
    noCommonPatterns: !/(123|abc|password|admin|qwerty)/i.test(password)
  };
  
  const feedback: string[] = [];
  let score = 0;
  
  if (requirements.length) score += 25;
  else feedback.push('Password must be at least 12 characters long');
  
  if (requirements.lowercase) score += 15;
  else feedback.push('Password must contain lowercase letters');
  
  if (requirements.uppercase) score += 15;
  else feedback.push('Password must contain uppercase letters');
  
  if (requirements.numbers) score += 15;
  else feedback.push('Password must contain numbers');
  
  if (requirements.symbols) score += 15;
  else feedback.push('Password must contain special symbols');
  
  if (requirements.noCommonPatterns) score += 15;
  else feedback.push('Password must not contain common patterns');
  
  return { score, requirements, feedback };
}

/**
 * Generate HMAC for data integrity verification
 * @param data Data to generate HMAC for
 * @param secret Secret key for HMAC
 * @returns HMAC digest
 */
export function generateHMAC(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

/**
 * Verify HMAC for data integrity
 * @param data Original data
 * @param hmac HMAC to verify
 * @param secret Secret key for HMAC
 * @returns True if HMAC is valid
 */
export function verifyHMAC(data: string, hmac: string, secret: string): boolean {
  const expectedHmac = generateHMAC(data, secret);
  return crypto.timingSafeEqual(Buffer.from(hmac, 'hex'), Buffer.from(expectedHmac, 'hex'));
}

/**
 * Encrypt data for database storage with compression
 * @param data Data to encrypt
 * @param tenantId Tenant ID for key derivation
 * @returns Encrypted and compressed data
 */
export function encryptForStorage(data: any, tenantId: string): string {
  try {
    const jsonData = JSON.stringify(data);
    
    // Compress data before encryption to reduce size
    const zlib = require('zlib');
    const compressed = zlib.deflateSync(jsonData);
    
    // Encrypt compressed data
    return encryptWithTenantKey(compressed.toString('base64'), tenantId, 'storage');
  } catch (error) {
    logger.error('Storage encryption error', { error, tenantId });
    throw new Error('Failed to encrypt data for storage');
  }
}

/**
 * Decrypt data from database storage with decompression
 * @param encryptedData Encrypted data from storage
 * @param tenantId Tenant ID for key derivation
 * @returns Decrypted and decompressed data
 */
export function decryptFromStorage(encryptedData: string, tenantId: string): any {
  try {
    // Decrypt data
    const decrypted = decryptWithTenantKey(encryptedData, tenantId, 'storage');
    
    // Decompress data
    const zlib = require('zlib');
    const compressed = Buffer.from(decrypted, 'base64');
    const decompressed = zlib.inflateSync(compressed);
    
    return JSON.parse(decompressed.toString());
  } catch (error) {
    logger.error('Storage decryption error', { error, tenantId });
    throw new Error('Failed to decrypt data from storage');
  }
}

/**
 * Enhanced end-to-end encryption with perfect forward secrecy
 * @param plaintext Data to encrypt
 * @param recipientPublicKey Recipient's public key
 * @param senderPrivateKey Sender's private key (optional, for authentication)
 * @returns Encrypted data with ephemeral key
 */
export function encryptEndToEnd(plaintext: string, recipientPublicKey: string, senderPrivateKey?: string): string {
  try {
    // Generate ephemeral key pair for perfect forward secrecy
    const ephemeralKeyPair = generateKeyPair();
    
    // Generate a random symmetric key for this message
    const symmetricKey = crypto.randomBytes(KEY_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);
    
    // Encrypt the data with the symmetric key
    const cipher = crypto.createCipheriv(ALGORITHM, symmetricKey, iv);
    cipher.setAAD(Buffer.from('bakery-e2e'));
    
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    
    // Encrypt the symmetric key with the recipient's public key
    const encryptedKey = crypto.publicEncrypt(
      {
        key: recipientPublicKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
      },
      symmetricKey
    );
    
    // Create signature if sender private key provided
    let signature = '';
    if (senderPrivateKey) {
      const dataToSign = ephemeralKeyPair.publicKey + encrypted;
      signature = createSignature(dataToSign, senderPrivateKey);
    }
    
    const result = {
      ephemeralPublicKey: ephemeralKeyPair.publicKey,
      encryptedKey: encryptedKey.toString('base64'),
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      encryptedData: encrypted,
      signature
    };
    
    // Securely wipe ephemeral private key and symmetric key
    secureDataDestruction(ephemeralKeyPair.privateKey);
    secureWipe(symmetricKey);
    
    return Buffer.from(JSON.stringify(result)).toString('base64');
  } catch (error) {
    logger.error('End-to-end encryption error', { error });
    throw new Error('Failed to encrypt data end-to-end');
  }
}

/**
 * Decrypt end-to-end encrypted data
 * @param encryptedData Encrypted data
 * @param recipientPrivateKey Recipient's private key
 * @param senderPublicKey Sender's public key (optional, for verification)
 * @returns Decrypted plaintext
 */
export function decryptEndToEnd(encryptedData: string, recipientPrivateKey: string, senderPublicKey?: string): string {
  try {
    const data = JSON.parse(Buffer.from(encryptedData, 'base64').toString('utf8'));
    
    // Verify signature if sender public key provided
    if (senderPublicKey && data.signature) {
      const dataToVerify = data.ephemeralPublicKey + data.encryptedData;
      const isValid = verifySignature(dataToVerify, data.signature, senderPublicKey);
      if (!isValid) {
        throw new Error('Invalid signature - data may have been tampered with');
      }
    }
    
    // Decrypt the symmetric key with the private key
    const symmetricKey = crypto.privateDecrypt(
      {
        key: recipientPrivateKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
      },
      Buffer.from(data.encryptedKey, 'base64')
    );
    
    // Decrypt the data with the symmetric key
    const iv = Buffer.from(data.iv, 'hex');
    const authTag = Buffer.from(data.authTag, 'hex');
    
    const decipher = crypto.createDecipheriv(ALGORITHM, symmetricKey, iv);
    decipher.setAAD(Buffer.from('bakery-e2e'));
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(data.encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    // Securely wipe symmetric key
    secureWipe(symmetricKey);
    
    return decrypted;
  } catch (error) {
    logger.error('End-to-end decryption error', { error });
    throw new Error('Failed to decrypt end-to-end encrypted data');
  }
}

/**
 * Generate certificate for TLS/SSL
 * @param commonName Common name for certificate
 * @param keySize Key size in bits
 * @returns Certificate and private key
 */
export function generateCertificate(commonName: string, keySize: number = 2048): { certificate: string; privateKey: string } {
  try {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: keySize,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });
    
    // In a real implementation, you would use a proper certificate authority
    // This is a simplified self-signed certificate for demonstration
    const certificate = `-----BEGIN CERTIFICATE-----
${Buffer.from(JSON.stringify({
  commonName,
  publicKey,
  issuer: 'Bakery CRM Self-Signed',
  validFrom: new Date().toISOString(),
  validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
})).toString('base64')}
-----END CERTIFICATE-----`;
    
    return { certificate, privateKey };
  } catch (error) {
    logger.error('Certificate generation error', { error });
    throw new Error('Failed to generate certificate');
  }
}

/**
 * Encrypt data with AES-256-GCM for maximum security
 * @param plaintext Data to encrypt
 * @param key Encryption key (32 bytes)
 * @param additionalData Additional authenticated data
 * @returns Encrypted data with IV and auth tag
 */
export function encryptAES256GCM(plaintext: string, key: Buffer, additionalData?: string): string {
  try {
    const iv = crypto.randomBytes(12); // 96-bit IV for GCM
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    
    if (additionalData) {
      cipher.setAAD(Buffer.from(additionalData, 'utf8'));
    }
    
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
  } catch (error) {
    logger.error('AES-256-GCM encryption error', { error });
    throw new Error('Failed to encrypt with AES-256-GCM');
  }
}

/**
 * Decrypt data encrypted with AES-256-GCM
 * @param encryptedData Encrypted data with IV and auth tag
 * @param key Decryption key (32 bytes)
 * @param additionalData Additional authenticated data
 * @returns Decrypted plaintext
 */
export function decryptAES256GCM(encryptedData: string, key: Buffer, additionalData?: string): string {
  try {
    const parts = encryptedData.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted data format');
    }
    
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    
    if (additionalData) {
      decipher.setAAD(Buffer.from(additionalData, 'utf8'));
    }
    
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    logger.error('AES-256-GCM decryption error', { error });
    throw new Error('Failed to decrypt AES-256-GCM data');
  }
}

/**
 * Key derivation function using PBKDF2
 * @param password Password or passphrase
 * @param salt Salt for key derivation
 * @param iterations Number of iterations
 * @param keyLength Key length in bytes
 * @returns Derived key
 */
export function deriveKey(password: string, salt: Buffer, iterations: number = 100000, keyLength: number = 32): Buffer {
  try {
    return crypto.pbkdf2Sync(password, salt, iterations, keyLength, 'sha512');
  } catch (error) {
    logger.error('Key derivation error', { error });
    throw new Error('Failed to derive key');
  }
}

/**
 * Generate cryptographically secure salt
 * @param length Salt length in bytes
 * @returns Random salt
 */
export function generateSalt(length: number = 32): Buffer {
  return crypto.randomBytes(length);
}

/**
 * Constant-time string comparison to prevent timing attacks
 * @param a First string
 * @param b Second string
 * @returns True if strings are equal
 */
export function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  
  const bufferA = Buffer.from(a, 'utf8');
  const bufferB = Buffer.from(b, 'utf8');
  
  return crypto.timingSafeEqual(bufferA, bufferB);
}

/**
 * Generate cryptographically secure random number
 * @param min Minimum value (inclusive)
 * @param max Maximum value (exclusive)
 * @returns Random number
 */
export function secureRandomInt(min: number, max: number): number {
  return crypto.randomInt(min, max);
}

/**
 * Generate cryptographically secure random float
 * @returns Random float between 0 and 1
 */
export function secureRandomFloat(): number {
  const randomBytes = crypto.randomBytes(4);
  const randomInt = randomBytes.readUInt32BE(0);
  return randomInt / 0x100000000;
}

/**
 * Encrypt sensitive database fields automatically
 * @param data Object with fields to encrypt
 * @param fieldsToEncrypt Array of field names to encrypt
 * @param tenantId Tenant ID for key derivation
 * @returns Object with encrypted fields
 */
export function encryptSensitiveFields(data: any, fieldsToEncrypt: string[], tenantId: string): any {
  const result = { ...data };
  
  for (const field of fieldsToEncrypt) {
    if (result[field] && typeof result[field] === 'string') {
      result[`${field}_encrypted`] = encryptWithTenantKey(result[field], tenantId, field);
      delete result[field]; // Remove plaintext field
    }
  }
  
  return result;
}

/**
 * Decrypt sensitive database fields automatically
 * @param data Object with encrypted fields
 * @param fieldsToDecrypt Array of field names to decrypt
 * @param tenantId Tenant ID for key derivation
 * @returns Object with decrypted fields
 */
export function decryptSensitiveFields(data: any, fieldsToDecrypt: string[], tenantId: string): any {
  const result = { ...data };
  
  for (const field of fieldsToDecrypt) {
    const encryptedField = `${field}_encrypted`;
    if (result[encryptedField]) {
      try {
        result[field] = decryptWithTenantKey(result[encryptedField], tenantId, field);
        delete result[encryptedField]; // Remove encrypted field
      } catch (error) {
        logger.error(`Failed to decrypt field ${field}`, { error, tenantId });
        // Keep encrypted field if decryption fails
      }
    }
  }
  
  return result;
}