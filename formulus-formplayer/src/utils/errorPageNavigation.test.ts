import { Actions, coreReducer, toDataPath } from '@jsonforms/core';
import { describe, expect, it } from 'vitest';
import {
  findSwipePageIndexForInstancePath,
  formatBlockingErrorSummary,
  instancePathMatchesControlScope,
  normalizeErrorInstancePath,
  resolveErrorPageIndex,
  titleForAjvError,
} from './errorPageNavigation';

const nestedGroupLayout = {
  type: 'SwipeLayout',
  options: { headerFields: ['cama_num'] },
  elements: [
    {
      type: 'Group',
      label: 'Page 1',
      elements: [
        {
          type: 'Control',
          scope: '#/properties/validar_cama',
          label: 'A cama é válida',
        },
      ],
    },
    {
      type: 'Group',
      label: 'Page 2',
      elements: [
        {
          type: 'Control',
          scope: '#/properties/viutenda',
          label: 'Viu/tem tenda?',
        },
      ],
    },
    { type: 'Finalize' },
  ],
};

describe('JSON Forms update-path behavior', () => {
  it.each([
    ['#/properties/a.b', { a: { b: 'preserved' } }, { a: { b: 'edited' } }],
    ['#/properties/a[0]', { a: ['preserved'] }, { a: ['edited'] }],
    [
      '#/properties/a/properties/b',
      { 'a.b': 'literal', a: {} },
      { 'a.b': 'edited', a: {} },
    ],
  ])(
    'can interpret %s as a different property during an update',
    (scope, data, updated) => {
      const uiSchema = { type: 'Control', scope };
      const state = coreReducer(
        undefined,
        Actions.init(data, { type: 'object' }, uiSchema),
      );
      const result = coreReducer(
        state,
        Actions.update(toDataPath(scope), () => 'edited'),
      );
      expect(result.data).toEqual(updated);
    },
  );
});

describe('normalizeErrorInstancePath', () => {
  it('converts custom validator JSON pointer paths', () => {
    expect(normalizeErrorInstancePath('#/properties/validar_cama')).toBe(
      '/validar_cama',
    );
  });

  it('leaves AJV instance paths unchanged', () => {
    expect(normalizeErrorInstancePath('/pessoas/0/sexo')).toBe(
      '/pessoas/0/sexo',
    );
  });
});

describe('instancePathMatchesControlScope', () => {
  it('matches root property scopes', () => {
    expect(
      instancePathMatchesControlScope(
        '/validar_cama',
        '#/properties/validar_cama',
      ),
    ).toBe(true);
  });

  it('matches nested array item scopes', () => {
    expect(
      instancePathMatchesControlScope(
        '/pessoas/0/sexo',
        '#/properties/pessoas/items/properties/sexo',
      ),
    ).toBe(true);
  });
});

describe('findSwipePageIndexForInstancePath', () => {
  const layouts = nestedGroupLayout.elements;

  it('finds controls nested inside Group pages', () => {
    expect(
      findSwipePageIndexForInstancePath(layouts, '/validar_cama', []),
    ).toBe(0);
    expect(findSwipePageIndexForInstancePath(layouts, '/viutenda', [])).toBe(1);
  });

  it('routes header-only fields to the first content page', () => {
    expect(
      findSwipePageIndexForInstancePath(layouts, '/cama_num', ['cama_num']),
    ).toBe(0);
  });
});

