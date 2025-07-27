/**
 * Formatting utilities for common data types
 */

/**
 * Formats a currency value according to the specified locale and currency code
 * @param value The numeric value to format
 * @param currencyCode The ISO 4217 currency code (e.g., 'USD', 'EUR')
 * @param locale The locale to use for formatting (defaults to 'en-US')
 * @returns Formatted currency string
 */
export function formatCurrency(
  value: number,
  currencyCode: string = 'USD',
  locale: string = 'en-US'
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyCode,
  }).format(value);
}

/**
 * Formats a date according to the specified locale and options
 * @param date The date to format
 * @param locale The locale to use for formatting (defaults to 'en-US')
 * @param options Intl.DateTimeFormat options
 * @returns Formatted date string
 */
export function formatDate(
  date: Date | string | number,
  locale: string = 'en-US',
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
): string {
  const dateObj = date instanceof Date ? date : new Date(date);
  return new Intl.DateTimeFormat(locale, options).format(dateObj);
}

/**
 * Formats a phone number according to the specified format
 * @param phoneNumber The phone number to format
 * @param format The format to use (e.g., 'national', 'international')
 * @returns Formatted phone number
 */
export function formatPhoneNumber(phoneNumber: string): string {
  // Basic US phone number formatting - can be expanded for international formats
  const cleaned = phoneNumber.replace(/\D/g, '');
  const match = cleaned.match(/^(\d{3})(\d{3})(\d{4})$/);
  
  if (match) {
    return `(${match[1]}) ${match[2]}-${match[3]}`;
  }
  
  return phoneNumber;
}

/**
 * Truncates a string to the specified length and adds an ellipsis if needed
 * @param text The text to truncate
 * @param maxLength The maximum length of the truncated text
 * @returns Truncated text
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  
  return `${text.substring(0, maxLength)}...`;
}