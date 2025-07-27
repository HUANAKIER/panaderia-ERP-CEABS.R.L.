import { BaseEntity, Address } from './common';

export interface Tenant extends BaseEntity {
  name: string;
  subdomain: string;
  isActive: boolean;
  subscriptionId: string;
  settings: TenantSettings;
  contactEmail: string;
  contactPhone?: string;
  address?: Address;
  logoUrl?: string;
}

export interface TenantSettings {
  timezone: string;
  dateFormat: string;
  currencyCode: string;
  language: string;
  theme: string;
  features: Record<string, boolean>;
}

export interface CreateTenantRequest {
  name: string;
  subdomain: string;
  contactEmail: string;
  contactPhone?: string;
  address?: Address;
  subscriptionPlanId: string;
}

export interface UpdateTenantRequest {
  name?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: Address;
  settings?: Partial<TenantSettings>;
  logoUrl?: string;
}