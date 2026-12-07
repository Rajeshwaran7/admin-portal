import type { Request, Response } from 'express';
import { BaseController } from '@/core/abstractions/base.controller';
import { Autobind } from '@/core/decorators/autobind.decorator';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type { ProductService } from './product.service';
import type { CreateProductInput, ProductQueryInput, UpdateProductInput } from './product.types';

export class ProductController extends BaseController {
  constructor(private readonly productService: ProductService) {
    super();
  }

  @Autobind
  async create(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const product = await this.productService.create(req.body as CreateProductInput, req.user.id);
    this.created(res, product, 'Product created successfully');
  }

  @Autobind
  async list(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as ProductQueryInput;
    const result = await this.productService.list(query);
    this.ok(res, result.items, undefined, result.meta);
  }

  @Autobind
  async getById(req: Request, res: Response): Promise<void> {
    const id = req.params.id!;
    const product = await this.productService.getById(id);
    this.ok(res, product);
  }

  @Autobind
  async update(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const id = req.params.id!;
    const product = await this.productService.update(
      id,
      req.body as UpdateProductInput,
      req.user.id,
    );
    this.ok(res, product, 'Product updated successfully');
  }

  @Autobind
  async delete(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const id = req.params.id!;
    await this.productService.delete(id, req.user.id);
    this.ok(res, null, 'Product deleted successfully');
  }
}
