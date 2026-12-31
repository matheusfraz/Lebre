import { requireOptionalNativeModule } from 'expo';

/** Longest side of an uploaded photo, in pixels: sharp in full screen, and well under the 2 MB the profile photo bucket accepts. */
const MAX_SIDE = 1600;

/**
 * A photo ready to upload: the JPEG bytes when it was shrunk here, or the local file URI of the original.
 * `uploadToSignedUrl` takes both.
 */
export type PhotoFile = ArrayBuffer | string;

function base64ToBytes(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/**
 * A smaller JPEG copy of a picked photo, ready to upload. The gallery returns the photo at full
 * resolution, and a phone camera easily passes the size limit of the Storage buckets
 * (infra/supabase/storage-buckets.sql), which refuse the upload.
 *
 * The JPEG comes back as bytes, not as the file the manipulator saved: on Android, reading that file
 * back with `fetch` can fail (Expo Go keeps it in a folder whose name the file URI encodes twice), and
 * the upload then sent the 14-byte text "File not found" as the photo, which drew an empty avatar.
 *
 * A build made before expo-image-manipulator was added does not have its native code: there the
 * original goes as it is, instead of the app failing to open the screen.
 */
export async function shrinkPhoto(uri: string, size?: { width: number; height: number }, maxSide = MAX_SIDE): Promise<PhotoFile> {
  if (!requireOptionalNativeModule('ExpoImageManipulator')) {
    if (__DEV__) console.warn('Photo not resized: this build has no expo-image-manipulator. Make a new development build.');
    return uri;
  }
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  let image;
  // Size known (the picker gives it): one pass, so only one full-size bitmap is ever in memory. A camera photo
  // decoded twice can be enough for Android to close Expo Go.
  if (size && Math.max(size.width, size.height) > maxSide) {
    const target = size.width >= size.height ? { width: maxSide } : { height: maxSide };
    image = await ImageManipulator.manipulate(uri).resize(target).renderAsync();
  } else {
    image = await ImageManipulator.manipulate(uri).renderAsync();
    if (Math.max(image.width, image.height) > maxSide) {
      // Only one side is given: the other follows, keeping the proportions.
      const target = image.width >= image.height ? { width: maxSide } : { height: maxSide };
      image = await ImageManipulator.manipulate(image).resize(target).renderAsync();
    }
  }
  const { base64 } = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  if (!base64) throw new Error('The resized photo came back without its bytes');
  return base64ToBytes(base64);
}
