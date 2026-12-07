export interface AccessSubject {
  roles: readonly string[];
  permissions: readonly string[];
}

export interface AccessPolicy {
  roles?: readonly string[];
  permissions?: readonly string[];
  requireAllPermissions?: boolean;
}

export function hasRole(subject: AccessSubject | null | undefined, role: string): boolean {
  return Boolean(subject?.roles.includes(role));
}

export function hasAnyRole(
  subject: AccessSubject | null | undefined,
  roles: readonly string[],
): boolean {
  if (!subject || roles.length === 0) return true;
  return roles.some((role) => subject.roles.includes(role));
}

export function hasAllPermissions(
  subject: AccessSubject | null | undefined,
  permissions: readonly string[],
): boolean {
  if (!subject) return false;
  if (permissions.length === 0) return true;
  const held = new Set(subject.permissions);
  return permissions.every((perm) => held.has(perm));
}

export function hasAnyPermission(
  subject: AccessSubject | null | undefined,
  permissions: readonly string[],
): boolean {
  if (!subject) return false;
  if (permissions.length === 0) return true;
  const held = new Set(subject.permissions);
  return permissions.some((perm) => held.has(perm));
}

export function evaluateAccess(
  subject: AccessSubject | null | undefined,
  policy?: AccessPolicy,
): boolean {
  if (!policy) return true;
  if (!subject) return false;

  if (policy.roles && policy.roles.length > 0 && !hasAnyRole(subject, policy.roles)) {
    return false;
  }

  if (policy.permissions && policy.permissions.length > 0) {
    return policy.requireAllPermissions === false
      ? hasAnyPermission(subject, policy.permissions)
      : hasAllPermissions(subject, policy.permissions);
  }

  return true;
}
