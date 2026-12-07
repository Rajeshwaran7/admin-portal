import { Argon2PasswordHasher, type IPasswordHasher } from '@/core/security/password-hasher';
import {
  SessionRevocationService,
  type ISessionRevocationService,
} from '@/core/security/session-revocation.service';
import { JwtTokenService, type ITokenService } from '@/core/security/token-service';
import { CacheFactory } from '@/infrastructure/cache/cache.factory';
import type { ICacheService } from '@/infrastructure/cache/cache.interface';
import { AppDataSource, checkDatabaseHealth } from '@/infrastructure/database/data-source';
import { TypeOrmUnitOfWork, type IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import { QueueFactory } from '@/infrastructure/queue/queue.factory';
import type { IJobQueue } from '@/infrastructure/queue/queue.interface';
import { handleProductAuditSyncJob } from '@/jobs/handlers/product-audit.job';
import { AuthController } from '@/modules/auth/auth.controller';
import type { IAuthRepository, IAuthService } from '@/modules/auth/auth.interface';
import { AuthRepository } from '@/modules/auth/auth.repository';
import { AuthService } from '@/modules/auth/auth.service';
import { HealthController } from '@/modules/health/health.controller';
import { ProductController } from '@/modules/products/product.controller';
import type { IProductRepository, IProductService } from '@/modules/products/product.interface';
import { ProductRepository } from '@/modules/products/product.repository';
import { PRODUCT_SYNC_JOB, ProductService } from '@/modules/products/product.service';
import { UserController } from '@/modules/users/user.controller';
import type { IUserRepository, IUserService } from '@/modules/users/user.interface';
import { UserRepository } from '@/modules/users/user.repository';
import { UserService } from '@/modules/users/user.service';

export interface AppContainer {
  cacheService: ICacheService;
  jobQueue: IJobQueue;
  tokenService: ITokenService;
  sessionRevocationService: ISessionRevocationService;
  passwordHasher: IPasswordHasher;
  unitOfWork: IUnitOfWork;
  authRepository: IAuthRepository;
  productRepository: IProductRepository;
  userRepository: IUserRepository;
  authService: IAuthService;
  productService: IProductService;
  userService: IUserService;
  authController: AuthController;
  productController: ProductController;
  userController: UserController;
  healthController: HealthController;
  dispose: () => Promise<void>;
}

export interface ContainerOverrides {
  cacheService?: ICacheService;
  jobQueue?: IJobQueue;
  tokenService?: ITokenService;
  sessionRevocationService?: ISessionRevocationService;
  passwordHasher?: IPasswordHasher;
  unitOfWork?: IUnitOfWork;
  authRepository?: IAuthRepository;
  productRepository?: IProductRepository;
  userRepository?: IUserRepository;
  dbHealthCheck?: () => Promise<boolean>;
}

/**
 * Composition root assembling application dependencies using Dependency Injection.
 * Accepts optional overrides for deterministic integration and E2E testing.
 */
export function createContainer(overrides: ContainerOverrides = {}): AppContainer {
  const cacheService = overrides.cacheService ?? CacheFactory.create();
  const jobQueue = overrides.jobQueue ?? QueueFactory.create();
  const tokenService = overrides.tokenService ?? new JwtTokenService();
  const passwordHasher = overrides.passwordHasher ?? new Argon2PasswordHasher();
  const unitOfWork = overrides.unitOfWork ?? new TypeOrmUnitOfWork(AppDataSource);

  const authRepository = overrides.authRepository ?? new AuthRepository(AppDataSource);
  const productRepository = overrides.productRepository ?? new ProductRepository(AppDataSource);
  const userRepository = overrides.userRepository ?? new UserRepository(AppDataSource);

  const sessionRevocationService =
    overrides.sessionRevocationService ??
    new SessionRevocationService(cacheService, async (userId) => {
      if (typeof authRepository.findUserByIdWithAccess !== 'function') {
        return undefined;
      }
      const user = await authRepository.findUserByIdWithAccess(userId);
      if (!user) return null;
      return {
        isActive: user.isActive,
        deleted: user.deletedAt !== null,
        tokenVersion: user.tokenVersion ?? 1,
      };
    });

  jobQueue.registerHandler(PRODUCT_SYNC_JOB, handleProductAuditSyncJob);

  const authService: IAuthService = new AuthService(
    authRepository,
    passwordHasher,
    tokenService,
    unitOfWork,
    sessionRevocationService,
  );
  const productService: IProductService = new ProductService(
    productRepository,
    unitOfWork,
    cacheService,
    jobQueue,
  );
  const userService: IUserService = new UserService(
    userRepository,
    passwordHasher,
    unitOfWork,
    sessionRevocationService,
  );

  const authController = new AuthController(authService, sessionRevocationService, tokenService);
  const productController = new ProductController(productService);
  const userController = new UserController(userService);
  const healthController = new HealthController(
    cacheService,
    overrides.dbHealthCheck ?? checkDatabaseHealth,
  );

  return {
    cacheService,
    jobQueue,
    tokenService,
    sessionRevocationService,
    passwordHasher,
    unitOfWork,
    authRepository,
    productRepository,
    userRepository,
    authService,
    productService,
    userService,
    authController,
    productController,
    userController,
    healthController,
    dispose: async () => {
      await sessionRevocationService.dispose();
      await jobQueue.close();
      await cacheService.disconnect();
    },
  };
}
