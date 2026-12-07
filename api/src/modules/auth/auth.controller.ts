import type { Request, Response } from 'express';
import { BaseController } from '@/core/abstractions/base.controller';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type { IAuthService } from './auth.interface';
import type {
  ChangePasswordRequestDto,
  LoginRequestDto,
  LogoutRequestDto,
  RefreshTokenRequestDto,
  RegisterRequestDto,
} from './dto/auth.dto';

export class AuthController extends BaseController {
  constructor(private readonly authService: IAuthService) {
    super();
  }

  private getRequestMetadata(req: Request): { ipAddress?: string; userAgent?: string } {
    return {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    };
  }

  async register(req: Request, res: Response): Promise<void> {
    const result = await this.authService.register(
      req.body as RegisterRequestDto,
      this.getRequestMetadata(req),
    );
    this.created(res, result, 'User registered successfully');
  }

  async login(req: Request, res: Response): Promise<void> {
    const result = await this.authService.login(
      req.body as LoginRequestDto,
      this.getRequestMetadata(req),
    );
    this.ok(res, result, 'Authenticated successfully');
  }

  async refresh(req: Request, res: Response): Promise<void> {
    const result = await this.authService.refreshTokens(
      req.body as RefreshTokenRequestDto,
      this.getRequestMetadata(req),
    );
    this.ok(res, result, 'Tokens refreshed successfully');
  }

  async logout(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    await this.authService.logout(req.user.id, req.body as LogoutRequestDto);
    this.ok(res, null, 'Logged out successfully');
  }

  async me(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const profile = await this.authService.getProfile(req.user.id);
    this.ok(res, profile);
  }

  async changePassword(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    await this.authService.changePassword(req.user.id, req.body as ChangePasswordRequestDto);
    this.ok(res, null, 'Password updated and active sessions revoked');
  }
}
