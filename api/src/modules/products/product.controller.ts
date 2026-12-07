import type { Request, Response } from 'express';
import { BaseController } from '@/core/abstractions/base.controller';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type {
  CreateProductDto,
  CreateProductVariantDto,
  ProductQueryDto,
  UpdateProductDto,
  UpdateProductVariantDto,
} from './dto/product.dto';
import type { IProductService } from './product.interface';

export class ProductController extends BaseController {
  constructor(private readonly productService: IProductService) {
    super();
  }

  async listCategories(_req: Request, res: Response): Promise<void> {
    const categories = await this.productService.listCategories();
    this.ok(res, categories);
  }

  async create(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const product = await this.productService.create(req.body as CreateProductDto, req.user.id);
    this.created(res, product, 'Product created successfully');
  }

  async list(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as ProductQueryDto;
    const result = await this.productService.list(query);
    this.ok(res, result.items, undefined, result.meta);
  }

  async getById(req: Request, res: Response): Promise<void> {
    const id = Number(req.params.id);
    const product = await this.productService.getById(id);
    this.ok(res, product);
  }

  async update(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const id = Number(req.params.id);
    const product = await this.productService.update(id, req.body as UpdateProductDto, req.user.id);
    this.ok(res, product, 'Product updated successfully');
  }

  async delete(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const id = Number(req.params.id);
    await this.productService.delete(id, req.user.id);
    this.ok(res, null, 'Product deleted successfully');
  }

  async addVariant(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const productId = Number(req.params.id);
    const variant = await this.productService.addVariant(
      productId,
      req.body as CreateProductVariantDto,
      req.user.id,
    );
    this.created(res, variant, 'Product variant added successfully');
  }

  async updateVariant(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const productId = Number(req.params.id);
    const variantId = Number(req.params.variantId);
    const variant = await this.productService.updateVariant(
      productId,
      variantId,
      req.body as UpdateProductVariantDto,
      req.user.id,
    );
    this.ok(res, variant, 'Product variant updated successfully');
  }

  async deleteVariant(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const productId = Number(req.params.id);
    const variantId = Number(req.params.variantId);
    await this.productService.deleteVariant(productId, variantId, req.user.id);
    this.ok(res, null, 'Product variant deleted successfully');
  }
}
