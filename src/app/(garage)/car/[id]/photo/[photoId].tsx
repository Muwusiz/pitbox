import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { PhotoViewer } from '@/components/photo-viewer';
import { useCar } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function PhotoViewerScreen() {
  const { id, photoId } = useLocalSearchParams<{ id: string; photoId: string }>();
  const car = useCar(id);

  if (!car) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This car was deleted</Text>
      </View>
    );
  }

  return <PhotoViewer car={car} photoId={photoId} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: '#000000',
  },
  message: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});
