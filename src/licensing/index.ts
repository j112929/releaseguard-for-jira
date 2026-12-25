export class AppError extends Error {}
export function requireLicense(
  read: () => { license?: { active?: boolean; isActive?: boolean } },
) {
  let active: boolean;
  try {
    const license = read().license;
    // Accept legacy contexts only when the current flag is absent.
    // Conflicting or malformed flags must never grant access.
    active =
      license?.active === undefined
        ? license?.isActive === true
        : license.active === true &&
          (license.isActive === undefined || license.isActive === true);
  } catch {
    throw new AppError("LICENSE_UNAVAILABLE");
  }
  if (!active) throw new AppError("LICENSE_REQUIRED");
}
