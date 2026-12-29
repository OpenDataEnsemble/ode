import { expect, it } from 'vitest';
import { createAjv, type UISchemaElement } from '@jsonforms/core';
import {
  clearHiddenControlData,
  mergeIncomingFormData,
} from './clearHiddenControlData';

const ajv = createAjv();
function dependent(key: string, parent: string) {
  return {
    type: 'Control',
    scope: '#/properties/' + key,
    rule: {
      effect: 'SHOW',
      condition: { scope: '#/properties/' + parent, schema: { const: '1' } },
    },
  };
}
it.each([true, false])(
  'removes all dependent answers before returning, reversed=%s',
  reversed => {
    const controls = [
      dependent('child', 'parent'),
      dependent('grandchild', 'child'),
      dependent('last', 'grandchild'),
    ];
    const uischema = {
      type: 'VerticalLayout',
      elements: reversed ? controls.reverse() : controls,
    } as UISchemaElement;
    const data = Object.freeze({
      parent: '1',
      child: '1',
      grandchild: '1',
      last: false,
      other: 0,
    });
    expect(clearHiddenControlData(data, uischema, ajv)).toBe(data);
    const result = mergeIncomingFormData(
      data,
      { parent: '2' },
      { uischema, ajv },
    );
    expect(result).toEqual({ parent: '2', other: 0 });
    expect(clearHiddenControlData(result, uischema, ajv)).toBe(result);
    expect(data.child).toBe('1');
  },
);
