export type JsonObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (isPlainObject(value)) {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function matchesType(value: unknown, expected: string): boolean {
  if (expected === 'null') return value === null;
  if (expected === 'array') return Array.isArray(value);
  if (expected === 'object') return isPlainObject(value);
  if (expected === 'string') return typeof value === 'string';
  if (expected === 'boolean') return typeof value === 'boolean';
  if (expected === 'integer') return typeof value === 'number' && Number.isInteger(value);
  if (expected === 'number') return typeof value === 'number' && Number.isFinite(value);
  return false;
}

function resolveRef(ref: string, root: JsonObject): JsonObject | null {
  if (!ref.startsWith('#/')) return null;
  const segments = ref.slice(2).split('/').map(s => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cursor: unknown = root;
  for (const seg of segments) {
    if (!isPlainObject(cursor) || !(seg in cursor)) return null;
    cursor = cursor[seg];
  }
  return isPlainObject(cursor) ? cursor : null;
}

/** Validate an arbitrary JSON instance against a JSON Schema Draft 2020-12 schema object. */
export function validateAgainstJsonSchema(instance: unknown, rootSchema: JsonObject): string[] {
  const errors: string[] = [];

  function check(value: unknown, schema: JsonObject, path: string): boolean {
    const startErrors = errors.length;

    if (typeof schema.$ref === 'string') {
      const target = resolveRef(schema.$ref, rootSchema);
      if (!target) {
        errors.push(`${path}: unresolved schema $ref "${schema.$ref}"`);
        return false;
      }
      check(value, target, path);
    }

    if (schema.type !== undefined) {
      const allowed = Array.isArray(schema.type) ? schema.type as string[] : [String(schema.type)];
      if (!allowed.some(t => matchesType(value, t))) {
        errors.push(`${path}: expected type ${allowed.join(' | ')}`);
        return false;
      }
    }

    if ('const' in schema && stableStringify(value) !== stableStringify(schema.const)) {
      errors.push(`${path}: expected constant ${JSON.stringify(schema.const)}`);
    }

    if (Array.isArray(schema.enum)) {
      const serialized = stableStringify(value);
      if (!schema.enum.some(opt => stableStringify(opt) === serialized)) {
        errors.push(`${path}: expected one of ${schema.enum.map(v => JSON.stringify(v)).join(', ')}`);
      }
    }

    if (typeof value === 'string') {
      if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
        errors.push(`${path}: string shorter than minLength ${schema.minLength}`);
      }
      if (typeof schema.pattern === 'string') {
        const re = new RegExp(schema.pattern);
        if (!re.test(value)) errors.push(`${path}: string does not match pattern ${schema.pattern}`);
      }
    }

    if (typeof value === 'number') {
      if (typeof schema.minimum === 'number' && value < schema.minimum) {
        errors.push(`${path}: number ${value} below minimum ${schema.minimum}`);
      }
    }

    if (Array.isArray(value)) {
      if (typeof schema.minItems === 'number' && value.length < schema.minItems) {
        errors.push(`${path}: array shorter than minItems ${schema.minItems}`);
      }
      if (isPlainObject(schema.items)) {
        value.forEach((item, idx) => { check(item, schema.items as JsonObject, `${path}[${idx}]`); });
      }
      if (schema.uniqueItems === true) {
        const seen = new Set<string>();
        value.forEach((item, idx) => {
          const key = stableStringify(item);
          if (seen.has(key)) errors.push(`${path}[${idx}]: duplicate item violates uniqueItems`);
          seen.add(key);
        });
      }
    }

    if (isPlainObject(value)) {
      if (Array.isArray(schema.required)) {
        for (const reqKey of schema.required as string[]) {
          if (!(reqKey in value)) errors.push(`${path}: missing required property "${reqKey}"`);
        }
      }
      const props = isPlainObject(schema.properties) ? schema.properties as Record<string, JsonObject> : null;
      const propNamesSchema = isPlainObject(schema.propertyNames) ? schema.propertyNames as JsonObject : null;
      const addl = schema.additionalProperties;

      for (const [k, v] of Object.entries(value)) {
        if (propNamesSchema) check(k, propNamesSchema, `${path}.${k}(key)`);
        if (props && Object.hasOwn(props, k)) {
          check(v, props[k], `${path}.${k}`);
        } else if (addl === false) {
          errors.push(`${path}.${k}: additional property not allowed`);
        } else if (isPlainObject(addl)) {
          check(v, addl, `${path}.${k}`);
        }
      }
    }

    if (isPlainObject(schema.not)) {
      const subErrors: string[] = [];
      const saved = errors.length;
      check(value, schema.not, path);
      if (errors.length === saved) {
        subErrors.push(`${path}: value matched forbidden "not" subschema`);
      } else {
        errors.length = saved;
      }
      errors.push(...subErrors);
    }

    if (Array.isArray(schema.allOf)) {
      for (const branch of schema.allOf as JsonObject[]) check(value, branch, path);
    }

    if (Array.isArray(schema.anyOf)) {
      const saved = errors.length;
      let matched = false;
      const branchErrors: string[] = [];
      for (const branch of schema.anyOf as JsonObject[]) {
        const before = errors.length;
        if (check(value, branch, path)) {
          matched = true;
          errors.length = saved;
          break;
        }
        branchErrors.push(...errors.slice(before));
        errors.length = saved;
      }
      if (!matched) errors.push(`${path}: did not match anyOf (${branchErrors[0] ?? 'no branch matched'})`);
    }

    if (Array.isArray(schema.oneOf)) {
      const saved = errors.length;
      let matchCount = 0;
      const branchErrors: string[] = [];
      for (const branch of schema.oneOf as JsonObject[]) {
        const before = errors.length;
        if (check(value, branch, path)) matchCount += 1;
        else branchErrors.push(...errors.slice(before));
        errors.length = saved;
      }
      if (matchCount !== 1) {
        errors.push(`${path}: matched ${matchCount} oneOf branches (expected 1; ${branchErrors[0] ?? 'ambiguous'})`);
      }
    }

    if (isPlainObject(schema.if)) {
      const saved = errors.length;
      const condOk = check(value, schema.if, path);
      errors.length = saved;
      if (condOk && isPlainObject(schema.then)) check(value, schema.then, path);
      else if (!condOk && isPlainObject(schema.else)) check(value, schema.else, path);
    }

    return errors.length === startErrors;
  }

  check(instance, rootSchema, '$');
  return errors;
}

/** Keywords that validateAgainstJsonSchema enforces. */
const ASSERTION_KEYWORDS = new Set([
  '$ref', 'type', 'const', 'enum', 'minLength', 'pattern', 'minimum', 'items', 'minItems', 'uniqueItems', 'required',
  'properties', 'propertyNames', 'additionalProperties', 'not', 'allOf', 'anyOf', 'oneOf', 'if', 'then', 'else',
]);
/** Keywords that describe a schema without constraining instances. */
const ANNOTATION_KEYWORDS = new Set(['$schema', '$id', '$defs', '$comment', 'title', 'description', 'default', 'examples', 'deprecated', 'readOnly', 'writeOnly', 'format']);
const SUBSCHEMA_KEYWORDS = ['items', 'not', 'if', 'then', 'else', 'additionalProperties', 'propertyNames'];
const SUBSCHEMA_LIST_KEYWORDS = ['allOf', 'anyOf', 'oneOf'];
const SUBSCHEMA_MAP_KEYWORDS = ['properties', '$defs'];

/**
 * List keywords in a schema that validateAgainstJsonSchema would silently ignore, such as
 * maxLength or maxItems. A schema that uses one needs the validator extended first.
 * `format` counts as an annotation, as Draft 2020-12 specifies by default.
 */
export function unsupportedSchemaKeywords(schema: unknown): string[] {
  const issues: string[] = [];
  function walk(node: unknown, at: string) {
    if (!isPlainObject(node)) return;
    for (const key of Object.keys(node)) {
      if (!ASSERTION_KEYWORDS.has(key) && !ANNOTATION_KEYWORDS.has(key)) issues.push(`${at}: keyword "${key}" is not enforced by the built-in validator`);
    }
    for (const key of SUBSCHEMA_KEYWORDS) walk(node[key], `${at}.${key}`);
    for (const key of SUBSCHEMA_LIST_KEYWORDS) {
      if (Array.isArray(node[key])) (node[key] as unknown[]).forEach((branch, i) => walk(branch, `${at}.${key}[${i}]`));
    }
    for (const key of SUBSCHEMA_MAP_KEYWORDS) {
      if (isPlainObject(node[key])) for (const [name, sub] of Object.entries(node[key])) walk(sub, `${at}.${key}.${name}`);
    }
  }
  walk(schema, '$');
  return issues;
}

/** Verify basic Draft 2020-12 structural integrity of a schema document itself. */
export function validateMetaSchemaShape(schema: unknown): string[] {
  const issues: string[] = [];
  if (!isPlainObject(schema)) return ['Schema root must be a JSON object.'];
  if (schema.$schema !== 'https://json-schema.org/draft/2020-12/schema') {
    issues.push(`Expected Draft 2020-12 $schema URI, found "${String(schema.$schema ?? '')}".`);
  }
  const defs = isPlainObject(schema.$defs) ? schema.$defs : {};
  function walkRefs(node: unknown, at: string) {
    if (Array.isArray(node)) { node.forEach((n, i) => walkRefs(n, `${at}[${i}]`)); return; }
    if (!isPlainObject(node)) return;
    if (typeof node.$ref === 'string') {
      if (!node.$ref.startsWith('#/$defs/') || !(node.$ref.slice('#/$defs/'.length) in defs)) {
        issues.push(`${at}: unresolved $ref "${node.$ref}"`);
      }
    }
    if (typeof node.pattern === 'string') {
      try { new RegExp(node.pattern); }
      catch { issues.push(`${at}: invalid regex pattern "${node.pattern}"`); }
    }
    for (const [k, v] of Object.entries(node)) walkRefs(v, `${at}.${k}`);
  }
  walkRefs(schema, '$');
  issues.push(...unsupportedSchemaKeywords(schema));
  return issues;
}
