import type { CapacitorConfig } from '@capacitor/cli';
import type {} from '@capgo/capacitor-updater';

const config: CapacitorConfig = {
  appId: 'com.trakex0.zombielab',
  appName: 'Zombie Laboratory',
  webDir: 'dist',
  plugins: {
    CapacitorUpdater: { autoUpdate: false, statsUrl: '' }
  }
};

export default config;
