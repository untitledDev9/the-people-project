import type { Metadata } from "next";
import Link from "next/link";
import { MomentCard } from "@/components/MomentCard";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { safe } from "@/lib/safe";
import { getMoments, getSettings } from "@/services/public";

export const metadata: Metadata = {
  title: "Behind the scenes",
  description: "Short clips and little moments from the road to 5,000 people.",
};

export default async function MomentsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const [data, settings] = await Promise.all([safe(getMoments({ page, limit: 12 })), safe(getSettings())]);

  return (
    <div className="container-x py-14 sm:py-24">
      <p className="eyebrow">Behind the scenes</p>
      <h1 className="display mt-3 text-5xl leading-[1.02] sm:text-7xl">Little moments</h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink/75">
        Short clips and bits from the road: what happens around the introductions.
      </p>

      <div className="mt-14">
        {!data ? (
          <ErrorState message="The moments could not be loaded." />
        ) : data.items.length === 0 ? (
          <EmptyState title="Nothing here yet.">The first clips are on their way.</EmptyState>
        ) : (
          <>
            <div className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((m) => (
                <MomentCard key={m.id} moment={m} tiktok={settings?.socialLinks.tiktok} />
              ))}
            </div>
            {data.totalPages > 1 && (
              <nav aria-label="Pages" className="mt-16 flex items-center justify-between gap-4">
                {page > 1 ? <Link href={`/moments?page=${page - 1}`} className="btn-outline">← Newer</Link> : <span />}
                <span className="text-sm text-stone">Page {data.page} of {data.totalPages}</span>
                {page < data.totalPages ? <Link href={`/moments?page=${page + 1}`} className="btn-outline">Older →</Link> : <span />}
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}
