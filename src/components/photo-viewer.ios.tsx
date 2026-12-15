import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { deletePhoto, movePhoto, type Photo } from '@/data/photos';
import type { CarWithValues } from '@/data/repo';
import { useMutate, usePhotos } from '@/data/store';
import { confirmDeletePhoto } from '@/lib/confirm-delete';
import { photoSource } from '@/lib/photo-files';

/** Full-screen photo viewer on the phone, pushed from the car's gallery. */
export function PhotoViewer({
  car,
  photoId,
}: {
  car: CarWithValues;
  photoId: string;
}) {
  const router = useRouter();
  const mutate = useMutate();
  const photos = usePhotos(car.id);
  const listRef = useRef<FlatList<Photo>>(null);
  const [currentId, setCurrentId] = useState(photoId);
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

  const onMomentumScrollEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    if (size.width === 0) {
      return;
    }

    const index = Math.round(event.nativeEvent.contentOffset.x / size.width);
    const photo = photos[index];

    if (photo) {
      setCurrentId(photo.id);
    }
  };

  const makeCover = () => {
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
      <Stack.Screen
        options={{
          title: '',
          headerLargeTitle: false,
          headerBackVisible: false,
          headerTransparent: true,
          contentStyle: { backgroundColor: '#000000' },
        }}
      />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Done</Stack.Toolbar.Button>
      </Stack.Toolbar>
      {current ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="Photo options">
            <Stack.Toolbar.MenuAction
              disabled={currentIndex <= 0}
              onPress={makeCover}>
              Make cover photo
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction destructive onPress={requestDelete}>
              Delete photo
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}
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
            onMomentumScrollEnd={onMomentumScrollEnd}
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
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
});
