import { useColorScheme } from 'react-native';

export const colors = {
  light: {
    surface: '#f6f8f7', card: '#ffffff', ink: '#14241f', muted: '#526963',
    primary: '#166b46', forest: '#104c34', soft: '#e6f2e9', line: '#dfe6e3', error: '#af2525', input: '#798d85',
  },
  dark: {
    surface: '#091d17', card: '#112d24', ink: '#f1faf4', muted: '#b7cfc4',
    primary: '#94e2aa', forest: '#cdf3da', soft: '#1d4335', line: '#345248', error: '#ffaba6', input: '#80998f',
  },
  banner: { sky: '#e6f2e9', ink: '#0d3528', accent: '#16754a', body: '#405d50' },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 12, card: 18, pill: 100 };
export const font = {
  regular: 'DMSans_400Regular', medium: 'DMSans_600SemiBold', bold: 'DMSans_700Bold',
};
export function usePalette() {
  return useColorScheme() === 'dark' ? colors.dark : colors.light;
}
