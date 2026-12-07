import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { parseApiError } from '@/core/api/api-error';
import { productKeys } from '@/core/api/query-keys';
import { useToast } from '@/shared/hooks/useToast';
import { productsApi } from '../api/products.api';
import type { CreateProductPayload, ProductListParams } from '../types/product.types';

export function useProductsQuery(params: ProductListParams) {
  return useQuery({
    queryKey: productKeys.list(params),
    queryFn: ({ signal }) => productsApi.list(params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useCategoriesQuery() {
  return useQuery({
    queryKey: productKeys.categories(),
    queryFn: ({ signal }) => productsApi.listCategories(signal),
    staleTime: 5 * 60_000,
  });
}

export function useCreateProductMutation() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (payload: CreateProductPayload) => productsApi.create(payload),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: productKeys.lists() });
      toast.success('Product created', `${created.name} (${created.sku}) is now available.`);
    },
    onError: (err) => {
      toast.error('Failed to create product', parseApiError(err).message);
    },
  });
}

export function useDeleteProductMutation() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (id: number) => productsApi.delete(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: productKeys.lists() });
      toast.success('Product deleted', 'Product soft-deleted successfully.');
    },
    onError: (err) => {
      toast.error('Failed to delete product', parseApiError(err).message);
    },
  });
}
