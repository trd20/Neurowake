import { Button, ButtonSize, ButtonVariant } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Moon } from 'lucide-react-native';
import { View } from 'react-native';

type Props = {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

// Always displays dark mode icon (theme toggle is disabled)
export const ModeToggle = ({ variant = 'outline', size = 'icon' }: Props) => {
  return (
    <Button variant={variant} size={size} disabled>
      <View>
        <Icon name={Moon} size={24} />
      </View>
    </Button>
  );
};
