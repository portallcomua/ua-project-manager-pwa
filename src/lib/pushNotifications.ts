import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import type { WpCredentials } from '../types/uapm';
import { registerPushDevice } from './wpClient';

/** Register this Android installation for server-originated FCM alerts. */
export async function registerNativePush(creds: WpCredentials): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) return () => undefined;

  const listeners = await Promise.all([
    PushNotifications.addListener('registration', async (token) => {
      await registerPushDevice(creds, token.value);
    }),
    PushNotifications.addListener('registrationError', (error) => {
      console.warn('UA Project Manager push registration failed', error);
    }),
    PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.info('UA Project Manager push received', notification.title ?? '');
    }),
    PushNotifications.addListener('pushNotificationActionPerformed', () => {
      // The app is already opened by Android; keep the current screen.
    }),
  ]);

  try {
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive !== 'granted') {
      permission = await PushNotifications.requestPermissions();
    }
    if (permission.receive === 'granted') {
      await PushNotifications.register();
    }
  } catch (error) {
    console.warn('UA Project Manager could not initialize push notifications', error);
  }

  return () => {
    listeners.forEach((listener) => void listener.remove());
  };
}
