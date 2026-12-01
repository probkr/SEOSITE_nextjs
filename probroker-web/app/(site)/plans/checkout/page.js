import Link from 'next/link';
import CheckoutClient from '@/components/CheckoutClient';
import { apiFetch } from '@/lib/api';
import { SITE_URL } from '@/lib/config';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Review & Pay | AllFlats',
  alternates: { canonical: `${SITE_URL}/plans/` },
  robots: { index: false, follow: false },
};

// /plans/checkout?price=<PlanPricing id> -- the "Review & Pay" step after "Continue with <plan>".
export default async function CheckoutPage({ searchParams }) {
  const priceId = typeof searchParams?.price === 'string' ? searchParams.price : '';
  const res = priceId ? await apiFetch('/subscription/plans', { cache: 'no-store' }) : null;
  const plan = (res?.data || []).find((p) => p.pricing.some((pr) => pr.id === priceId));
  const price = plan?.pricing.find((pr) => pr.id === priceId);

  if (!plan || !price) {
    return (
      <div className="bg-primary-900 text-white -mb-16 pb-24">
        <div className="container-px py-20 text-center">
          <h1 className="text-2xl font-extrabold text-white">This plan is not available</h1>
          <p className="mt-2 text-white/60">It may have changed. Please pick a plan again.</p>
          <Link href="/plans" className="inline-block mt-6 rounded-lg bg-primary hover:bg-primary-600 px-6 py-3 font-bold">See plans</Link>
        </div>
      </div>
    );
  }
  return <CheckoutClient plan={plan} price={price} />;
}
