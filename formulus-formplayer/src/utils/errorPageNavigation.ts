/**
 * Map AJV / custom-validator instance paths to SwipeLayout page indices.
 */

import {
  findUISchema,
  isControl,
  isObjectArrayWithNesting,
  Resolve,
  toDataPathSegments,
  type ControlElement,
  type JsonSchema7,
  type UISchemaElement,
} from '@jsonforms/core';
import type { BlockingValidationError } from './validationNavigation';
import {
  getValidationErrorTarget,
  instancePathForAjvError,
} from './validationNavigation';
import { resolveFieldLabel } from './controlDisplayText';

function escapeRegex(segment: string): string {
  return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function decodePointerSegment(segment: string): string {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}

/** `#/properties/a/items/properties/b` → regex matching `/a/0/b`. */
export function scopeToInstancePathRegex(scope: string): RegExp | null {
  if (!scope?.startsWith('#/')) return null;
  // JSON Forms decodes JSON Pointer escapes but leaves percent sequences literal.
  const parts = scope.slice(2).split('/');
  const segments: string[] = [];

  for (let i = 0; i < parts.length; i += 1) {
    if (parts[i] === 'properties' && i + 1 < parts.length) {
      segments.push(escapeRegex(parts[++i]!));
    } else if (parts[i] === 'items') {
      segments.push('\\d+');
    } else {
      return null;
    }
  }

  if (segments.length === 0) return null;
  return new RegExp(`^/${segments.join('/')}(?=/|$)`);
}

/** Convert `#/properties/foo` or AJV `/foo` to a comparable instance path. */
export function normalizeErrorInstancePath(path: string): string {
  if (!path) return '';
  if (path.startsWith('#/properties/')) {
    const tail = path
      .replace(/^#\/properties\//, '')
      .replace(/\/items\/properties\//g, '/')
      .replace(/\/items$/, '');
    return `/${tail}`;
  }
  return path.startsWith('/') ? path : `/${path}`;
}

export function instancePathMatchesControlScope(
  instancePath: string,
  scope: string | undefined,
  required = false,
): boolean {
  if (!scope) return false;
  const normalized = normalizeErrorInstancePath(instancePath);
  if (required) {
    return (
      isRequiredDataPathSafe(normalized) &&
      requiredControlPrefix(normalized, scope) !== null
    );
  }
  if (scopeToInstancePathRegex(scope)?.test(normalized)) return true;

  const leaf = normalized.split('/').filter(Boolean).pop();
  if (!leaf || /^\d+$/.test(leaf)) return false;
  return scope.includes(leaf);
}

function isRequiredDataPathSafe(path: string, data?: unknown): boolean {
  const segments = path.slice(1).split('/').map(decodePointerSegment);
  // JSON Forms joins segments with dots and writes with Lodash. Empty segments,
  // path syntax, and keys rejected by the writer cannot address a literal field.
  if (
    segments.some(
      segment =>
        !segment ||
        /[.[\]]/.test(segment) ||
        ['__proto__', 'constructor', 'prototype'].includes(segment),
    )
  ) {
    return false;
  }

  // Lodash prefers an existing literal root key over a parsed nested path.
  return !(
    segments.length > 1 &&
    data != null &&
    Object.prototype.hasOwnProperty.call(data, segments.join('.'))
  );
}

function requiredControlPrefix(path: string, scope: string): string | null {
  const prefix = scopeToInstancePathRegex(scope)?.exec(path)?.[0];
  if (!prefix) return null;
  const intended = prefix.slice(1).split('/').map(decodePointerSegment);
  const rendered = toDataPathSegments(scope);
  return rendered.length === intended.length &&
    rendered.every((segment, index) => segment === intended[index])
    ? prefix
    : null;
}

function requiredTargetInLayout(
  layout: UISchemaElement,
  path: string,
  schema: JsonSchema7 | undefined,
  rootSchema = schema,
): boolean {
  const children = (layout as { elements?: UISchemaElement[] }).elements;
  if (!isControl(layout)) {
    return (
      Array.isArray(children) &&
      children.some(child =>
        requiredTargetInLayout(child, path, schema, rootSchema),
      )
    );
  }

  const prefix = requiredControlPrefix(path, layout.scope);
  if (prefix === path) return true;
  if (!prefix || !schema || !rootSchema) return false;

  const controlSchema = Resolve.schema(schema, layout.scope, rootSchema) as
    | JsonSchema7
    | undefined;
  if (!controlSchema) return false;
  const remainingPath = path.slice(prefix.length);
  if (controlSchema.type === 'object') {
    return requiredTargetInDetail(
      layout,
      remainingPath,
      controlSchema,
      rootSchema,
    );
  }
  if (controlSchema.type !== 'array' || Array.isArray(controlSchema.items))
    return false;

  const itemPath = /^\/(0|[1-9]\d*)(\/.*)$/.exec(remainingPath)?.[2];
  const itemSchema = Resolve.schema(controlSchema, '#/items', rootSchema) as
    | JsonSchema7
    | undefined;
  if (!itemPath || itemSchema?.type !== 'object') return false;

  if (isObjectArrayWithNesting(layout, schema, { rootSchema, config: {} })) {
    return requiredTargetInDetail(layout, itemPath, itemSchema, rootSchema);
  }

  // Material's default array table exposes direct scalar cells, not nested editors.
  const key = decodePointerSegment(itemPath.slice(1));
  if (itemPath.slice(1).includes('/')) return false;
  const type = itemSchema.properties?.[key]?.type;
  return (
    type === 'string' ||
    type === 'number' ||
    type === 'integer' ||
    type === 'boolean'
  );
}

function requiredTargetInDetail(
  control: ControlElement,
  path: string,
  schema: JsonSchema7,
  rootSchema: JsonSchema7,
): boolean {
  const detail = control.options?.detail;
  // Formplayer supplies no registered detail layouts. Unknown selectors may
  // depend on host or renderer configuration and cannot establish a target.
  if (
    typeof detail === 'string' &&
    !['DEFAULT', 'GENERATE', 'REGISTERED'].includes(detail.toUpperCase())
  ) {
    return false;
  }
  if (detail && typeof detail === 'object' && typeof detail.type !== 'string') {
    return false;
  }
  const uiSchema = findUISchema(
    [],
    schema,
    control.scope,
    '',
    undefined,
    control,
    rootSchema,
  );
  return requiredTargetInLayout(uiSchema, path, schema, rootSchema);
}

function legacyTargetInLayout(layout: UISchemaElement, path: string): boolean {
  if (isControl(layout))
    return instancePathMatchesControlScope(path, layout.scope);
  const children = (layout as { elements?: UISchemaElement[] }).elements;
  return (
    Array.isArray(children) &&
    children.some(child => legacyTargetInLayout(child, path))
  );
}

export function getSwipeLayoutPages(
  uischema: UISchemaElement | null | undefined,
): { layouts: UISchemaElement[]; headerFields: string[] } {
  if (!uischema) return { layouts: [], headerFields: [] };

  const typed = uischema as {
    type?: string;
    elements?: UISchemaElement[];
    options?: { headerFields?: string[] };
  };

  if (typed.type === 'SwipeLayout' && Array.isArray(typed.elements)) {
    return {
      layouts: typed.elements,
      headerFields: (typed.options?.headerFields ?? []).slice(0, 2),
    };
  }

  if (typed.type === 'Group') {
    return { layouts: [uischema], headerFields: [] };
  }

  return { layouts: [], headerFields: [] };
}

/**
 * Shallowest swipe page index containing a control for `instancePath`, or null.
 */
export function findSwipePageIndexForInstancePath(
  layouts: UISchemaElement[],
  instancePath: string,
  headerFields: string[] = [],
  required = false,
  schema?: JsonSchema7,
  data?: unknown,
): number | null {
  const normalized = normalizeErrorInstancePath(instancePath);
  if (required && !isRequiredDataPathSafe(normalized, data)) return null;
  const topLevelField = normalized
    .replace(/^\//, '')
    .split('/')
    .find(segment => segment && !/^\d+$/.test(segment));

  if (
    !required &&
    topLevelField &&
    headerFields.includes(decodePointerSegment(topLevelField))
  ) {
    const firstContent = layouts.findIndex(
      page => (page as { type?: string }).type !== 'Finalize',
    );
    return firstContent >= 0 ? firstContent : null;
  }

  for (let i = 0; i < layouts.length; i++) {
    const page = layouts[i];
    if ((page as { type?: string }).type === 'Finalize') continue;

    const matches = required
      ? requiredTargetInLayout(page, normalized, schema)
      : legacyTargetInLayout(page, normalized);
    if (matches) {
      return i;
    }
  }

  return null;
}

export function resolveErrorPageIndex(
  uischema: UISchemaElement | null | undefined,
  errorPath: string,
  required = false,
  schema?: JsonSchema7,
  data?: unknown,
): number | null {
  const { layouts, headerFields } = getSwipeLayoutPages(uischema);
  if (layouts.length === 0) return null;
  return findSwipePageIndexForInstancePath(
    layouts,
    errorPath,
    headerFields,
    required,
    schema,
    data,
  );
}

function titleAtSchemaPath(
  schema: JsonSchema7 | undefined,
  propertyPath: string[],
): string | null {
  if (!schema || propertyPath.length === 0) return null;

  let current: JsonSchema7 | undefined = schema;
  for (const part of propertyPath) {
    if (!current) return null;
    if (current.properties?.[part]) {
      current = current.properties[part] as JsonSchema7;
      continue;
    }
    if (current.items && typeof current.items === 'object') {
      current = current.items as JsonSchema7;
      if (current.properties?.[part]) {
        current = current.properties[part] as JsonSchema7;
        continue;
      }
    }
    return part;
  }

  return (
    (current as { title?: string })?.title ??
    propertyPath[propertyPath.length - 1] ??
    null
  );
}

export function titleForErrorPath(
  errorPath: string,
  schema: JsonSchema7 | undefined,
  uischema?: UISchemaElement,
): string | null {
  const normalized = normalizeErrorInstancePath(errorPath);
  if (!normalized) return null;
  const propertyPath = normalized
    .slice(1)
    .split('/')
    .filter(segment => !/^\d+$/.test(segment))
    .map(decodePointerSegment);

  if (uischema && propertyPath.length === 1) {
    return resolveFieldLabel(schema, uischema, propertyPath[0]!);
  }

  return titleAtSchemaPath(schema, propertyPath);
}

/** Field title for an AJV/custom error, including root `required` failures. */
export function titleForAjvError(
  error: BlockingValidationError,
  schema: JsonSchema7 | undefined,
  uischema?: UISchemaElement,
): string | null {
  const path = instancePathForAjvError(error);
  return path ? titleForErrorPath(path, schema, uischema) : null;
}

/** Human-readable summary for skipFinalize Done alert (field titles, not count only). */
export type OdeTranslateFn = (
  key: string,
  defaultMessage?: string,
  vars?: Record<string, string | number>,
) => string;

export function formatBlockingErrorSummary(
  errors: ReadonlyArray<BlockingValidationError & { message?: string }>,
  schema: JsonSchema7 | undefined,
  maxTitles = 3,
  t?: OdeTranslateFn,
  uischema?: UISchemaElement,
): string {
  const tr: OdeTranslateFn = t ?? ((_, def) => def ?? '');
  if (errors.length === 0) return '';

  const titles: string[] = [];
  for (const err of errors) {
    const title = titleForAjvError(err, schema, uischema);
    const label =
      (err.keyword === 'errorMessage' &&
        getValidationErrorTarget(err).required &&
        err.message) ||
      title ||
      err.message;
    if (label && !titles.includes(label)) titles.push(label);
    if (titles.length >= maxTitles) break;
  }

  const remaining = errors.length - titles.length;
  const joined = titles.join(', ');
  const suffix =
    remaining > 0
      ? ` ${tr('validation.moreFields', '(+{{count}} more)', { count: remaining })}`
      : '';
  const countPhrase =
    errors.length === 1
      ? tr('validation.oneFieldAttention', '1 field needs attention')
      : tr('validation.fieldsAttention', '{{count}} fields need attention', {
          count: errors.length,
        });

  if (joined) {
    return `${countPhrase}: ${joined}${suffix}. ${tr('validation.tapDoneToReview', 'Tap Done to review.')}`;
  }

  return `${countPhrase}. ${tr('validation.tapDoneToReview', 'Tap Done to review.')}`;
}
