export function sanitizeString(value: string): string {
  return value.replace(/[<>]/g, '').trim();
}

export function sanitizeObject<T>(input: T): T {
  if (typeof input === 'string') {
    return sanitizeString(input) as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeObject(item)) as T;
  }
  if (input && typeof input === 'object' && !(input instanceof Date)) {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      // Strip potentially unsafe operator/path keys starting with $ or containing .
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      output[key] = sanitizeObject(val);
    }
    return output as T;
  }
  return input;
}
