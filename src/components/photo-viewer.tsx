import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { deletePhoto, movePhoto, type Photo } from '@/data/photos';
import type { CarWithValues } from '@/data/repo';
import { useMutate, usePhotos } from '@/data/store';
import { confirmDeletePhoto } from '@/lib/confirm-delete';
import { photoSource } from '@/lib/photo-files';

/** Full-screen photo viewer in the web preview. */
export function PhotoViewer({
  car,
  photoId,
}: {
  car: CarWithValues;
  photoId: string;
}) {
  const router = useRouter();
  const mutate = useMutate();
  const insets = useSafeAreaInsets();
  const photos = usePhotos(car.id);
  const listRef = useRef<FlatList<Photo>>(null);
  const [currentId, setCurrentId] = useState(photoId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const current =
    photos.find((photo) => photo.id === currentId) ??
    photos.find((photo) => photo.id === photoId) ??
    photos[0];
  const currentIndex = current
    ? photos.findIndex((photo) => photo.id === current.id)
    : -1;

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;

    if (width !== size.width || height !== size.height) {
      setSize({ width, height });
    }
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (size.width === 0) {
      return;
    }

    const index = Math.round(event.nativeEvent.contentOffset.x / size.width);
    const photo = photos[index];

    if (photo) {
      setCurrentId((id) => (id === photo.id ? id : photo.id));
    }
  };

  const makeCover = () => {
    setMenuOpen(false);

    if (!current || currentIndex <= 0) {
      return;
    }

    const first = photos[0];

    mutate((db) => movePhoto(db, current.id, first.id));
    setCurrentId(current.id);
    requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({ index: 0, animated: false });
    });
  };

  const requestDelete = () => {
    setMenuOpen(false);

    if (!current) {
      return;
    }

    confirmDeletePhoto(() => {
      mutate((db) => deletePhoto(db, current.id));
      router.back();
    });
  };

  return (
    <>
      <Stack.Screen options={{ title: '', headerShown: false }} />
      <View style={styles.screen} onLayout={onLayout}>
        {photos.length > 0 && size.width > 0 && size.height > 0 ? (
          <FlatList
            ref={listRef}
            data={photos}
            keyExtractor={(photo) => photo.id}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.max(
              0,
              photos.findIndex((photo) => photo.id === photoId)
            )}
            getItemLayout={(_, index) => ({
              length: size.width,
              offset: size.width * index,
              index,
            })}
            onScroll={onScroll}
            scrollEventThrottle={16}
            renderItem={({ item }) => (
              <View style={{ width: size.width, height: size.height }}>
                <Image
                  source={photoSource(item.file_path)}
                  style={{ width: size.width, height: size.height }}
                  contentFit="contain"
                  transition={150}
                />
              </View>
            )}
          />
        ) : null}
        <View
          style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.back()}
            hitSlop={8}>
            <Text style={styles.headerAction}>Done</Text>
          </Pressable>
          {current ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Photo options"
              onPress={() => setMenuOpen((open) => !open)}
              hitSlop={8}>
              <Text style={styles.headerAction}>⋯</Text>
            </Pressable>
          ) : null}
        </View>
        {menuOpen && current ? (
          <View style={[styles.menu, { top: insets.top + 52 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: currentIndex <= 0 }}
              disabled={currentIndex <= 0}
              onPress={makeCover}
              style={({ pressed }) => [
                styles.menuRow,
                pressed && styles.pressed,
                currentIndex <= 0 && styles.disabled,
              ]}>
              <Text style={styles.menuLabel}>Make cover photo</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={requestDelete}
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}>
              <Text style={styles.destructiveLabel}>Delete photo</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  headerAction: {
    fontSize: 17,
    color: '#FFFFFF',
  },
  menu: {
    position: 'absolute',
    right: 16,
    zIndex: 3,
    minWidth: 190,
    borderRadius: 12,
    paddingVertical: 4,
    backgroundColor: '#1C1C1E',
  },
  menuRow: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.4,
  },
  menuLabel: {
    fontSize: 17,
    color: '#FFFFFF',
  },
  destructiveLabel: {
    fontSize: 17,
    color: '#FF453A',
  },
});
