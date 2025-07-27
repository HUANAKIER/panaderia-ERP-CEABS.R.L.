import nodemailer, { Transporter } from 'nodemailer';
import { createLogger } from '../utils/logger';
import { EmailTemplateContext } from '@bakery-crm-erp/shared';

const logger = createLogger('EmailService');

export interface EmailConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: {
    user: string;
    pass: string;
  };
  from: string;
}

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string;
}

export class EmailService {
  private transporter: Transporter;
  private config: EmailConfig;

  constructor(config: EmailConfig) {
    this.config = config;
    this.transporter = nodemailer.createTransporter({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.auth
    });
  }

  /**
   * Send an email
   */
  async sendEmail(options: SendEmailOptions): Promise<boolean> {
    try {
      const mailOptions = {
        from: options.from || this.config.from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text
      };

      const result = await this.transporter.sendMail(mailOptions);
      
      logger.info('Email sent successfully', {
        to: options.to,
        subject: options.subject,
        messageId: result.messageId
      });

      return true;
    } catch (error) {
      logger.error('Failed to send email', {
        error,
        to: options.to,
        subject: options.subject
      });
      
      throw error;
    }
  }

  /**
   * Render email template with context data
   */
  renderTemplate(template: string, context: EmailTemplateContext): string {
    let rendered = template;

    // Simple template rendering - replace {{variable}} with context values
    for (const [key, value] of Object.entries(context)) {
      const regex = new RegExp(`{{${key}}}`, 'g');
      
      if (Array.isArray(value)) {
        // Handle array values (like order items)
        const arrayContent = value.map(item => {
          if (typeof item === 'object') {
            // For objects, render each property
            let itemStr = '';
            for (const [itemKey, itemValue] of Object.entries(item)) {
              itemStr += `${itemKey}: ${itemValue}, `;
            }
            return itemStr.slice(0, -2); // Remove trailing comma and space
          }
          return String(item);
        }).join('\n');
        
        rendered = rendered.replace(regex, arrayContent);
      } else {
        rendered = rendered.replace(regex, String(value || ''));
      }
    }

    // Handle conditional blocks {{#arrayName}} ... {{/arrayName}}
    const conditionalRegex = /{{#(\w+)}}(.*?){{\/\1}}/gs;
    rendered = rendered.replace(conditionalRegex, (match, arrayName, content) => {
      const arrayData = context[arrayName];
      
      if (Array.isArray(arrayData) && arrayData.length > 0) {
        return arrayData.map(item => {
          let itemContent = content;
          
          if (typeof item === 'object') {
            for (const [key, value] of Object.entries(item)) {
              const itemRegex = new RegExp(`{{${key}}}`, 'g');
              itemContent = itemContent.replace(itemRegex, String(value || ''));
            }
          }
          
          return itemContent;
        }).join('');
      }
      
      return ''; // Remove the block if array is empty or doesn't exist
    });

    return rendered;
  }

  /**
   * Verify email configuration
   */
  async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      logger.info('Email service connection verified');
      return true;
    } catch (error) {
      logger.error('Email service connection failed', { error });
      return false;
    }
  }

  /**
   * Create email service instance from environment variables
   */
  static createFromEnv(): EmailService {
    const config: EmailConfig = {
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || ''
      },
      from: process.env.SMTP_FROM || 'noreply@bakery-crm.com'
    };

    return new EmailService(config);
  }
}