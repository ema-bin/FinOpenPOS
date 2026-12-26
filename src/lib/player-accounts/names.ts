export function normalizePersonName(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function namesCompatible(
  leftFirst: string | null | undefined,
  leftLast: string | null | undefined,
  rightFirst: string | null | undefined,
  rightLast: string | null | undefined
): boolean {
  const left = `${normalizePersonName(leftFirst)} ${normalizePersonName(leftLast)}`.trim();
  const right = `${normalizePersonName(rightFirst)} ${normalizePersonName(rightLast)}`.trim();
  if (!left || !right) return false;
  if (left === right) return true;
  const leftParts = new Set(left.split(" "));
  const rightParts = new Set(right.split(" "));
  const overlap = Array.from(leftParts).filter((part) => rightParts.has(part));
  return overlap.length >= 2 || (overlap.length === 1 && (leftParts.size === 1 || rightParts.size === 1));
}
