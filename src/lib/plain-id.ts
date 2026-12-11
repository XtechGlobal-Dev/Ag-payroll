/** An id from the address as it is on file: the address may carry it percent-encoded. */
export function plainId(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
