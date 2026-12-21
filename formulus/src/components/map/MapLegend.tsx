import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../contexts/AppThemeContext';
import {
  odeSpacing,
  odeTypography,
  odeRadius,
  odeBorderWidth,
} from '../../theme/odeDesign';
import colors from '../../theme/colors';
import { PENDING_OUTLINE } from '../../maps/observationClusters';

export function MapLegend({
  legendEntries,
  formNames,
}: {
  legendEntries: [string, string][];
  formNames: Record<string, string>;
}) {
  const { t } = useTranslation();
  const { themeColors } = useAppTheme();
  const { surface, onSurface } = themeColors;
  return (
    <View
      style={[
        styles.legend,
        { backgroundColor: surface, borderColor: themeColors.divider },
      ]}>
      <ScrollView contentContainerStyle={styles.entries}>
        {legendEntries.map(([formType, color]) => (
          <View key={formType} style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: color }]} />
            <Text
              style={[styles.legendText, { color: onSurface }]}
              numberOfLines={1}>
              {formNames[formType] ?? formType}
            </Text>
          </View>
        ))}
        <View style={styles.legendRow}>
          <View style={[styles.legendDot, styles.legendPending]} />
          <Text style={[styles.legendText, { color: onSurface }]}>
            {t('observations.map.pendingOutline')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  entries: { gap: odeSpacing.xxs },
  legend: {
    position: 'absolute',
    top: 56,
    left: odeSpacing.sm,
    maxWidth: '75%',
    maxHeight: '65%',
    padding: odeSpacing.sm,
    borderRadius: odeRadius.inner,
    borderWidth: odeBorderWidth.hairline,
    gap: odeSpacing.xxs,
    elevation: 4,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: odeSpacing.xs,
  },
  legendDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  legendPending: {
    backgroundColor: colors.neutral.transparent,
    borderWidth: 2.5,
    borderColor: PENDING_OUTLINE,
  },
  legendText: {
    fontSize: odeTypography.bodySm,
    flexShrink: 1,
  },
});
