import type { Request, Response } from 'express';
import { BaseController } from '@/core/abstractions/base.controller';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type { ISessionRevocationService } from '@/core/security/session-revocation.service';
import type { ITokenService } from '@/core/security/token-service';
import type { IAuthService } from './auth.interface';
import type {
  ChangePasswordRequestDto,
  LoginRequestDto,
  LogoutRequestDto,
  RefreshTokenRequestDto,
  RegisterRequestDto,
} from './dto/auth.dto';

export class AuthController extends BaseController {
  constructor(
    private readonly authService: IAuthService,
    private readonly sessionRevocationService?: ISessionRevocationService,
    private readonly tokenService?: ITokenService,
  ) {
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

  async streamTicket(req: Request, res: Response): Promise<void> {
    if (!req.user || !this.sessionRevocationService) {
      throw new UnauthorizedError();
    }
    const ticket = await this.sessionRevocationService.issueStreamTicket(req.user.id);
    this.ok(res, { ticket });
  }

  async events(req: Request, res: Response): Promise<void> {
    if (!this.sessionRevocationService) {
      throw new UnauthorizedError('Realtime event stream is unavailable');
    }

    let userId: number | null = null;
    const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
    if (ticket) {
      userId = await this.sessionRevocationService.consumeStreamTicket(ticket);
    } else if (this.tokenService) {
      const authHeader = req.header('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        const token = authHeader.slice('Bearer '.length).trim();
        if (token) {
          const payload = this.tokenService.verifyAccessToken(token);
          const authorized = await this.sessionRevocationService.isTokenAuthorized(
            payload.sub,
            payload.tv ?? 1,
          );
          if (authorized) {
            userId = payload.sub;
          }
        }
      }
    }

    if (userId === null) {
      throw new UnauthorizedError('Invalid or expired event stream ticket');
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const active = await this.sessionRevocationService.isUserActive(userId);
    if (!active) {
      res.write(
        `data: ${JSON.stringify({
          type: 'SESSION_REVOKED',
          payload: { userId, reason: 'USER_DEACTIVATED' },
          timestamp: new Date().toISOString(),
        })}\n\n`,
      );
      res.end();
      return;
    }

    res.write(': connected\n\n');

    let cleanedUp = false;
    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 25_000);
    heartbeat.unref();

    let unsubscribe = (): void => {};
    const cleanup = (): void => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearInterval(heartbeat);
      unsubscribe();
    };

    unsubscribe = this.sessionRevocationService.subscribeUserStream(userId, (event) => {
      if (res.writableEnded) {
        cleanup();
        return;
      }
      res.write(`data: ${JSON.stringify(event)}\n\n`);
      if (event.type === 'SESSION_REVOKED') {
        cleanup();
        res.end();
      }
    });

    req.on('close', cleanup);
  }
}
