import PlansClient from '@/components/PlansClient';
import { apiFetch } from '@/lib/api';
import { SITE_URL } from '@/lib/config';

// Plans are edited in Admin > Subscription; a change shows here within a minute.
export const revalidate = 60;

export async function generateMetadata() {
  return {
    title: 'Plans & Pricing | AllFlats',
    description: 'Choose an AllFlats plan to contact property owners with zero brokerage. Compare plans, contact credits and prices.',
    alternates: { canonical: `${SITE_URL}/plans/` },
  };
}

export default async function PlansPage() {
  const res = await apiFetch('/subscription/plans', { revalidate: 60 });
  return <PlansClient plans={res?.data || []} />;
}
