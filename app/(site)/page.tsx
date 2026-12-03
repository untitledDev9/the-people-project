import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { JourneyRoad } from "@/components/JourneyRoad";
import { LogoMark } from "@/components/LogoMark";
import { MomentCard } from "@/components/MomentCard";
import { PersonCard } from "@/components/PersonCard";
import { ProgressBar } from "@/components/ProgressBar";
import { TikTokButton } from "@/components/TikTokButton";
import { ErrorState, EmptyState } from "@/components/ui/States";
import { formatDate, formatNumber, pad } from "@/lib/format";
import { VideoSources } from "@/components/VideoSources";
import { optimize, videoPoster } from "@/lib/media";
import { safe } from "@/lib/safe";
import { STORY, STORY_HEADLINE, STORY_PROMISE } from "@/lib/story";
import { getLatest, getMoments, getSettings, getStats } from "@/services/public";

export default async function HomePage() {
  const [settings, stats, latest, moments] = await Promise.all([
    safe(getSettings()),
    safe(getStats()),
    safe(getLatest(8)),
    safe(getMoments({ limit: 3 })),
  ]);

  if (!settings || !stats) {
    return (
      <div className="container-x">
        <ErrorState message="The project data could not be loaded." />
      </div>
    );
  }

  // The bundled demo picture is only a placeholder, so the hero shows its own artwork instead.
  const heroImg = settings.heroImageUrl?.includes("/demo/") ? null : optimize(settings.heroImageUrl, 1400);
  const videos = (latest ?? []).filter((p) => p.videoUrl).slice(0, 3);
  const socials = [
    { label: "TikTok", href: settings.socialLinks.tiktok },
    { label: "Instagram", href: settings.socialLinks.instagram },
    { label: "YouTube", href: settings.socialLinks.youtube },
  ].filter((s) => s.href);

  return (
    <>
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-ink text-paper">
        {heroImg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={heroImg} alt="" fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover opacity-25" />
        )}
        {/* A faint map grid with a warm glow where the road leads. */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_1px_1px,rgb(243_239_230/0.13)_1px,transparent_0)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,transparent,black_45%,black)]"
        />
        <div aria-hidden className="absolute -right-40 bottom-0 -z-10 size-[38rem] rounded-full bg-ember/25 blur-[120px]" />

        <div className="container-x flex min-h-[calc(100svh-4rem)] flex-col justify-between gap-10 py-10 sm:py-12">
          <div className="flex animate-rise items-center gap-4">
            <LogoMark tone="light" className="size-12 shrink-0 sm:size-14" />
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-paper/70">{settings.brandName}</p>
          </div>

          <div className="grid items-end gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1 className="display animate-rise text-[2.6rem] leading-[0.98] [animation-delay:80ms] sm:text-6xl xl:text-7xl">
                {settings.projectName.toUpperCase()}
              </h1>
              <p className="display mt-4 animate-rise text-xl italic text-paper/85 [animation-delay:160ms] sm:text-2xl">
                “{settings.tagline}”
              </p>
              {/* Left out on phones so the road shows sooner. */}
              <p className="mt-4 hidden max-w-xl animate-rise text-base leading-relaxed text-paper/70 [animation-delay:240ms] sm:block">
                {settings.description}
              </p>
            </div>
            <div className="animate-rise [animation-delay:320ms] lg:col-span-5">
              <p className="display flex items-baseline gap-3 leading-none tabular-nums lg:justify-end">
                <span className="text-[5rem] sm:text-[8rem]">{pad(stats.total)}</span>
                <span className="text-2xl text-paper/50 sm:text-4xl">/ {stats.target}</span>
              </p>
              <div className="mt-4">
                <ProgressBar percent={stats.percent} tone="light" label="Project progress" />
                <p className="mt-3 text-xs uppercase tracking-[0.22em] text-paper/60 lg:text-right">
                  {stats.total === 0
                    ? "The journey is about to begin"
                    : `${formatNumber(stats.total)} unique ${stats.total === 1 ? "person" : "people"} met · ${stats.percent}% complete`}
                </p>
              </div>
            </div>
          </div>

          <JourneyRoad people={latest ?? []} startDate={stats.startDate} nextMilestone={stats.nextMilestone} target={stats.target} />

          <div className="flex animate-rise flex-col gap-3 [animation-delay:400ms] sm:flex-row">
            <Link href="/people" className="btn-light">
              Explore the People <ArrowRight className="size-4" />
            </Link>
            <Link href="/#follow" className="btn-outline-light">
              Follow the Journey
            </Link>
          </div>
        </div>
      </section>

      {/* THE JOURNEY */}
      <section className="container-x py-24 sm:py-36">
        <p className="eyebrow">Why I started</p>
        <h2 className="display mt-4 max-w-4xl text-4xl leading-[1.08] sm:text-6xl">{STORY_HEADLINE}</h2>
        <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {STORY.map((chapter, i) => (
            <li key={chapter.title} className="border-t border-ink/20 pt-5">
              <span className="display text-3xl text-ember">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="display mt-3 text-2xl leading-snug">{chapter.title}</h3>
              <p className="mt-3 leading-relaxed text-ink/75">{chapter.short}</p>
            </li>
          ))}
        </ol>
        <blockquote className="display mt-16 max-w-3xl border-l-2 border-ember pl-6 text-2xl italic leading-snug sm:text-3xl">
          {STORY_PROMISE}
        </blockquote>
        <Link href="/about" className="mt-10 inline-flex items-center gap-2 text-sm font-medium underline underline-offset-8 hover:text-ember">
          Read the full story <ArrowRight className="size-4" />
        </Link>
      </section>

      {/* LATEST PEOPLE */}
      <section className="bg-sand/60 py-20 sm:py-28">
        <div className="container-x">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Latest introductions</p>
              <h2 className="display mt-3 text-4xl sm:text-6xl">Meet the people</h2>
            </div>
            <Link href="/people" className="hidden items-center gap-2 text-sm font-medium underline underline-offset-8 hover:text-ember sm:inline-flex">
              View everyone <ArrowRight className="size-4" />
            </Link>
          </div>

          <div className="mt-12">
            {latest === null ? (
              <ErrorState message="The latest people could not be loaded." />
            ) : latest.length === 0 ? (
              <EmptyState title="The first introduction is coming.">
                No one has been published yet. When the first person says yes, they&apos;ll appear here.
              </EmptyState>
            ) : (
              <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-4">
                {latest.map((p, i) => (
                  <PersonCard key={p.number} person={p} index={i} />
                ))}
              </div>
            )}
          </div>
          <Link href="/people" className="btn-outline mt-12 sm:hidden">
            View everyone
          </Link>
        </div>
      </section>

      {/* PROGRESS */}
      <section className="container-x py-24 sm:py-32">
        <p className="eyebrow">Progress</p>
        <dl className="mt-10 grid grid-cols-2 gap-y-12 lg:grid-cols-4">
          <Stat label="People met" value={formatNumber(stats.total)} />
          <Stat label="Remaining" value={formatNumber(stats.remaining)} />
          <Stat label="Completed" value={`${stats.percent}%`} />
          <Stat label="Latest milestone" value={stats.latestMilestone ? formatNumber(stats.latestMilestone) : "—"} />
        </dl>
        <dl className="mt-14 grid grid-cols-2 gap-y-6 border-t border-ink/15 pt-8 text-sm sm:grid-cols-4">
          <Meta label="Events attended" value={String(stats.events)} />
          <Meta label="Locations visited" value={String(stats.locations)} />
          <Meta label="Latest participant" value={stats.latestNumber ? `#${pad(stats.latestNumber)}` : "—"} />
          <Meta label="Started" value={stats.startDate ? formatDate(stats.startDate) : "—"} />
        </dl>
      </section>

      {/* MILESTONES */}
      <section id="milestones" className="scroll-mt-20 bg-ink py-24 text-paper sm:py-32">
        <div className="container-x">
          <p className="eyebrow text-paper/50">Milestones</p>
          <h2 className="display mt-3 text-4xl sm:text-6xl">The road to 5,000</h2>
          <ol className="mt-14 divide-y divide-paper/15 border-y border-paper/15">
            {stats.milestones.map((m) => {
              const done = stats.total >= m;
              const isNext = stats.nextMilestone === m;
              return (
                <li key={m} className="flex items-center justify-between gap-4 py-6 sm:py-8">
                  <span className={`display text-4xl tabular-nums sm:text-6xl ${done ? "" : "text-paper/35"}`}>
                    {pad(m)} <span className="text-paper/40">/ {formatNumber(stats.target)}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-4 py-1.5 text-[11px] uppercase tracking-[0.2em] ${
                      done ? "border-paper bg-paper text-ink" : isNext ? "border-paper/60 text-paper" : "border-paper/20 text-paper/40"
                    }`}
                  >
                    {done ? "Reached" : isNext ? `${formatNumber(m - stats.total)} to go` : "Upcoming"}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* BEHIND THE JOURNEY */}
      <section className="container-x py-24 sm:py-32">
        <p className="eyebrow">Behind the journey</p>
        <h2 className="display mt-3 text-4xl sm:text-6xl">Moments from the road</h2>
        <div className="mt-12">
          {moments?.items.length ? (
            <>
              <div className="grid gap-x-8 gap-y-12 md:grid-cols-3">
                {moments.items.map((m) => (
                  <MomentCard key={m.id} moment={m} tiktok={settings.socialLinks.tiktok} />
                ))}
              </div>
              <Link href="/moments" className="mt-12 inline-flex items-center gap-2 text-sm font-medium underline underline-offset-8 hover:text-ember">
                See all moments <ArrowRight className="size-4" />
              </Link>
            </>
          ) : videos.length === 0 ? (
            <EmptyState title="Videos are on their way.">
              Short clips and memorable moments will appear here as people share them.
            </EmptyState>
          ) : (
            <div className="grid gap-8 md:grid-cols-3">
              {videos.map((p) => (
                <figure key={p.number}>
                  <div className="flex gap-3">
                    <video
                      controls
                      playsInline
                      preload="none"
                      poster={videoPoster(p.videoUrl, 640) ?? undefined}
                      className="aspect-[4/5] min-w-0 flex-1 bg-ink object-cover"
                      aria-label={`Video with ${p.displayName}`}
                    >
                      <VideoSources url={p.videoUrl} />
                    </video>
                    <TikTokButton href={settings.socialLinks.tiktok} />
                  </div>
                  <figcaption className="mt-3 text-sm">
                    <Link href={`/people/${pad(p.number)}`} className="underline underline-offset-4 hover:text-ember">
                      #{pad(p.number)} {p.displayName}
                    </Link>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CTA */}
      <section id="follow" className="scroll-mt-20 bg-sand py-24 sm:py-32">
        <div className="container-x text-center">
          <h2 className="display mx-auto max-w-3xl text-5xl leading-[1.05] sm:text-7xl">Could you be one of the 5,000?</h2>
          <p className="mx-auto mt-6 max-w-xl text-lg text-ink/70">
            Follow the journey as it happens, and if we cross paths in real life, come say hello. Nobody needs an
            introduction.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {socials.map((s) => (
              <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" className="btn-solid">
                {s.label} ↗
              </a>
            ))}
            <Link href="/contact" className="btn-outline">
              Get in touch
            </Link>
          </div>
          {socials.length === 0 && (
            <p className="mt-6 text-sm text-stone">Social links will be added here soon.</p>
          )}
        </div>
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="display mt-2 text-6xl tabular-nums sm:text-8xl">{value}</dd>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-stone">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
