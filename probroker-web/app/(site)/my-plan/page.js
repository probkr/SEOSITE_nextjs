import MyPlanClient from '@/components/MyPlanClient';
import { SITE_URL } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return {
    title: 'My Plan | AllFlats',
    description: 'Your AllFlats plan, its end date, contacts left and features.',
    alternates: { canonical: `${SITE_URL}/my-plan/` },
    robots: { index: false, follow: false },
  };
}

export default function MyPlanPage() {
  return (
    <div className="container-px py-8 md:py-10 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">My Plan</h1>
        <p className="mt-1 text-sm text-gray-500">Your plan, when it ends, and how many contacts you have left.</p>
      </div>
      <MyPlanClient />
    </div>
  );
}
