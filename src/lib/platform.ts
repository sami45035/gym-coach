import { Capacitor } from '@capacitor/core';

/** True inside the Android app (APK); false in a browser or the installed web app. */
export const isNative = Capacitor.isNativePlatform();

/** Rest-timer buzz: two pulses. The APK uses the native vibrator; browsers use the Vibration API. */
export async function buzz(): Promise<void> {
  if (isNative) {
    const { Haptics } = await import('@capacitor/haptics');
    await Haptics.vibrate({ duration: 300 });
    setTimeout(() => void Haptics.vibrate({ duration: 300 }), 450);
  } else {
    navigator.vibrate?.([300, 150, 300]);
  }
}

/**
 * Saves a backup file. In the APK a blob download can't work, so the file is written to the
 * app's cache and handed to Android's share sheet (save to Files, Drive, email...).
 * Returns false if the user closed the share sheet.
 */
export async function saveFile(name: string, text: string): Promise<boolean> {
  if (isNative) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: name, files: [uri], dialogTitle: 'Save your Gym Coach backup' });
      return true;
    } catch {
      return false; // share sheet dismissed
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking at once can cancel the download on some phones.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}
