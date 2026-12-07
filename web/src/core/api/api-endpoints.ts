export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    ME: '/auth/me',
    CHANGE_PASSWORD: '/auth/change-password',
    STREAM_TICKET: '/auth/stream-ticket',
    EVENTS: '/auth/events',
  },
  USERS: {
    BASE: '/users',
    ROLES: '/users/roles',
    BY_ID: (id: number) => `/users/${id}`,
  },
  PRODUCTS: {
    BASE: '/products',
    CATEGORIES: '/products/categories',
    BY_ID: (id: number) => `/products/${id}`,
    VARIANTS: (productId: number) => `/products/${productId}/variants`,
    VARIANT_BY_ID: (productId: number, variantId: number) =>
      `/products/${productId}/variants/${variantId}`,
  },
  FILES: {
    UPLOAD: '/files/upload',
    UPLOAD_CHUNK: '/files/upload-chunk',
  },
  HEALTH: {
    LIVE: '/health/live',
    READY: '/health/ready',
  },
} as const;
