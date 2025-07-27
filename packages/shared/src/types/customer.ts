import { BaseEntity, TenantScoped, PaginationParams, SearchQuery, Allergen, Address } from './common';

/**
 * Customer entity representing a bakery customer
 */
export interface Customer extends BaseEntity, TenantScoped {
  personalInfo: PersonalInfo;
  preferences: CustomerPreferences;
  allergies: Allergen[];
  communicationLogs?: CommunicationLog[];
}

/**
 * Personal information for a customer
 */
export interface PersonalInfo {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  address?: Address;
  birthdate?: string;
}

/**
 * Customer preferences
 */
export interface CustomerPreferences {
  favoriteProducts?: string[];
  preferredContactMethod?: 'email' | 'phone' | 'sms';
  specialDates?: SpecialDate[];
  marketingConsent?: boolean;
  notes?: string;
}

/**
 * Special date (anniversary, etc.)
 */
export interface SpecialDate {
  type: string;
  date: string;
  description?: string;
}

/**
 * Communication log entry
 */
export interface CommunicationLog {
  id: string;
  customerId: string;
  type: 'email' | 'phone' | 'sms' | 'in_person' | 'other';
  direction: 'inbound' | 'outbound';
  subject?: string;
  content: string;
  timestamp: Date;
  userId?: string;
  metadata?: Record<string, any>;
}

/**
 * Request to create a new customer
 */
export interface CreateCustomerRequest {
  tenantId: string;
  personalInfo: PersonalInfo;
  preferences?: CustomerPreferences;
  allergies?: Allergen[];
}

/**
 * Request to update an existing customer
 */
export interface UpdateCustomerRequest {
  personalInfo?: Partial<PersonalInfo>;
  preferences?: Partial<CustomerPreferences>;
  allergies?: Allergen[];
}

/**
 * Request to add a communication log
 */
export interface AddCommunicationLogRequest {
  customerId: string;
  type: 'email' | 'phone' | 'sms' | 'in_person' | 'other';
  direction: 'inbound' | 'outbound';
  subject?: string;
  content: string;
  userId?: string;
  metadata?: Record<string, any>;
}

/**
 * Customer search parameters
 */
export interface CustomerSearchParams extends SearchQuery {
  name?: string;
  email?: string;
  phone?: string;
  hasAllergies?: boolean;
  preferredContactMethod?: string;
}