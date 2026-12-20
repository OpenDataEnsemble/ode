import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Modal,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../contexts/AppThemeContext';
import { formatObservationIdShort } from '../../database/observationListQuery';
import { formatDateTimeShort } from '../../utils/dateUtils';
import type { ObservationMapPoint } from '../../database/observationMapQuery';
import colors from '../../theme/colors';
import {
  odeSpacing,
  odeTypography,
  odeRadius,
  odeBorderWidth,
} from '../../theme/odeDesign';

export type ClusterSelection =
  | { id: number; count: number }
  | { ids: string[]; count: number };

type Props = {
  selection: ClusterSelection;
  loadPage: (id: number, limit: number, offset: number) => Promise<string[]>;
  pointsById: Map<string, ObservationMapPoint>;
  formNames: Record<string, string>;
  onClose: () => void;
  onOpen: (id: string) => void;
};

const PAGE_SIZE = 200;

export function ObservationClusterList({
  selection,
  loadPage,
  pointsById,
  formNames,
  onClose,
  onOpen,
}: Props) {
  const { t } = useTranslation();
  const {
    themeColors: { surface, primary, onSurface, divider },
  } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const [ids, setIds] = useState<string[]>(
    'ids' in selection ? selection.ids : [],
  );
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const matches = React.useMemo(
    () =>
      term
        ? ids.filter(id => {
            const point = pointsById.get(id);
            return (
              point &&
              [
                id,
                formatObservationIdShort(id),
                point.formType,
                formNames[point.formType],
                formatDateTimeShort(point.createdAt),
                t(point.synced ? 'filters.synced' : 'filters.pending'),
              ].some(value => value?.toLowerCase().includes(term))
            );
          })
        : ids,
    [term, ids, pointsById, formNames, t],
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const offset = useRef(0);
  const pending = useRef(false);
  const more = useCallback(async () => {
    if (
      !('id' in selection) ||
      pending.current ||
      offset.current >= selection.count
    )
      return;
    pending.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const rows = await loadPage(selection.id, PAGE_SIZE, offset.current);
      if (!rows.length) throw new Error('Cluster changed');
      offset.current += rows.length;
      setIds(prev => prev.concat(rows));
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [selection, loadPage]);
  useEffect(() => {
    void more();
  }, [more]);
  // Search beyond the first page without rendering hundreds of markers or rows.
  useEffect(() => {
    if (term && !busy && !failed && ids.length < selection.count) void more();
  }, [term, busy, failed, ids.length, selection.count, more]);
  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.wrapper}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable accessible={false} style={styles.backdrop} onPress={onClose}>
          <Pressable
            accessible={false}
            style={[
              styles.sheet,
              {
                backgroundColor: surface,
                paddingBottom: Math.max(bottom, odeSpacing.md),
              },
            ]}
            onPress={event => event.stopPropagation()}>
            <View style={styles.heading}>
              <Text style={[styles.sheetTitle, { color: onSurface }]}>
                {t('observations.map.samePlace', { count: selection.count })}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                hitSlop={10}>
                <Text style={{ color: primary }}>{t('common.close')}</Text>
              </Pressable>
            </View>
            {selection.count > 8 && (
              <TextInput
                accessibilityLabel={t('observations.map.find')}
                placeholder={t('observations.map.find')}
                placeholderTextColor={onSurface}
                autoCorrect={false}
                autoCapitalize="none"
                clearButtonMode="while-editing"
                style={[
                  styles.search,
                  { color: onSurface, borderColor: divider },
                ]}
                value={query}
                onChangeText={setQuery}
              />
            )}
            <FlatList
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                !busy && !failed && ids.length === selection.count ? (
                  <Text style={[styles.sheetTitle, { color: onSurface }]}>
                    {t('observations.emptyFoundMessage')}
                  </Text>
                ) : null
              }
              style={styles.sheetList}
              data={matches}
              keyExtractor={id => id}
              renderItem={({ item: id }) => {
                const point = pointsById.get(id);
                if (!point) return null;
                return (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onOpen(id)}
                    style={[styles.sheetRow, { borderBottomColor: divider }]}>
                    <View style={styles.sheetRowText}>
                      <Text style={[styles.legendText, { color: onSurface }]}>
                        {formNames[point.formType] ?? point.formType}
                      </Text>
                      <Text style={[styles.cardMeta, { color: onSurface }]}>
                        {formatObservationIdShort(id)} ·{' '}
                        {formatDateTimeShort(point.createdAt)} ·{' '}
                        {point.synced
                          ? t('filters.synced')
                          : t('filters.pending')}
                      </Text>
                    </View>
                  </Pressable>
                );
              }}
              ListFooterComponent={
                busy ? (
                  <ActivityIndicator color={primary} />
                ) : ids.length < selection.count ? (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.sheetRow}
                    onPress={() => void more()}>
                    <Text style={{ color: primary }}>
                      {t(failed ? 'common.retry' : 'observations.map.more')}
                    </Text>
                  </Pressable>
                ) : null
              }
            />
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  search: {
    marginHorizontal: odeSpacing.md,
    marginVertical: odeSpacing.xs,
    minHeight: 44,
    borderRadius: odeRadius.inner,
    borderWidth: odeBorderWidth.hairline,
    paddingHorizontal: odeSpacing.sm,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: odeSpacing.md,
  },
  legendText: {
    fontSize: odeTypography.bodySm,
    flexShrink: 1,
  },
  cardMeta: {
    fontSize: odeTypography.caption,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.ui.background,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: odeRadius.card,
    borderTopRightRadius: odeRadius.card,
    paddingTop: odeSpacing.md,
    paddingBottom: odeSpacing.lg,
  },
  sheetTitle: {
    flexShrink: 1,
    fontSize: odeTypography.body,
    fontWeight: '700',
    paddingHorizontal: odeSpacing.md,
    paddingBottom: odeSpacing.sm,
  },
  sheetList: {
    flexGrow: 0,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: odeSpacing.sm,
    paddingHorizontal: odeSpacing.md,
    paddingVertical: odeSpacing.sm,
    borderBottomWidth: odeBorderWidth.hairline,
  },
  sheetRowText: {
    flex: 1,
  },
});
