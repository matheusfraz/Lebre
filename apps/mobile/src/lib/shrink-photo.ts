import { requireOptionalNativeModule } from 'expo';

/** Longest side of an uploaded photo, in pixels: sharp in full screen, and well under the 2 MB the profile photo bucket accepts. */
const MAX_SIDE = 1600;

/**
 * A smaller JPEG copy of a picked photo, ready to upload. The gallery returns the photo at full
 * resolution, and a phone camera easily passes the size limit of the Storage buckets
 * (infra/supabase/storage-buckets.sql), which refuse the upload.
 *
 * A build made before expo-image-manipulator was added does not have its native code: there the
 * original goes as it is, instead of the app failing to open the screen.
 */
export async function shrinkPhoto(uri: string, size?: { width: number; height: number }): Promise<string> {
  if (!requireOptionalNativeModule('ExpoImageManipulator')) {
    if (__DEV__) console.warn('Photo not resized: this build has no expo-image-manipulator. Make a new development build.');
    return uri;
  }
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  // Size known (the picker gives it): one pass, so only one full-size bitmap is ever in memory. A camera photo
  // decoded twice can be enough for Android to close Expo Go.
  if (size && Math.max(size.width, size.height) > MAX_SIDE) {
    const target = size.width >= size.height ? { width: MAX_SIDE } : { height: MAX_SIDE };
    const resized = await ImageManipulator.manipulate(uri).resize(target).renderAsync();
    return (await resized.saveAsync({ compress: 0.7, format: SaveFormat.JPEG })).uri;
  }
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  if (Math.max(image.width, image.height) > MAX_SIDE) {
    // Only one side is given: the other follows, keeping the proportions.
    const size = image.width >= image.height ? { width: MAX_SIDE } : { height: MAX_SIDE };
    image = await ImageManipulator.manipulate(image).resize(size).renderAsync();
  }
  return (await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG })).uri;
}
