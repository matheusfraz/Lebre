import * as ImagePicker from 'expo-image-picker';

/**
 * Gallery options for every photo the app uploads (profile, orders). Photos are stored as `.jpg` and
 * shown on both platforms, so the file must really be a JPEG: by default the iOS picker hands back an
 * iPhone photo as HEIC untouched (quality is ignored), and Android cannot draw Apple's HEIC, so the photo
 * showed on the iPhone and not on Android. "Compatible" makes iOS convert it to JPEG; Android already
 * re-encodes to JPEG when quality is below 1.
 */
export const PHOTO_PICKER_OPTIONS = {
  mediaTypes: ['images'],
  quality: 0.7,
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
} satisfies ImagePicker.ImagePickerOptions;
