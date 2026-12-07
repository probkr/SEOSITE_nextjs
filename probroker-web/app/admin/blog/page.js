import { adminFetchJson } from '@/lib/api';
import BlogBoard from '@/components/admin/BlogBoard';

export const dynamic = 'force-dynamic';

// GET /admin/blog → adminController.listBlogAdmin → MongoDB collection "blog_posts".
// The list comes without article bodies (see the controller), so this page stays fast.
export default async function BlogListPage() {
  let data;
  try {
    data = await adminFetchJson('/admin/blog');
  } catch (e) {
    data = { error: e.message };
  }
  const posts = Array.isArray(data) ? data : data.posts || [];
  return <BlogBoard posts={posts} error={data.error} />;
}
