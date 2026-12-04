export interface OwnerConfig {
  email?: string;
  sub?: string;
}
export interface Identity {
  email?: null | string;
  emailVerified?: boolean | null;
  sub?: null | string;
}

/**
 * Owner allowlist (SPEC 5.1). With OWNER_VERCEL_USER_ID set, only that `sub` is
 * valid. Without it, the verified e-mail equal to OWNER_EMAIL is valid. With
 * neither of the two, nobody gets in.
 */
export function isOwner(identity: Identity, owner: OwnerConfig): boolean {
  if (owner.sub) return identity.sub === owner.sub;

  if (owner.email) {
    return !!identity.emailVerified && identity.email?.toLowerCase() === owner.email.toLowerCase();
  }

  return false;
}
