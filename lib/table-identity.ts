export function normalizeTableId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const id = value.trim().toLowerCase().replace(/ +/g, "-");
  return /^[a-z0-9-]{1,20}$/.test(id) ? id : undefined;
}
