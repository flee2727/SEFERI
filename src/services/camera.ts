import { CameraView, type CameraCapturedPicture } from 'expo-camera';

export type TripPhotoResult = {
  uri: string;
  width: number;
  height: number;
};

const PHOTO_OPTIONS = {
  quality: 0.55,
  skipProcessing: true,
} as const;

/**
 * Capture a local trip evidence photo.
 * The returned URI stays on this device; it is not a cloud URL.
 */
export async function captureTripPhoto(
  camera: CameraView | null,
): Promise<TripPhotoResult> {
  if (!camera) {
    throw new Error('Kamera henüz hazır değil. Birkaç saniye sonra tekrar deneyin.');
  }

  const photo: CameraCapturedPicture | undefined = await camera.takePictureAsync(PHOTO_OPTIONS);
  if (!photo?.uri) {
    throw new Error('Kamera fotoğraf döndürmedi.');
  }

  return {
    uri: photo.uri,
    width: photo.width,
    height: photo.height,
  };
}
