import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ObservationClusterList } from '../ObservationClusterList';
import { MapLegend } from '../MapLegend';

jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  const react = jest.requireActual('react');
  const primitives = new Set([
    'View',
    'Text',
    'Modal',
    'TextInput',
    'ScrollView',
    'Pressable',
    'KeyboardAvoidingView',
    'ActivityIndicator',
  ]);
  function List({
    data,
    renderItem,
    ListFooterComponent,
    ListEmptyComponent,
  }: any) {
    return react.createElement(
      'View',
      null,
      data.length
        ? data
            .slice(0, 10)
            .map((item: string) =>
              react.cloneElement(renderItem({ item }), { key: item }),
            )
        : ListEmptyComponent,
      ListFooterComponent,
    );
  }
  return new Proxy(native, {
    get(target, key) {
      if (key === 'FlatList') return List;
      return primitives.has(String(key))
        ? String(key)
        : Reflect.get(target, key);
    },
  });
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 34 }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, v?: { count: number }) => (v ? key + ' ' + v.count : key),
  }),
}));
jest.mock('../../../contexts/AppThemeContext', () => ({
  useAppTheme: () => ({
    themeColors: {
      surface: 'white',
      onSurface: 'black',
      primary: 'green',
      divider: 'grey',
    },
  }),
}));
jest.mock('../../../utils/dateUtils', () => ({
  formatDateTimeShort: () => 'Dec 20',
}));

const rows = Array.from({ length: 500 }, (_, i) => ({
  observationId: 'visit-' + (i + 1),
  formType: 'clinic',
  createdAt: new Date(0),
  synced: true,
  latitude: 1,
  longitude: 2,
  accuracy: 5,
}));
const pointsById = new Map(rows.map(point => [point.observationId, point]));
const onOpen = jest.fn();
const props = {
  onOpen,
  pointsById,
  formNames: { clinic: 'Clinic' },
  onClose: jest.fn(),
};
test('a 500-observation site reports its full count and searches unrendered pages', async () => {
  const load = jest.fn(async (_id: number, limit: number, offset: number) =>
    rows.slice(offset, offset + limit).map(row => row.observationId),
  );
  const screen = await render(
    <ObservationClusterList
      {...props}
      selection={{ id: 14, count: 500 }}
      loadPage={load}
    />,
  );
  expect(screen.getByText('observations.map.samePlace 500')).toBeTruthy();
  await screen.findByText('observations.map.more');
  expect(load).toHaveBeenCalledTimes(1);
  await fireEvent.changeText(
    screen.getByLabelText('observations.map.find'),
    'visit-500',
  );
  await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
  expect(load.mock.calls.map(([, limit, offset]) => [limit, offset])).toEqual([
    [200, 0],
    [200, 200],
    [200, 400],
  ]);
  await fireEvent.press(await screen.findByText('Clinic'));
  expect(onOpen).toHaveBeenCalledWith('visit-500');
  expect(screen.queryByText('observations.map.more')).toBeNull();
});
test('a failed page retries from the same offset', async () => {
  const load = jest
    .fn()
    .mockRejectedValueOnce(new Error('retry'))
    .mockResolvedValueOnce(['visit-1']);
  const screen = await render(
    <ObservationClusterList
      {...props}
      selection={{ id: 10, count: 1 }}
      loadPage={load}
    />,
  );
  await fireEvent.press(await screen.findByText('common.retry'));
  await screen.findByText('Clinic');
  expect(load.mock.calls).toEqual([
    [10, 200, 0],
    [10, 200, 0],
  ]);
});
test('the last form in a long legend remains available', async () => {
  const entries = Array.from({ length: 42 }, (_, i): [string, string] => [
    'form-' + i,
    'green',
  ]);
  const screen = await render(
    <MapLegend formNames={{}} legendEntries={entries} />,
  );
  expect(screen.getByText('form-41')).toBeTruthy();
});
