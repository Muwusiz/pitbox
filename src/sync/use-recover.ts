import { useRouter } from 'expo-router';
import { useState } from 'react';

import { formatHistoryDate } from '@/data/history';
import { useCars } from '@/data/store';
import { useRequest } from '@/lib/use-request';
import type { GarageSummary } from './protocol';
import { useSync } from './sync-provider';

/** "Changed Dec 15", below a garage's people. */
export function changedText(garage: GarageSummary): string {
  return `Changed ${formatHistoryDate(garage.changedAt)}`;
}

/** The steps of recovering a garage: the setup code finds it, then the owner takes it back. */
export function useRecover() {
  const router = useRouter();
  const { garage, findGarages, recover } = useSync();
  const carCount = useCars().length;
  const [setupCode, setCode] = useState('');
  const [garages, setGarages] = useState<GarageSummary[] | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [addMine, setAddMine] = useState(true);
  const { busy, error, run } = useRequest();
  const chosen = garages?.find((item) => item.id === chosenId);
  // Cars from the shared garage itself would end up in it twice.
  const cars = garage ? 0 : carCount;

  const find = () =>
    run(async () => {
      const all = await findGarages(setupCode);
      const found = garage ? all.filter((item) => item.id === garage.garage_id) : all;

      if (found.length === 0) {
        throw new Error('There is no shared garage to recover.');
      }

      setGarages(found);
      setChosenId(found[0].id);
    });

  const finish = () =>
    run(async () => {
      if (chosen) {
        await recover(chosen, setupCode, cars > 0 && addMine);
        router.back();
      }
    });

  return {
    setupCode,
    setSetupCode: (code: string) => {
      setCode(code);
      setGarages(null);
    },
    garages: garages ?? [],
    chosenId,
    setChosenId,
    cars,
    addMine,
    setAddMine,
    error,
    action: chosen ? (busy ? 'Recovering' : 'Recover') : busy ? 'Finding' : 'Find',
    ready: !busy && setupCode.trim() !== '',
    submit: chosen ? finish : find,
  };
}
