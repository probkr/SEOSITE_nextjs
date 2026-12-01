import PlansClient from '@/components/PlansClient';
import JsonLd from '@/components/JsonLd';
import { apiFetch } from '@/lib/api';
import { SITE_URL } from '@/lib/config';
import { faqPageSchema } from '@/lib/schema';
import { PLANS_FAQ } from '@/lib/plansFaq';

// Plans are edited in Admin > Subscription; a change shows here within a minute.
export const revalidate = 60;

export async function generateMetadata() {
  return {
    title: 'Plans & Pricing | Contact Property Owners Directly | AllFlats',
    description: 'Compare AllFlats plans to contact property owners directly with zero brokerage. See contacts, validity and prices, and find flats for rent or sale without a broker.',
    alternates: { canonical: `${SITE_URL}/plans/` },
  };
}

export default async function PlansPage() {
  const res = await apiFetch('/subscription/plans', { revalidate: 60 });
  return (
    <>
      <JsonLd data={faqPageSchema(PLANS_FAQ)} />
      <PlansClient plans={res?.data || []} />
    </>
  );
}
