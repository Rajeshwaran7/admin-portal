import type { Request, Response } from 'express';
import { BaseController } from '@/core/abstractions/base.controller';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type { CreateUserDto, UpdateUserDto, UserQueryDto } from './dto/user.dto';
import type { IUserService } from './user.interface';

export class UserController extends BaseController {
  constructor(private readonly userService: IUserService) {
    super();
  }

  async list(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as UserQueryDto;
    const result = await this.userService.list(query);
    this.ok(res, result.items, undefined, result.meta);
  }

  async listRoles(_req: Request, res: Response): Promise<void> {
    const roles = await this.userService.listRoles();
    this.ok(res, roles);
  }

  async getById(req: Request, res: Response): Promise<void> {
    const id = Number(req.params.id);
    const user = await this.userService.getById(id);
    this.ok(res, user);
  }

  async create(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const created = await this.userService.create(req.body as CreateUserDto, req.user.id);
    this.created(res, created, 'User created successfully');
  }

  async update(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const id = Number(req.params.id);
    const updated = await this.userService.update(id, req.body as UpdateUserDto, req.user.id);
    this.ok(res, updated, 'User updated successfully');
  }

  async delete(req: Request, res: Response): Promise<void> {
    if (!req.user) throw new UnauthorizedError();
    const id = Number(req.params.id);
    await this.userService.delete(id, req.user.id);
    this.ok(res, null, 'User deleted successfully');
  }
}
