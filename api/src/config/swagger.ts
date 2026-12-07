import type { JsonObject } from 'swagger-ui-express';
import { env } from './env';

export const openApiSpec: JsonObject = {
  openapi: '3.0.3',
  info: {
    title: 'Enterprise Backend Boilerplate API',
    version: '1.0.0',
    description:
      'Production-ready Node.js, Express, TypeScript, and Prisma API with JWT rotation, RBAC, Redis caching, BullMQ jobs, idempotency, and observability.',
  },
  servers: [
    {
      url: `http://localhost:${env.PORT}`,
      description: 'Local Development Server',
    },
  ],
  tags: [
    { name: 'Health', description: 'Liveness, readiness, and Prometheus metrics' },
    { name: 'Auth', description: 'Authentication, JWT refresh rotation, and profile' },
    { name: 'Products', description: 'Sample enterprise CRUD module with optimistic concurrency' },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ApiError: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string', example: 'Request validation failed' },
              details: { type: 'object', nullable: true },
            },
          },
          meta: {
            type: 'object',
            properties: {
              requestId: { type: 'string' },
              timestamp: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
      ProductVariant: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          sku: { type: 'string', example: 'ENT-CLOUD-001-STD' },
          name: { type: 'string', example: 'Standard Cluster' },
          attributes: { type: 'object', additionalProperties: true },
          priceCents: { type: 'integer', example: 49900 },
          stockQuantity: { type: 'integer', example: 100 },
          isDefault: { type: 'boolean', example: true },
          inStock: { type: 'boolean', example: true },
          version: { type: 'integer', example: 1 },
        },
      },
      Product: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          sku: { type: 'string', example: 'ENT-CLOUD-001' },
          name: { type: 'string', example: 'Enterprise Cloud Gateway' },
          description: { type: 'string', nullable: true },
          basePriceCents: { type: 'integer', example: 49900 },
          currency: { type: 'string', example: 'USD' },
          status: { type: 'string', enum: ['DRAFT', 'ACTIVE', 'ARCHIVED'] },
          version: { type: 'integer', example: 1 },
          totalStock: { type: 'integer', example: 125 },
          category: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              slug: { type: 'string', example: 'infrastructure' },
              name: { type: 'string', example: 'Infrastructure' },
            },
          },
          variants: {
            type: 'array',
            items: { $ref: '#/components/schemas/ProductVariant' },
          },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/health/live': {
      get: {
        tags: ['Health'],
        summary: 'Liveness probe',
        responses: { '200': { description: 'Process is alive' } },
      },
    },
    '/health/ready': {
      get: {
        tags: ['Health'],
        summary: 'Readiness probe (DB & Cache checks)',
        responses: {
          '200': { description: 'Dependencies are healthy' },
          '503': { description: 'One or more dependencies are unavailable' },
        },
      },
    },
    '/api/v1/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new user',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'firstName', 'lastName'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8 },
                  firstName: { type: 'string' },
                  lastName: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'User registered' },
          '409': { description: 'Email exists' },
        },
      },
    },
    '/api/v1/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate and receive access + refresh tokens',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Authenticated' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/api/v1/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue a new token pair',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Tokens rotated' },
          '401': { description: 'Invalid or reused token' },
        },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke refresh token',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/api/v1/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile and RBAC claims',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Current user' } },
      },
    },
    '/api/v1/products': {
      get: {
        tags: ['Products'],
        summary: 'List products with pagination, filtering, search, and sorting',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'categoryId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'categorySlug', in: 'query', schema: { type: 'string' } },
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['DRAFT', 'ACTIVE', 'ARCHIVED'] },
          },
          {
            name: 'sortBy',
            in: 'query',
            schema: { type: 'string', enum: ['createdAt', 'name', 'basePriceCents'] },
          },
          { name: 'sortOrder', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
        ],
        responses: { '200': { description: 'Paginated products' } },
      },
      post: {
        tags: ['Products'],
        summary: 'Create a product (supports Idempotency-Key header)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: false,
            schema: { type: 'string' },
          },
        ],
        responses: {
          '201': { description: 'Product created' },
          '409': { description: 'SKU already exists' },
        },
      },
    },
    '/api/v1/products/{id}': {
      get: {
        tags: ['Products'],
        summary: 'Get product by ID',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': { description: 'Product found' }, '404': { description: 'Not found' } },
      },
      patch: {
        tags: ['Products'],
        summary: 'Update product with optimistic concurrency version check',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Updated' },
          '409': { description: 'Version conflict' },
        },
      },
      delete: {
        tags: ['Products'],
        summary: 'Soft-delete product',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': { description: 'Deleted' }, '404': { description: 'Not found' } },
      },
    },
    '/api/v1/products/{id}/variants': {
      post: {
        tags: ['Products'],
        summary: 'Add a SKU variant to a product',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '201': { description: 'Variant added' },
          '409': { description: 'Variant SKU exists' },
        },
      },
    },
    '/api/v1/products/{id}/variants/{variantId}': {
      patch: {
        tags: ['Products'],
        summary: 'Update a product variant with optimistic locking',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          {
            name: 'variantId',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': { description: 'Variant updated' },
          '409': { description: 'Version conflict' },
        },
      },
      delete: {
        tags: ['Products'],
        summary: 'Soft-delete a product variant',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          {
            name: 'variantId',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: { '200': { description: 'Variant deleted' } },
      },
    },
  },
};
