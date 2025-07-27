import { Pool } from 'pg';
import { Tenant, CreateTenantRequest, UpdateTenantRequest } from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('TenantModel');

/**
 * Tenant model for managing bakery businesses
 */
export class TenantModel extends BaseModel<Tenant> {
  constructor(pool: Pool) {
    super('tenants', pool);
  }
  
  /**
   * Find a tenant by subdomain
   * @param subdomain Tenant subdomain
   * @returns Tenant or null if not found
   */
  async findBySubdomain(subdomain: string): Promise<Tenant | null> {
    try {
      const result = await this.pool.query(
        'SELECT * FROM tenants WHERE subdomain = $1',
        [subdomain]
      );
      
      return result.rows.length > 0 ? this.mapRowToEntity(result.rows[0]) : null;
    } catch (error) {
      logger.error('Error finding tenant by subdomain', { error, subdomain });
      throw error;
    }
  }
  
  /**
   * Create a new tenant
   * @param data Tenant creation data
   * @returns Created tenant
   */
  async createTenant(data: CreateTenantRequest): Promise<Tenant> {
    try {
      // Check if subdomain is already taken
      const existingTenant = await this.findBySubdomain(data.subdomain);
      
      if (existingTenant) {
        throw new Error(`Subdomain '${data.subdomain}' is already taken`);
      }
      
      // Create tenant with default settings
      const tenantData: Partial<Tenant> = {
        name: data.name,
        subdomain: data.subdomain,
        isActive: true,
        subscriptionId: data.subscriptionPlanId,
        contactEmail: data.contactEmail,
        contactPhone: data.contactPhone,
        address: data.address,
        settings: {
          timezone: 'UTC',
          dateFormat: 'MM/dd/yyyy',
          currencyCode: 'USD',
          language: 'en-US',
          theme: 'light',
          features: {}
        }
      };
      
      return await this.create(tenantData);
    } catch (error) {
      logger.error('Error creating tenant', { error, data });
      throw error;
    }
  }
  
  /**
   * Update tenant settings
   * @param id Tenant ID
   * @param data Updated tenant data
   * @returns Updated tenant
   */
  async updateTenant(id: string, data: UpdateTenantRequest): Promise<Tenant> {
    try {
      // Get current tenant
      const currentTenant = await this.findById(id);
      
      if (!currentTenant) {
        throw new Error(`Tenant with ID ${id} not found`);
      }
      
      // Merge settings
      const updatedSettings = data.settings 
        ? { ...currentTenant.settings, ...data.settings }
        : currentTenant.settings;
      
      // Update tenant
      const updateData: Partial<Tenant> = {
        ...(data.name && { name: data.name }),
        ...(data.contactEmail && { contactEmail: data.contactEmail }),
        ...(data.contactPhone && { contactPhone: data.contactPhone }),
        ...(data.address && { address: data.address }),
        ...(data.logoUrl && { logoUrl: data.logoUrl }),
        settings: updatedSettings
      };
      
      return await this.update(id, updateData);
    } catch (error) {
      logger.error('Error updating tenant', { error, id, data });
      throw error;
    }
  }
  
  /**
   * Map a database row to a Tenant entity
   * @param row Database row
   * @returns Tenant entity
   */
  protected mapRowToEntity(row: any): Tenant {
    return {
      id: row.id,
      name: row.name,
      subdomain: row.subdomain,
      isActive: row.is_active,
      subscriptionId: row.subscription_id,
      settings: row.settings,
      contactEmail: row.contact_email,
      contactPhone: row.contact_phone,
      address: row.address,
      logoUrl: row.logo_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}