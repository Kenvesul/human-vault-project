/** The normalised URL when it is a plain HTTP(S) link without embedded credentials, otherwise null. */
export function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function safeUrl(value: string): boolean {
  return safeHttpUrl(value) !== null;
}

export type RecordValue = Record<string, unknown>;
export function isPlainRecord(value: unknown): value is RecordValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value))
  );
}

/** Keep structural checks local to one validation and report the original JSON paths. */
export function createFieldChecks(error: (path: string, message: string) => void) {
  const object = (value: unknown, path: string): value is RecordValue => {
    if (!isPlainRecord(value)) {
      error(path, 'Expected an object.');
      return false;
    }
    return true;
  };
  const string = (value: unknown, path: string, required = false): value is string => {
    if (typeof value !== 'string' || (required && !value.trim())) {
      error(path, required ? 'Expected a nonempty string.' : 'Expected a string.');
      return false;
    }
    return true;
  };
  const number = (value: unknown, path: string, minimum = 0, integer = true) => {
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      (integer && !Number.isSafeInteger(value)) ||
      value < minimum
    )
      error(path, `Expected a finite ${integer ? 'safe integer' : 'number'} at least ${minimum}.`);
  };
  const bool = (value: unknown, path: string) => {
    if (typeof value !== 'boolean') error(path, 'Expected a boolean.');
  };
  const enumeration = (value: unknown, options: readonly string[], path: string) => {
    if (typeof value !== 'string' || !options.includes(value)) error(path, `Expected one of: ${options.join(', ')}.`);
  };
  const array = (value: unknown, path: string, visit: (item: unknown, path: string) => void) => {
    if (!Array.isArray(value)) {
      error(path, 'Expected an array.');
      return;
    }
    value.forEach((item, index) => visit(item, `${path}[${index}]`));
  };
  const strings = (value: unknown, path: string) =>
    array(value, path, (item, at) => {
      string(item, at, true);
    });
  const date = (value: unknown, path: string) => {
    if (
      string(value, path, true) &&
      (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
        !Number.isFinite(Date.parse(value)))
    )
      error(path, 'Expected an ISO 8601 timestamp with a time zone.');
  };
  const url = (value: unknown, path: string) => {
    if (string(value, path) && value && !safeUrl(value))
      error(path, 'Use an HTTP or HTTPS URL without embedded credentials.');
  };
  return { object, string, number, bool, enumeration, array, strings, date, url };
}
