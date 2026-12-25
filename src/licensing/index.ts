export class AppError extends Error {}
export function requireLicense(
  read: () => { license?: { isActive?: boolean } },
) {
  let active: boolean;
  try {
    active = read().license?.isActive === true;
  } catch {
    throw new AppError("LICENSE_UNAVAILABLE");
  }
  if (!active) throw new AppError("LICENSE_REQUIRED");
}
