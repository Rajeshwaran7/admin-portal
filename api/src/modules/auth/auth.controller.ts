import type { Request, Response } from 'express';
import { BaseController } from '@/core/abstractions/base.controller';
import { Autobind } from '@/core/decorators/autobind.decorator';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type { AuthService } from './auth.service';
import type {
  ChangePasswordInput,
  LoginInput,
  LogoutInput,
  RefreshInput,
  RegisterInput,
} from './auth.types';

export class AuthController extends BaseController {
  constructor(private readonly authService: AuthService) {
    super();
  }

  private getRequestMetadata(req: Request): { ipAddress?: string; userAgent?: string } {
    return {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    };
  }

  @Autobind
  async register(req: Request, res: Response): Promise<void> {
    const result = await this.authService.register(
      req.body as RegisterInput,
      this.getRequestMetadata(req),
    );
    this.created(res, result, 'User registered successfully');
  }

  @Autobind
  async login(req: Request, res: Response): Promise<void> {
    const result = await this.authService.login(
      req.body as LoginInput,
      this.getRequestMetadata(req),
    );
    this.ok(res, result, 'Authenticated successfully');
  }

  @Autobind
  async refresh(req: Request, res: Response): Promise<void> {
    const result = await this.authService.refreshTokens(
      req.body as RefreshInput,
      this.getRequestMetadata(req),
    );
    this.ok(res, result, 'Tokens refreshed successfully');
  }

  @Autobind
  async logout(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    await this.authService.logout(req.user.id, req.body as LogoutInput);
    this.ok(res, null, 'Logged out successfully');
  }

  @Autobind
  async me(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const profile = await this.authService.getProfile(req.user.id);
    this.ok(res, profile);
  }

  @Autobind
  async changePassword(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    await this.authService.changePassword(req.user.id, req.body as ChangePasswordInput);
    this.ok(res, null, 'Password updated and active sessions revoked');
  }
}
