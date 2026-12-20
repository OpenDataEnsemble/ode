/**
 * Helpers for surfacing validation errors on SwipeLayout Done / Finalize actions.
 */

export type BlockingValidationError = {
  instancePath?: string;
  schemaPath?: string;
  path?: string;
  keyword?: string;
  params?: { missingProperty?: string; [key: string]: unknown };
};

function escapePointerSegment(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

/**
 * AJV `required` errors use an empty `instancePath` and put the field name in
 * `params.missingProperty`. Resolve a navigable/display path for any AJV-like error.
 */
export function instancePathForAjvError(
  error: BlockingValidationError,
): string | null {
  return getValidationErrorTarget(error).path;
}

export function getValidationErrorTarget(error: BlockingValidationError): {
  path: string | null;
  required: boolean;
} {
  const wrapped = error.params?.errors;
  if (error.keyword === 'errorMessage' && Array.isArray(wrapped)) {
    const targets = wrapped.map(getValidationErrorTarget);
    const firstRequired = targets.find(target => target.required);
    if (firstRequired) {
      // A message covering several different failures has no single field to open.
      const sameRequiredField = targets.every(
        target => target.required && target.path === firstRequired.path,
      );
      return {
        required: true,
        path: sameRequiredField ? firstRequired.path : null,
      };
    }
  }

  return {
    path: ordinaryErrorPath(error),
    required: error.keyword === 'required',
  };
}

function ordinaryErrorPath(error: BlockingValidationError): string | null {
  const missing =
    error.keyword === 'required' ? error.params?.missingProperty : undefined;
  if (typeof missing === 'string' && missing.length > 0) {
    const parent = error.instancePath ?? '';
    return `${parent}/${escapePointerSegment(missing)}`;
  }

  if (error.instancePath) return error.instancePath;
  if (typeof error.path === 'string' && error.path.length > 0) {
    // Mirror normalizeErrorInstancePath for #/properties/… custom-validator paths.
    if (error.path.startsWith('#/properties/')) {
      const tail = error.path
        .replace(/^#\/properties\//, '')
        .replace(/\/items\/properties\//g, '/')
        .replace(/\/items$/, '');
      return `/${tail}`;
    }
    return error.path.startsWith('/') ? error.path : `/${error.path}`;
  }

  return null;
}

export function firstBlockingErrorInstancePath(
  errors: ReadonlyArray<BlockingValidationError>,
): string | null {
  const first = errors[0];
  if (!first) return null;
  return instancePathForAjvError(first);
}

/** Switch to ValidateAndShow and jump to the first blocking field when possible. */
export function navigateToFirstBlockingError(
  errors: ReadonlyArray<BlockingValidationError>,
): void {
  window.dispatchEvent(new CustomEvent('formShowValidation'));
  const first = errors[0];
  if (!first) return;
  const { path, required } = getValidationErrorTarget(first);
  if (path) {
    window.dispatchEvent(
      new CustomEvent('navigateToError', {
        detail: {
          path,
          required,
        },
      }),
    );
  }
}
