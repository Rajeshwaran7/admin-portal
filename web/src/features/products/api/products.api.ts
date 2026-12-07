import { API_ENDPOINTS } from '@/core/api/api-endpoints';
import { httpClient } from '@/core/api/http-client';
import type { PaginatedList, PaginationMeta } from '@/shared/types/api.types';
import type {
  CategorySummary,
  CreateProductPayload,
  ProductDetail,
  ProductListParams,
  ProductSummary,
} from '../types/product.types';

export const productsApi = {
  async list(
    params: ProductListParams,
    signal?: AbortSignal,
  ): Promise<PaginatedList<ProductSummary>> {
    const res = await httpClient.get<ProductSummary[]>(API_ENDPOINTS.PRODUCTS.BASE, {
      params,
      signal,
    });
    const fallbackPagination: PaginationMeta = {
      mode: 'offset',
      limit: params.limit ?? 10,
      page: params.page ?? 1,
      total: res.data.length,
      totalPages: 1,
      hasNextPage: false,
    };
    return {
      items: res.data,
      pagination: res.meta.pagination ?? fallbackPagination,
    };
  },

  async listCategories(signal?: AbortSignal): Promise<CategorySummary[]> {
    const res = await httpClient.get<CategorySummary[]>(API_ENDPOINTS.PRODUCTS.CATEGORIES, {
      signal,
    });
    return res.data;
  },

  async getById(id: number, signal?: AbortSignal): Promise<ProductDetail> {
    const res = await httpClient.get<ProductDetail>(API_ENDPOINTS.PRODUCTS.BY_ID(id), { signal });
    return res.data;
  },

  async create(payload: CreateProductPayload): Promise<ProductDetail> {
    const res = await httpClient.post<ProductDetail, CreateProductPayload>(
      API_ENDPOINTS.PRODUCTS.BASE,
      payload,
      {
        headers: {
          'Idempotency-Key':
            typeof crypto !== 'undefined' && crypto.randomUUID
              ? crypto.randomUUID()
              : `prod-${Date.now()}`,
        },
      },
    );
    return res.data;
  },

  async delete(id: number): Promise<void> {
    await httpClient.delete(API_ENDPOINTS.PRODUCTS.BY_ID(id));
  },
};
