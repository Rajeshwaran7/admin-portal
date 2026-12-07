import { PrismaClient, ProductStatus } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const PERMISSIONS = [
  { code: 'products:read', resource: 'products', action: 'read', description: 'Read products' },
  { code: 'products:create', resource: 'products', action: 'create', description: 'Create products' },
  { code: 'products:update', resource: 'products', action: 'update', description: 'Update products' },
  { code: 'products:delete', resource: 'products', action: 'delete', description: 'Delete products' },
  { code: 'users:read', resource: 'users', action: 'read', description: 'Read users' },
  { code: 'users:manage', resource: 'users', action: 'manage', description: 'Manage users and roles' },
  { code: 'audit:read', resource: 'audit', action: 'read', description: 'Read audit logs' },
] as const;

const ROLE_PERMISSIONS: Record<string, string[]> = {
  ADMIN: PERMISSIONS.map((p) => p.code),
  MANAGER: ['products:read', 'products:create', 'products:update', 'audit:read'],
  USER: ['products:read'],
};

async function main(): Promise<void> {
  // Upsert permissions
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { description: perm.description },
      create: perm,
    });
  }

  const allPermissions = await prisma.permission.findMany();
  const permissionByCode = new Map(allPermissions.map((p) => [p.code, p.id]));

  // Upsert roles and link permissions
  for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: {
        name: roleName,
        description: `${roleName} role`,
      },
    });

    for (const code of permCodes) {
      const permissionId = permissionByCode.get(code);
      if (!permissionId) continue;

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId,
        },
      });
    }
  }

  // Upsert default admin user (change password immediately outside local dev)
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });
  const adminPasswordHash = await argon2.hash('Admin@123456', { type: argon2.argon2id });

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@enterprise.local' },
    update: {},
    create: {
      email: 'admin@enterprise.local',
      passwordHash: adminPasswordHash,
      firstName: 'System',
      lastName: 'Administrator',
      isActive: true,
    },
  });

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: adminUser.id,
        roleId: adminRole.id,
      },
    },
    update: {},
    create: {
      userId: adminUser.id,
      roleId: adminRole.id,
    },
  });

  // Seed sample products
  const sampleProducts = [
    {
      sku: 'ENT-CLOUD-001',
      name: 'Enterprise Cloud Gateway',
      description: 'High-throughput API gateway license for multi-region deployments.',
      priceCents: 49900,
      currency: 'USD',
      stockQuantity: 100,
      category: 'Infrastructure',
      status: ProductStatus.ACTIVE,
      createdById: adminUser.id,
    },
    {
      sku: 'ENT-SEC-002',
      name: 'Zero-Trust IAM Suite',
      description: 'Enterprise identity, SSO, and fine-grained RBAC suite.',
      priceCents: 29900,
      currency: 'USD',
      stockQuantity: 250,
      category: 'Security',
      status: ProductStatus.ACTIVE,
      createdById: adminUser.id,
    },
  ];

  for (const product of sampleProducts) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      update: {},
      create: product,
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
