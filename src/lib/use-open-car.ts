import { useRouter } from 'expo-router';

/** Closes the sheet this is used in and opens a car in the Garage tab. */
export function useOpenCar(): (carId: string) => void {
  const router = useRouter();

  return (carId) => {
    router.back();
    router.push(`/car/${carId}`, { withAnchor: true });
  };
}
