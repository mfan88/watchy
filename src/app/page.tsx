import { App } from "@/components/App";
import { getChannels } from "@/lib/data";

export const dynamic = "force-dynamic"; // per-request; upstream fetches are cached 90 s

export default async function Home() {
  const { channels, error, stale, updatedAt } = await getChannels();
  return <App initial={channels} initialError={error} initialStale={stale} initialUpdatedAt={updatedAt} />;
}
