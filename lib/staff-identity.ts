export const staffUsernamePattern = "[a-zA-Z0-9][a-zA-Z0-9._]{2,29}";

export function normalizeStaffUsername(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = value.trim();
  return new RegExp("^" + staffUsernamePattern + "$").test(name) ? name.toLowerCase() : undefined;
}

export function staffAccountEmail(username: string) {
  return "staff-" + username.replaceAll(".", "-") + "@restroqr.invalid";
}
