import { Colors } from '@/theme/colors';

export function useColor(
  colorName: keyof typeof Colors,
  props?: { dark?: string }
) {
  const colorFromProps = props?.dark;

  if (colorFromProps) {
    return colorFromProps;
  } else {
    return Colors[colorName];
  }
}
