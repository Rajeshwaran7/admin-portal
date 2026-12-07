import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field';
import { Input } from '@/shared/components/ui/input';
import { SearchableSelect } from '@/shared/components/ui/searchable-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import type { SelectOption } from '@/shared/types/common.types';
import { createProductSchema, type CreateProductFormValues } from '../schemas/product.schema';
import type { CategorySummary, CreateProductPayload } from '../types/product.types';

export interface CreateProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategorySummary[];
  isSubmitting: boolean;
  onCreate: (payload: CreateProductPayload) => Promise<void>;
}

export function CreateProductDialog({
  open,
  onOpenChange,
  categories,
  isSubmitting,
  onCreate,
}: CreateProductDialogProps) {
  const categoryOptions: Array<SelectOption<number>> = categories.map((c) => ({
    label: c.name,
    value: c.id,
  }));

  const form = useForm<CreateProductFormValues>({
    resolver: zodResolver(createProductSchema),
    defaultValues: {
      sku: '',
      name: '',
      description: '',
      basePriceCents: 49900,
      currency: 'USD',
      categoryId: categories[0]?.id ?? 1,
      status: 'ACTIVE',
      defaultVariantSku: '',
      defaultVariantName: 'Standard Edition',
      defaultVariantStock: 25,
    },
  });

  useEffect(() => {
    if (open && categories[0]) {
      form.setValue('categoryId', categories[0].id);
    }
  }, [open, categories, form]);

  const onSubmit = async (values: CreateProductFormValues) => {
    await onCreate({
      sku: values.sku,
      name: values.name,
      description: values.description || undefined,
      basePriceCents: values.basePriceCents,
      currency: values.currency,
      categoryId: values.categoryId,
      status: values.status,
      variants: [
        {
          sku: values.defaultVariantSku,
          name: values.defaultVariantName,
          priceCents: values.basePriceCents,
          stockQuantity: values.defaultVariantStock,
          isDefault: true,
        },
      ],
    });
    form.reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create Product</DialogTitle>
          <DialogDescription>
            Create a product linked to a category with an initial default SKU variant.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="prod-sku"
              label="Product SKU"
              error={form.formState.errors.sku?.message}
              required
            >
              <Input id="prod-sku" placeholder="ENT-EDGE-004" {...form.register('sku')} />
            </FormField>
            <FormField
              id="prod-name"
              label="Product Name"
              error={form.formState.errors.name?.message}
              required
            >
              <Input id="prod-name" placeholder="Edge Telemetry Mesh" {...form.register('name')} />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField
              id="prod-category"
              label="Category"
              error={form.formState.errors.categoryId?.message}
              required
            >
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <SearchableSelect<number>
                    id="prod-category"
                    options={categoryOptions}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>

            <FormField
              id="prod-price"
              label="Base Price (cents)"
              error={form.formState.errors.basePriceCents?.message}
              required
            >
              <Input id="prod-price" type="number" {...form.register('basePriceCents')} />
            </FormField>

            <FormField
              id="prod-status"
              label="Status"
              error={form.formState.errors.status?.message}
            >
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="prod-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DRAFT">DRAFT</SelectItem>
                      <SelectItem value="ACTIVE">ACTIVE</SelectItem>
                      <SelectItem value="ARCHIVED">ARCHIVED</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>

          <div className="rounded-md border bg-muted/30 p-3 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Default Variant
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField
                id="var-sku"
                label="Variant SKU"
                error={form.formState.errors.defaultVariantSku?.message}
                required
              >
                <Input
                  id="var-sku"
                  placeholder="ENT-EDGE-004-STD"
                  {...form.register('defaultVariantSku')}
                />
              </FormField>
              <FormField
                id="var-name"
                label="Variant Name"
                error={form.formState.errors.defaultVariantName?.message}
                required
              >
                <Input id="var-name" {...form.register('defaultVariantName')} />
              </FormField>
              <FormField
                id="var-stock"
                label="Initial Stock"
                error={form.formState.errors.defaultVariantStock?.message}
              >
                <Input id="var-stock" type="number" {...form.register('defaultVariantStock')} />
              </FormField>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              Create Product
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
