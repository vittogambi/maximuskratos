import { redirect } from 'next/navigation';

/** Lab retired from the published product surface; keep a clean exit to Admin without removing historical data. */
export default function RetiredLabLayout() {
  redirect('/admin');
}
