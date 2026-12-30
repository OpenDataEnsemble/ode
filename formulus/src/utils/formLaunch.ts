import type { FormSpec } from '../services/FormService';
import { collectLinkedFormIds } from './collectLinkedFormIds';

type Schema = {
  title?: unknown;
  required?: unknown;
  properties?: Record<
    string,
    { readOnly?: boolean; default?: unknown; const?: unknown }
  >;
  'x-formulus-launch'?: unknown;
};
export function formTitle(form: FormSpec) {
  const title = (form.schema as Schema | null)?.title;
  return typeof title === 'string' && title.trim() ? title.trim() : form.name;
}
export function entryMode(form: FormSpec, forms: FormSpec[]) {
  const schema = (form.schema ?? {}) as Schema;
  const mode = schema['x-formulus-launch'];
  if (mode === 'child') return 'parent';
  if (mode === 'application') return 'application';
  if (
    Array.isArray(schema.required) &&
    schema.required.some(key => {
      if (typeof key !== 'string') return false;
      const field = schema.properties?.[key];
      return (
        field?.readOnly === true && field.default == null && field.const == null
      );
    })
  )
    return 'application';
  if (
    mode !== 'standalone' &&
    forms.some(
      other =>
        other.id !== form.id && collectLinkedFormIds(other.schema).has(form.id),
    )
  )
    return 'linked';
  return 'open';
}
