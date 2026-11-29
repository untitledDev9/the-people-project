import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/LogoMark";
import { formatDate, formatNumber, pad } from "@/lib/format";
import { optimize, videoPoster } from "@/lib/media";
import type { PublicParticipant } from "@/types";

interface Stop {
  key: string;
  node: ReactNode;
  title: string;
  caption: string;
  href?: string;
}

const dot = (className: string) => <span className={`block size-3 rounded-full ${className}`} />;

function face(p: PublicParticipant) {
  const src = optimize(p.portraitUrl, 200) ?? videoPoster(p.videoUrl, 200);
  return (
    <span className="flex size-14 items-center justify-center overflow-hidden rounded-full bg-ash ring-2 ring-paper transition group-hover:ring-ember sm:size-20">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <span className="display text-2xl text-paper">{p.displayName.charAt(0).toUpperCase()}</span>
      )}
    </span>
  );
}

/** A smooth line through the points, in a 100 x 100 box that is stretched to fit. */
const road = (points: [number, number][]) =>
  points
    .map(([x, y], i) => {
      if (i === 0) return `M ${x} ${y}`;
      const [px, py] = points[i - 1];
      const mid = (px + x) / 2;
      return `C ${mid} ${py}, ${mid} ${y}, ${x} ${y}`;
    })
    .join(" ");

function Road({ stops, youAt, className }: { stops: Stop[]; youAt: number; className: string }) {
  // Evenly spaced left to right, weaving up and down. The finish sits high, like a summit.
  const points: [number, number][] = stops.map((_, i) => [
    9 + (82 * i) / (stops.length - 1),
    i === stops.length - 1 ? 28 : i % 2 ? 32 : 58,
  ]);

  return (
    <ol className={`relative h-48 sm:h-60 ${className}`}>
      <li aria-hidden className="absolute inset-0">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible" fill="none">
          <path d={road(points.slice(youAt))} className="stroke-paper/35" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={road(points.slice(0, youAt + 1))} className="animate-travel stroke-ember" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </li>
      {stops.map((s, i) => {
        const body = (
          <>
            <span className="flex size-14 items-center justify-center sm:size-20">{s.node}</span>
            <span className="mt-2 block w-full truncate text-xs font-medium text-paper sm:text-sm">{s.title}</span>
            <span className="block w-full truncate text-[10px] uppercase tracking-[0.14em] text-paper/55">{s.caption}</span>
          </>
        );
        return (
          <li key={s.key} className="absolute -mt-7 w-20 -translate-x-1/2 text-center sm:-mt-10 sm:w-28" style={{ left: `${points[i][0]}%`, top: `${points[i][1]}%` }}>
            <div className="animate-rise" style={{ animationDelay: `${300 + i * 160}ms` }}>
              {s.href ? (
                <Link href={s.href} className="group flex flex-col items-center">
                  {body}
                </Link>
              ) : (
                <div className="flex flex-col items-center">{body}</div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The whole project at a glance: where it started, the latest people met, the next (empty) place,
 * the coming milestone and the finish at 5,000.
 */
export function JourneyRoad({
  people,
  startDate,
  nextMilestone,
  target,
}: {
  /** Newest first, as the API returns them. */
  people: PublicParticipant[];
  startDate: string | null;
  nextMilestone: number | null;
  target: number;
}) {
  const start: Stop = {
    key: "start",
    node: dot("bg-ember ring-4 ring-ember/30"),
    title: "Start",
    caption: startDate ? formatDate(startDate, "short") : "Day one",
  };
  const faces = (count: number): Stop[] =>
    people
      .slice(0, count)
      .reverse()
      .map((p) => ({ key: `p${p.number}`, node: face(p), title: p.displayName, caption: `#${pad(p.number)}`, href: `/people/${pad(p.number)}` }));
  const you: Stop = {
    key: "you",
    node: (
      <span className="relative flex size-14 items-center justify-center sm:size-20">
        <span className="absolute inset-1 animate-ping rounded-full border border-ember [animation-duration:2.4s]" aria-hidden />
        <span className="display relative flex size-full items-center justify-center rounded-full border-2 border-dashed border-ember bg-ink text-3xl text-ember transition group-hover:bg-ember group-hover:text-ink sm:text-4xl">
          ?
        </span>
      </span>
    ),
    title: "You?",
    caption: "Next hello",
    href: "/#follow",
  };
  const milestone: Stop[] =
    nextMilestone && nextMilestone < target
      ? [{ key: "milestone", node: dot("border-2 border-paper/60 bg-ink"), title: formatNumber(nextMilestone), caption: "Next stop", href: "/#milestones" }]
      : [];
  const finish: Stop = {
    key: "finish",
    node: <LogoMark tone="light" className="size-12 rotate-3 sm:size-16" />,
    title: formatNumber(target),
    caption: "The goal",
  };

  const wide = [start, ...faces(4), you, ...milestone, finish];
  const narrow = [...faces(2), you, finish];
  // Before anyone is published a phone still needs the starting point.
  if (narrow.length < 3) narrow.unshift(start);

  return (
    <div role="group" aria-label={`The road to ${formatNumber(target)} people`}>
      <Road stops={narrow} youAt={narrow.indexOf(you)} className="sm:hidden" />
      <Road stops={wide} youAt={wide.indexOf(you)} className="hidden sm:block" />
    </div>
  );
}
