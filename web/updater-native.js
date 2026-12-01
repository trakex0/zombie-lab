import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

if (Capacitor.isNativePlatform()) {
  globalThis.ZL_UPDATER = CapacitorUpdater;
  CapacitorUpdater.notifyAppReady().catch(error => console.error('notifyAppReady', error));
}
