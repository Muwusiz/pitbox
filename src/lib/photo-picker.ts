import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { Alert } from 'react-native';

import { addPhoto } from '@/data/photos';
import { PHOTO_QUALITY_PX, activeSettings } from '@/data/settings';
import type { Mutate } from '@/data/store';
import { importPhoto } from '@/lib/photo-files';

function showPermissionAlert(): void {
  Alert.alert('Camera access is off', 'Turn it on in Settings to take photos.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Open Settings',
      onPress: () => {
        void Linking.openSettings();
      },
    },
  ]);
}

async function saveAssets(
  mutate: Mutate,
  carId: string,
  assets: ImagePicker.ImagePickerAsset[]
): Promise<void> {
  const paths: string[] = [];
  const maxDimension = PHOTO_QUALITY_PX[activeSettings.photoQuality];

  for (const asset of assets) {
    paths.push(await importPhoto(asset.uri, maxDimension));
  }

  if (paths.length === 0) {
    return;
  }

  mutate((db) => {
    for (const path of paths) {
      addPhoto(db, carId, path);
    }
  });
}

export async function addPhotosFromLibrary(mutate: Mutate, carId: string): Promise<void> {
  try {
    // The system photo picker runs outside the app and hands back only the
    // photos the user picks, so it needs no photo library permission.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      allowsEditing: false,
      quality: 1,
    });

    if (result.canceled) {
      return;
    }

    await saveAssets(mutate, carId, result.assets);
  } catch {
    Alert.alert('Could not add photo', 'Try again.');
  }
}

export async function addPhotoFromCamera(mutate: Mutate, carId: string): Promise<void> {
  try {
    const permission = await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      showPermissionAlert();
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
    });

    if (result.canceled) {
      return;
    }

    await saveAssets(mutate, carId, result.assets);
  } catch {
    Alert.alert('Could not add photo', 'Try again.');
  }
}
