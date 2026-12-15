import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import type { Photo } from '@/data/photos';
import { photoSource } from '@/lib/photo-files';
import { systemColors } from '@/lib/system-colors';

/** The car screen's photo gallery in the web preview. */
export function PhotoGallery({
  photos,
  onPressPhoto,
}: {
  photos: Photo[];
  onPressPhoto: (photoId: string) => void;
}) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const height = Math.round((width * 3) / 4);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width === 0) {
      return;
    }

    setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return (
    <View
      style={styles.gallery}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          style={{ width, height }}>
          {photos.map((photo) => (
            <Pressable
              key={photo.id}
              accessibilityRole="button"
              accessibilityLabel="Open photo"
              onPress={() => onPressPhoto(photo.id)}
              style={{ width, height }}>
              <Image
                source={photoSource(photo.file_path)}
                style={{
                  width,
                  height,
                  borderRadius: 10,
                  backgroundColor: systemColors.photoPlaceholder,
                }}
                contentFit="cover"
                transition={150}
              />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {photos.length > 1 ? (
        <View style={styles.dots}>
          {photos.map((photo, dotIndex) => (
            <View
              key={photo.id}
              style={[styles.dot, dotIndex === index && styles.dotActive]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gallery: {
    width: '100%',
  },
  dots: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(235, 235, 245, 0.35)',
  },
  dotActive: {
    backgroundColor: 'rgba(235, 235, 245, 0.9)',
  },
});
