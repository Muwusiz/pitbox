import { GarageForm } from '@/components/garage-form';
import { useSync } from '@/sync/sync-provider';

/** Starting a shared garage in the web preview. */
export function ShareGarageForm() {
  const { share } = useSync();

  return <GarageForm action="Share" codeLabel="Setup code" submit={share} />;
}
