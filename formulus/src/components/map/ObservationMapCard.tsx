import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Icon from '@react-native-vector-icons/material-design-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../contexts/AppThemeContext';
import {
  odeSpacing,
  odeTypography,
  odeRadius,
  odeBorderWidth,
} from '../../theme/odeDesign';
import { formatDateTimeShort } from '../../utils/dateUtils';
import type { ObservationMapPoint } from '../../database/observationMapQuery';

export function ObservationMapCard({
  selected,
  color,
  formName,
  onClose,
  onOpenObservation,
}: {
  selected: ObservationMapPoint;
  color: string;
  formName: string;
  onClose: () => void;
  onOpenObservation: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { themeColors } = useAppTheme();
  const { surface, onSurface, primary, onPrimary } = themeColors;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: surface, borderColor: themeColors.divider },
      ]}>
      <View style={styles.cardHeader}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text
          style={[styles.cardTitle, { color: onSurface }]}
          numberOfLines={1}>
          {formName}
        </Text>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}>
          <Icon name="close" size={20} color={onSurface} />
        </Pressable>
      </View>
      <Text style={[styles.cardMeta, { color: onSurface }]}>
        {formatDateTimeShort(selected.createdAt)}
        {'  ·  '}
        <Text
          style={{
            color: selected.synced
              ? (themeColors.success as string)
              : (themeColors.warning as string),
          }}>
          {selected.synced ? t('filters.synced') : t('filters.pending')}
        </Text>
        {selected.accuracy != null
          ? `  ·  ±${Math.round(selected.accuracy)} m`
          : ''}
      </Text>
      <Pressable
        onPress={() => onOpenObservation(selected.observationId)}
        style={[styles.openButton, { backgroundColor: primary }]}
        accessibilityRole="button">
        <Text style={[styles.openButtonText, { color: onPrimary }]}>
          {t('observations.map.open')}
        </Text>
        <Icon name="chevron-right" size={18} color={onPrimary} />
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  legendDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  card: {
    position: 'absolute',
    left: odeSpacing.sm,
    right: odeSpacing.sm,
    bottom: odeSpacing.xl,
    padding: odeSpacing.md,
    borderRadius: odeRadius.card,
    borderWidth: odeBorderWidth.hairline,
    gap: odeSpacing.xs,
    elevation: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: odeSpacing.xs,
  },
  cardTitle: {
    flex: 1,
    fontSize: odeTypography.body,
    fontWeight: '700',
  },
  cardMeta: {
    fontSize: odeTypography.caption,
  },
  openButton: {
    marginTop: odeSpacing.xxs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: odeSpacing.xxs,
    paddingVertical: odeSpacing.sm,
    borderRadius: odeRadius.inner,
  },
  openButtonText: {
    fontSize: odeTypography.bodySm,
    fontWeight: '700',
  },
});
