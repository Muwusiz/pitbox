import { GarageForm } from '@/components/garage-form';
import { useCars } from '@/data/store';
import { useSync } from '@/sync/sync-provider';

/** Joining a shared garage in the web preview. */
export function JoinGarageForm({ code }: { code?: string }) {
  const { join } = useSync();
  const cars = useCars().length;

  return (
    <GarageForm
      action="Join"
      codeLabel="Invite code"
      initialCode={code}
      choice={cars > 0 ? `Add my cars to it (${cars})` : undefined}
      submit={(name, invite, addMine) => join(invite, name, cars > 0 && addMine)}
    />
  );
}
