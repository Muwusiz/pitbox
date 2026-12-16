import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useCars } from '@/data/store';
import { useRequest } from '@/lib/use-request';
import { findRecoveryCode } from './api';
import { useSync } from './sync-provider';

/** Becoming a garage's owner with its recovery code. */
export function useRecover() {
  const router = useRouter();
  const { garage, recover } = useSync();
  const carCount = useCars().length;
  const [code, setCode] = useState('');
  const [addMine, setAddMine] = useState(true);
  const { busy, error, run } = useRequest();
  // Cars from the shared garage itself would end up in it twice.
  const cars = garage ? 0 : carCount;

  return {
    code,
    setCode,
    cars,
    addMine,
    setAddMine,
    error,
    action: busy ? 'Recovering' : 'Recover',
    ready: !busy && findRecoveryCode(code) !== null,
    submit: () =>
      run(async () => {
        await recover(code, cars > 0 && addMine);
        router.back();
      }),
  };
}
