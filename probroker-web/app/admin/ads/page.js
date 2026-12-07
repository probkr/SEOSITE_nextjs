import { adminFetchJson } from '@/lib/api';
import AdsBoard from '@/components/admin/AdsBoard';

export const dynamic = 'force-dynamic';

// GET /admin/ads → adsController.listAds → MongoDB collection "ads".
export default async function AdsPage() {
  let data;
  try {
    data = await adminFetchJson('/admin/ads');
  } catch (e) {
    data = { error: e.message };
  }
  const ads = Array.isArray(data) ? data : data.ads || [];
  return <AdsBoard ads={ads} error={data.error} />;
}
