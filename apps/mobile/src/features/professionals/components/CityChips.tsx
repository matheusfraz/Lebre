import { SERVICE_CITIES, type ServiceCity } from '@lebre/shared';
import { View } from 'react-native';
import { Chip } from '@/components';
import { spacing } from '@/theme';

/** The cities Lebre serves, one to pick: where a professional works. */
export function CityChips({ value, onChange }: { value: string | undefined; onChange: (city: ServiceCity) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
      {SERVICE_CITIES.map((c) => (
        <Chip key={c} label={c} selected={value === c} onPress={() => onChange(c)} />
      ))}
    </View>
  );
}
