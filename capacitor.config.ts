import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.sami45035.gymcoach',
  appName: 'Gym Coach',
  webDir: 'dist',
  plugins: {
    // The app lays out between the status bar and the navigation bar (no edge-to-edge drawing).
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'contain', style: 'DARK' },
  },
};

export default config;