describe('resolveErrorPageIndex', () => {
  const layoutWith = (...scopes: string[]) => ({
    type: 'SwipeLayout',
    elements: [
      ...scopes.map(scope => ({
        type: 'Group',
        elements: [{ type: 'Control', scope }],
      })),
      { type: 'Finalize' },
    ],
  });

  it('matches exact required paths and preserves the legacy fallback for other errors', () => {
    const layout = layoutWith('#/properties/patient_id_notes');
    expect(resolveErrorPageIndex(layout, '/patient_id', true)).toBeNull();
    expect(resolveErrorPageIndex(layout, '/patient_id')).toBe(0);
    expect(resolveErrorPageIndex(layout, '/patient_id_notes', true)).toBe(0);
  });

  it.each([
    ['#/properties/group/properties/id', '/group/id'],
    ['#/properties/items/properties/properties', '/items/properties'],
    ['#/properties/id~1part~0code', '/id~1part~0code'],
    ['#/properties/état', '/état'],
    ['#/properties/%C3%A9tat', '/%C3%A9tat'],
    ['#/properties/100%', '/100%'],
  ])('resolves a required control at %s', (scope, path) => {
    expect(resolveErrorPageIndex(layoutWith(scope), path, true)).toBe(0);
  });

  it.each(['a.b', 'a[0]', '__proto__', 'constructor', 'prototype'])(
    'rejects a required target the writer cannot address literally: %s',
    key => {
      const layout = layoutWith(`#/properties/${key}`);
      expect(resolveErrorPageIndex(layout, `/${key}`, true)).toBeNull();
      expect(resolveErrorPageIndex(layout, `/${key}`)).toBe(0);
    },
  );

  it('rejects ambiguous property segments in default array cells', () => {
    const layout = layoutWith('#/properties/people');
    const schema = {
      type: 'object' as const,
      properties: {
        people: {
          type: 'array' as const,
          items: {
            type: 'object' as const,
            properties: { 'a.b': { type: 'string' as const } },
          },
        },
      },
    };
    expect(
      resolveErrorPageIndex(layout, '/people/0/a.b', true, schema),
    ).toBeNull();
  });

  it('does not decode a percent-encoded property name for navigation', () => {
    expect(
      resolveErrorPageIndex(
        layoutWith('#/properties/%C3%A9tat'),
        '/état',
        true,
      ),
    ).toBeNull();
  });

  it('does not mistake a flat scope through items for a row detail control', () => {
    expect(
      resolveErrorPageIndex(
        layoutWith('#/properties/people/items/properties/id'),
        '/people/0/id',
        true,
      ),
    ).toBeNull();
  });

  it('rejects an unsupported empty-name control as a required target', () => {
    const layout = layoutWith('#/properties/');
    expect(resolveErrorPageIndex(layout, '/', true)).toBeNull();
    expect(resolveErrorPageIndex(layout, '', true)).toBeNull();
  });

  it('rejects controls with nested empty property segments', () => {
    const layout = layoutWith('#/properties/group~1name/properties/');
    expect(resolveErrorPageIndex(layout, '/group~1name/', true)).toBeNull();
    expect(resolveErrorPageIndex(layout, '/group~1name', true)).toBeNull();
  });

  it('rejects a matching leaf in a different branch for required fields', () => {
    const layout = layoutWith('#/properties/parent/properties/id');
    expect(resolveErrorPageIndex(layout, '/other/id', true)).toBeNull();
  });

  it('uses header-only routing only for unrelated error types', () => {
    const layout = {
      ...layoutWith('#/properties/name'),
      options: { headerFields: ['id/part'] },
    };
    expect(resolveErrorPageIndex(layout, '/id~1part')).toBe(0);
    expect(resolveErrorPageIndex(layout, '/id~1part', true)).toBeNull();
    expect(resolveErrorPageIndex(layout, '/id~1part/code', true)).toBeNull();
  });

  it('routes a required header field to its exact control on a later page', () => {
    const layout = {
      ...layoutWith('#/properties/patient_id_notes', '#/properties/patient_id'),
      options: { headerFields: ['patient_id'] },
    };
    expect(resolveErrorPageIndex(layout, '/patient_id', true)).toBe(1);
    expect(resolveErrorPageIndex(layout, '/patient_id')).toBe(0);
  });

  it('follows explicit nested array and object detail controls', () => {
    const schema = {
      type: 'object' as const,
      properties: {
        people: {
          type: 'array' as const,
          items: {
            type: 'object' as const,
            properties: {
              visits: {
                type: 'array' as const,
                items: {
                  type: 'object' as const,
                  properties: {
                    record: {
                      type: 'object' as const,
                      properties: {
                        id: { type: 'string' as const },
                        id_notes: { type: 'string' as const },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    };
    const visits = {
      type: 'Control',
      scope: '#/properties/visits',
      options: {
        detail: {
          type: 'VerticalLayout',
          elements: [
            { type: 'Control', scope: '#/properties/record/properties/id' },
          ],
        },
      },
    };
    const layout = {
      type: 'SwipeLayout',
      elements: [
        {
          type: 'Control',
          scope: '#/properties/people',
          options: { detail: { type: 'VerticalLayout', elements: [visits] } },
        },
      ],
    };
    expect(
      resolveErrorPageIndex(
        layout,
        '/people/0/visits/1/record/id',
        true,
        schema,
      ),
    ).toBe(0);
    expect(
      resolveErrorPageIndex(
        layout,
        '/people/0/visits/1/record/id_notes',
        true,
        schema,
      ),
    ).toBeNull();
  });

  it('resolves page index from SwipeLayout uischema', () => {
    expect(
      resolveErrorPageIndex(nestedGroupLayout as never, '/validar_cama'),
    ).toBe(0);
  });
});

describe('formatBlockingErrorSummary', () => {
  const schema = {
    properties: {
      validar_cama: { type: 'string', title: 'A cama é válida' },
      viutenda: { type: 'string', title: 'Viu/tem tenda?' },
      nome_chefe: { type: 'string', title: 'Nome do Chefe/Referência' },
    },
  };

  it('includes field titles in the alert copy', () => {
    const message = formatBlockingErrorSummary(
      [{ instancePath: '/validar_cama' }],
      schema,
    );
    expect(message).toContain('A cama é válida');
    expect(message).toContain('Tap Done to review');
  });

  it('resolves titles for root required errors with empty instancePath', () => {
    const message = formatBlockingErrorSummary(
      [
        {
          instancePath: '',
          keyword: 'required',
          params: { missingProperty: 'nome_chefe' },
        },
      ],
      schema,
    );
    expect(message).toContain('Nome do Chefe/Referência');
  });
});

describe('titleForAjvError', () => {
  const schema = {
    properties: {
      nome_chefe: { type: 'string', title: 'Nome do Chefe/Referência' },
      pessoas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            sexo: { type: 'string', title: 'Sexo' },
          },
        },
      },
    },
  };

  it('titles root required errors via missingProperty', () => {
    expect(
      titleForAjvError(
        {
          instancePath: '',
          keyword: 'required',
          params: { missingProperty: 'nome_chefe' },
        },
        schema,
      ),
    ).toBe('Nome do Chefe/Referência');
  });

  it('titles nested required errors under a parent instancePath', () => {
    expect(
      titleForAjvError(
        {
          instancePath: '/pessoas/0',
          keyword: 'required',
          params: { missingProperty: 'sexo' },
        },
        schema,
      ),
    ).toBe('Sexo');
  });
});
