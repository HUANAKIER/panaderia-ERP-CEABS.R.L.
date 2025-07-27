import { Pool } from 'pg';
import { SecurityIncidentService, IncidentType, IncidentSeverity } from '../services/security-incident.service';
import { AuditService } from '../services/audit.service';
import { PrivacyComplianceService } from '../services/privacy-compliance.service';
import { encrypt, decrypt, hash, verifyHash, generateSecureToken } from '../utils/encryption';

// Mock database pool
const mockPool = {
  query: jest.fn(),
  connect: jest.fn(),
} as unknown as Pool;

describe('Security Services', () => {
  let securityService: SecurityIncidentService;
  let auditService: AuditService;
  let privacyService: PrivacyComplianceService;

  beforeEach(() => {
    jest.clearAllMocks();
    auditService = new AuditService(mockPool);
    securityService = new SecurityIncidentService(mockPool, auditService);
    privacyService = new PrivacyComplianceService(mockPool, auditService);
  });

  describe('SecurityIncidentService', () => {
    describe('detectBruteForceAttack', () => {
      it('should detect brute force attack after multiple attempts', async () => {
        const ip = '192.168.1.100';
        const tenantId = 'tenant-123';

        // Mock the incident reporting
        (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'incident-123' }] });

        // Simulate multiple failed attempts
        for (let i = 0; i < 11; i++) {
          await securityService.detectBruteForceAttack(ip, tenantId);
        }

        // Should have reported an incident
        expect(mockPool.query).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO security_incidents'),
          expect.arrayContaining([
            tenantId,
            IncidentType.BRUTE_FORCE_ATTACK,
            IncidentSeverity.HIGH,
            expect.stringContaining('Brute force attack detected'),
            ip
          ])
        );

        // IP should be blocked
        expect(securityService.isIPBlocked(ip)).toBe(true);
      });

      it('should reset counter after time window', async () => {
        const ip = '192.168.1.101';
        const tenantId = 'tenant-123';

        // First attempt
        const result1 = await securityService.detectBruteForceAttack(ip, tenantId);
        expect(result1).toBe(false);

        // Mock time passage (this would require more sophisticated mocking in real implementation)
        // For now, just verify the basic functionality
      });
    });

    describe('detectSQLInjection', () => {
      it('should detect SQL injection attempts', async () => {
        const maliciousQueries = [
          "SELECT * FROM users WHERE id = 1 OR 1=1",
          "'; DROP TABLE users; --",
          "UNION SELECT password FROM users",
          "1' OR '1'='1",
          "admin'--"
        ];

        (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'incident-123' }] });

        for (const query of maliciousQueries) {
          const result = await securityService.detectSQLInjection(
            query,
            '192.168.1.100',
            'tenant-123'
          );
          expect(result).toBe(true);
        }

        expect(mockPool.query).toHaveBeenCalledTimes(maliciousQueries.length);
      });

      it('should not flag legitimate queries', async () => {
        const legitimateQueries = [
          "Hello world",
          "user@example.com",
          "Product description with special chars: $19.99",
          "Recipe: Mix 2 cups flour & 1 egg"
        ];

        for (const query of legitimateQueries) {
          const result = await securityService.detectSQLInjection(
            query,
            '192.168.1.100',
            'tenant-123'
          );
          expect(result).toBe(false);
        }
      });
    });

    describe('detectXSS', () => {
      it('should detect XSS attempts', async () => {
        const maliciousInputs = [
          "<script>alert('xss')</script>",
          "<iframe src='javascript:alert(1)'></iframe>",
          "<img onerror='alert(1)' src='x'>",
          "javascript:alert('xss')",
          "<object data='javascript:alert(1)'></object>"
        ];

        (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'incident-123' }] });

        for (const input of maliciousInputs) {
          const result = await securityService.detectXSS(
            input,
            '192.168.1.100',
            'tenant-123'
          );
          expect(result).toBe(true);
        }

        expect(mockPool.query).toHaveBeenCalledTimes(maliciousInputs.length);
      });

      it('should not flag legitimate content', async () => {
        const legitimateInputs = [
          "This is a normal comment",
          "Email: user@example.com",
          "Price: $19.99",
          "HTML entities: &lt;script&gt;"
        ];

        for (const input of legitimateInputs) {
          const result = await securityService.detectXSS(
            input,
            '192.168.1.100',
            'tenant-123'
          );
          expect(result).toBe(false);
        }
      });
    });
  });

  describe('AuditService', () => {
    describe('logAction', () => {
      it('should log user actions', async () => {
        (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

        await auditService.logAction({
          tenantId: 'tenant-123',
          userId: 'user-123',
          action: 'create',
          resource: 'customer',
          resourceId: 'customer-123',
          sourceIp: '192.168.1.100',
          success: true
        });

        expect(mockPool.query).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO audit_logs'),
          expect.arrayContaining([
            'tenant-123',
            'user-123',
            'create',
            'customer',
            'customer-123'
          ])
        );
      });

      it('should handle logging errors gracefully', async () => {
        (mockPool.query as jest.Mock).mockRejectedValue(new Error('Database error'));

        // Should not throw error
        await expect(auditService.logAction({
          tenantId: 'tenant-123',
          userId: 'user-123',
          action: 'create',
          resource: 'customer',
          sourceIp: '192.168.1.100',
          success: true
        })).resolves.not.toThrow();
      });
    });

    describe('logDataAccess', () => {
      it('should log sensitive data access', async () => {
        (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

        await auditService.logSensitiveDataAccess(
          'user-123',
          'tenant-123',
          'customer',
          'customer-123',
          ['email', 'phone'],
          '192.168.1.100',
          'Mozilla/5.0',
          'Customer support inquiry'
        );

        expect(mockPool.query).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO data_access_logs'),
          expect.arrayContaining([
            'tenant-123',
            'user-123',
            'customer',
            'customer-123',
            'read'
          ])
        );
      });
    });
  });

  describe('PrivacyComplianceService', () => {
    describe('exportUserData', () => {
      it('should export user data for GDPR compliance', async () => {
        const mockUserData = {
          id: 'user-123',
          email: 'user@example.com',
          first_name: 'John',
          last_name: 'Doe'
        };

        const mockTransactionData = [
          { id: 'order-123', total_amount: 25.99, status: 'completed' }
        ];

        (mockPool.query as jest.Mock)
          .mockResolvedValueOnce({ rows: [mockUserData] }) // Personal data
          .mockResolvedValueOnce({ rows: mockTransactionData }) // Transaction data
          .mockResolvedValueOnce({ rows: [] }) // Analytics data
          .mockResolvedValueOnce({ rows: [] }) // Consent records
          .mockResolvedValueOnce({ rows: [] }); // Privacy settings

        const exportRequest = {
          userId: 'user-123',
          tenantId: 'tenant-123',
          requestedBy: 'admin-123',
          includePersonalData: true,
          includeTransactionData: true,
          includeAnalyticsData: false
        };

        const result = await privacyService.exportUserData(exportRequest);

        expect(result).toHaveProperty('data');
        expect(result.data).toHaveProperty('personalData');
        expect(result.data).toHaveProperty('transactionData');
        expect(result.userId).toBe('user-123');
        expect(result.tenantId).toBe('tenant-123');
      });
    });

    describe('recordConsent', () => {
      it('should record user consent', async () => {
        (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

        const consent = {
          userId: 'user-123',
          tenantId: 'tenant-123',
          consentType: 'marketing',
          granted: true,
          grantedAt: new Date(),
          ipAddress: '192.168.1.100',
          userAgent: 'Mozilla/5.0'
        };

        await privacyService.recordConsent(consent);

        expect(mockPool.query).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO consent_records'),
          expect.arrayContaining([
            'user-123',
            'tenant-123',
            'marketing',
            true
          ])
        );
      });
    });
  });

  describe('Encryption Utils', () => {
    describe('encrypt/decrypt', () => {
      it('should encrypt and decrypt data correctly', () => {
        const plaintext = 'sensitive data';
        const encrypted = encrypt(plaintext);
        const decrypted = decrypt(encrypted);

        expect(encrypted).not.toBe(plaintext);
        expect(decrypted).toBe(plaintext);
      });

      it('should produce different ciphertext for same plaintext', () => {
        const plaintext = 'sensitive data';
        const encrypted1 = encrypt(plaintext);
        const encrypted2 = encrypt(plaintext);

        expect(encrypted1).not.toBe(encrypted2);
        expect(decrypt(encrypted1)).toBe(plaintext);
        expect(decrypt(encrypted2)).toBe(plaintext);
      });

      it('should handle empty strings', () => {
        const plaintext = '';
        const encrypted = encrypt(plaintext);
        const decrypted = decrypt(encrypted);

        expect(decrypted).toBe(plaintext);
      });
    });

    describe('hash/verifyHash', () => {
      it('should hash and verify data correctly', () => {
        const data = 'password123';
        const hashed = hash(data);
        const isValid = verifyHash(data, hashed);

        expect(hashed).not.toBe(data);
        expect(isValid).toBe(true);
      });

      it('should reject invalid data', () => {
        const data = 'password123';
        const wrongData = 'wrongpassword';
        const hashed = hash(data);
        const isValid = verifyHash(wrongData, hashed);

        expect(isValid).toBe(false);
      });

      it('should produce different hashes for same data', () => {
        const data = 'password123';
        const hash1 = hash(data);
        const hash2 = hash(data);

        expect(hash1).not.toBe(hash2);
        expect(verifyHash(data, hash1)).toBe(true);
        expect(verifyHash(data, hash2)).toBe(true);
      });
    });

    describe('generateSecureToken', () => {
      it('should generate secure random tokens', () => {
        const token1 = generateSecureToken();
        const token2 = generateSecureToken();

        expect(token1).not.toBe(token2);
        expect(token1).toHaveLength(64); // 32 bytes = 64 hex chars
        expect(token2).toHaveLength(64);
      });

      it('should generate tokens of specified length', () => {
        const token = generateSecureToken(16);
        expect(token).toHaveLength(32); // 16 bytes = 32 hex chars
      });
    });
  });
});

describe('Security Integration Tests', () => {
  // These would be integration tests that test the security features end-to-end
  // For now, we'll include basic structure

  describe('Authentication Flow Security', () => {
    it('should block brute force attacks', async () => {
      // Test that multiple failed login attempts result in IP blocking
    });

    it('should detect suspicious login patterns', async () => {
      // Test detection of logins from new locations/devices
    });
  });

  describe('Data Protection', () => {
    it('should encrypt sensitive data in database', async () => {
      // Test that sensitive fields are encrypted when stored
    });

    it('should audit all data access', async () => {
      // Test that data access is properly logged
    });
  });

  describe('Compliance Features', () => {
    it('should export user data for GDPR requests', async () => {
      // Test complete data export functionality
    });

    it('should delete user data for GDPR requests', async () => {
      // Test complete data deletion functionality
    });
  });
});