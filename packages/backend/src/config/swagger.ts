export const swaggerSpec = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Bakery CRM/ERP API',
      version: '1.0.0',
      description: 'API for Bakery Customer Relationship Management and Enterprise Resource Planning system'
    },
    servers: [
      {
        url: 'http://localhost:3000/api',
        description: 'Development server'
      }
    ]
  },
  apis: ['./src/routes/*.ts']
};