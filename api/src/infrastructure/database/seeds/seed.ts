import 'reflect-metadata';
import * as argon2 from 'argon2';
import { AppDataSource } from '@/infrastructure/database/data-source';
import { PermissionEntity } from '@/modules/auth/entities/permission.entity';
import { RoleEntity } from '@/modules/auth/entities/role.entity';
import { UserEntity } from '@/modules/auth/entities/user.entity';
import { CategoryEntity } from '@/modules/products/entities/category.entity';
import { ProductVariantEntity } from '@/modules/products/entities/product-variant.entity';
import { ProductEntity, ProductStatus } from '@/modules/products/entities/product.entity';

const PERMISSIONS = [
  { code: 'products:read', resource: 'products', action: 'read', description: 'Read products' },
  {
    code: 'products:create',
    resource: 'products',
    action: 'create',
    description: 'Create products',
  },
  {
    code: 'products:update',
    resource: 'products',
    action: 'update',
    description: 'Update products',
  },
  {
    code: 'products:delete',
    resource: 'products',
    action: 'delete',
    description: 'Delete products',
  },
  { code: 'users:read', resource: 'users', action: 'read', description: 'Read users' },
  {
    code: 'users:manage',
    resource: 'users',
    action: 'manage',
    description: 'Manage users and roles',
  },
  { code: 'audit:read', resource: 'audit', action: 'read', description: 'Read audit logs' },
] as const;

const ROLE_PERMISSIONS: Record<string, string[]> = {
  ADMIN: PERMISSIONS.map((p) => p.code),
  MANAGER: ['products:read', 'products:create', 'products:update', 'audit:read'],
  USER: ['products:read'],
};

async function seed(): Promise<void> {
  await AppDataSource.initialize();

  const permRepo = AppDataSource.getRepository(PermissionEntity);
  const roleRepo = AppDataSource.getRepository(RoleEntity);
  const userRepo = AppDataSource.getRepository(UserEntity);
  const categoryRepo = AppDataSource.getRepository(CategoryEntity);
  const productRepo = AppDataSource.getRepository(ProductEntity);
  const variantRepo = AppDataSource.getRepository(ProductVariantEntity);

  const permissionMap = new Map<string, PermissionEntity>();
  for (const item of PERMISSIONS) {
    let perm = await permRepo.findOne({ where: { code: item.code } });
    if (!perm) {
      perm = permRepo.create(item);
      perm = await permRepo.save(perm);
    }
    permissionMap.set(perm.code, perm);
  }

  for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSIONS)) {
    let role = await roleRepo.findOne({
      where: { name: roleName },
      relations: { permissions: true },
    });
    if (!role) {
      role = roleRepo.create({ name: roleName, description: `${roleName} role`, permissions: [] });
    }
    role.permissions = permCodes
      .map((code) => permissionMap.get(code))
      .filter((p): p is PermissionEntity => Boolean(p));
    await roleRepo.save(role);
  }

  const adminRole = await roleRepo.findOneByOrFail({ name: 'ADMIN' });
  let adminUser = await userRepo.findOne({
    where: { email: 'admin@enterprise.local' },
    relations: { roles: true },
  });

  if (!adminUser) {
    const passwordHash = await argon2.hash('Admin@123456', { type: argon2.argon2id });
    adminUser = userRepo.create({
      email: 'admin@enterprise.local',
      passwordHash,
      firstName: 'System',
      lastName: 'Administrator',
      isActive: true,
      roles: [adminRole],
    });
    adminUser = await userRepo.save(adminUser);
  }

  let platformCategory = await categoryRepo.findOne({ where: { slug: 'platform' } });
  if (!platformCategory) {
    platformCategory = await categoryRepo.save(
      categoryRepo.create({
        slug: 'platform',
        name: 'Platform',
        description: 'Core enterprise platform offerings',
      }),
    );
  }

  let infraCategory = await categoryRepo.findOne({ where: { slug: 'infrastructure' } });
  if (!infraCategory) {
    infraCategory = await categoryRepo.save(
      categoryRepo.create({
        slug: 'infrastructure',
        name: 'Infrastructure',
        description: 'Cloud gateways, edge networking, and compute',
        parentId: platformCategory.id,
      }),
    );
  }

  let securityCategory = await categoryRepo.findOne({ where: { slug: 'security' } });
  if (!securityCategory) {
    securityCategory = await categoryRepo.save(
      categoryRepo.create({
        slug: 'security',
        name: 'Security',
        description: 'IAM, zero-trust, and compliance products',
        parentId: platformCategory.id,
      }),
    );
  }

  const existingGateway = await productRepo.findOne({ where: { sku: 'ENT-CLOUD-001' } });
  if (!existingGateway) {
    await productRepo.save(
      productRepo.create({
        sku: 'ENT-CLOUD-001',
        name: 'Enterprise Cloud Gateway',
        description: 'High-throughput API gateway license for multi-region deployments.',
        basePriceCents: 49900,
        currency: 'USD',
        status: ProductStatus.ACTIVE,
        categoryId: infraCategory.id,
        createdById: adminUser.id,
        variants: [
          variantRepo.create({
            sku: 'ENT-CLOUD-001-STD',
            name: 'Standard Cluster (Up to 10k RPS)',
            attributes: { tier: 'standard', regionLimit: 2 },
            priceCents: 49900,
            stockQuantity: 100,
            isDefault: true,
          }),
          variantRepo.create({
            sku: 'ENT-CLOUD-001-ENT',
            name: 'Enterprise Global (Unlimited RPS)',
            attributes: { tier: 'enterprise', regionLimit: 10 },
            priceCents: 149900,
            stockQuantity: 25,
            isDefault: false,
          }),
        ],
      }),
    );
  }

  const existingIam = await productRepo.findOne({ where: { sku: 'ENT-SEC-002' } });
  if (!existingIam) {
    await productRepo.save(
      productRepo.create({
        sku: 'ENT-SEC-002',
        name: 'Zero-Trust IAM Suite',
        description: 'Enterprise identity, SSO, and fine-grained RBAC suite.',
        basePriceCents: 29900,
        currency: 'USD',
        status: ProductStatus.ACTIVE,
        categoryId: securityCategory.id,
        createdById: adminUser.id,
        variants: [
          variantRepo.create({
            sku: 'ENT-SEC-002-TEAM',
            name: 'Team Edition (Up to 500 seats)',
            attributes: { tier: 'team', maxSeats: 500 },
            priceCents: 29900,
            stockQuantity: 250,
            isDefault: true,
          }),
        ],
      }),
    );
  }

  await AppDataSource.destroy();
}

seed().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
