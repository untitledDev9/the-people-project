import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LogoMark } from "@/components/LogoMark";
import { ErrorState } from "@/components/ui/States";
import { safe } from "@/lib/safe";
import { STORY, STORY_HEADLINE, STORY_PROMISE } from "@/lib/story";
import { getSettings } from "@/services/public";

export const metadata: Metadata = {
  title: "My story",
  description: STORY_HEADLINE,
};

export default async function AboutPage() {
  const settings = await safe(getSettings());
  if (!settings) return <div className="container-x"><ErrorState /></div>;

  return (
    <div className="container-x py-14 sm:py-24">
      <p className="eyebrow">My story</p>
      <h1 className="display mt-3 max-w-4xl text-4xl leading-[1.05] sm:text-7xl">{STORY_HEADLINE}</h1>

      <div className="mt-14 grid gap-16 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {/* The story as a road: one line, one stop per chapter, ending at the logo. */}
          <ol className="relative space-y-12 before:absolute before:bottom-6 before:left-5 before:top-2 before:w-px before:bg-ember/50">
            {STORY.map((chapter, i) => (
              <li key={chapter.title} className="relative flex gap-6">
                <span className="display flex size-10 shrink-0 items-center justify-center rounded-full border border-ember bg-paper text-lg text-ember">
                  {i + 1}
                </span>
                <div>
                  <h2 className="display text-2xl leading-snug sm:text-3xl">{chapter.title}</h2>
                  <p className="mt-3 text-lg leading-relaxed text-ink/80">{chapter.full}</p>
                </div>
              </li>
            ))}
            <li className="relative flex gap-6">
              <LogoMark className="size-10 shrink-0" />
              <div>
                <p className="display text-2xl italic leading-snug sm:text-3xl">{STORY_PROMISE}</p>
                <Link href="/people" className="btn-solid mt-8">
                  Meet the people so far <ArrowRight className="size-4" />
                </Link>
              </div>
            </li>
          </ol>

          <div className="mt-20 border-t border-ink/15 pt-10">
            <p className="eyebrow">The project</p>
            <p className="display mt-3 text-2xl sm:text-3xl">{settings.tagline}</p>
            <div className="mt-6 space-y-5 leading-relaxed text-ink/80">
              {settings.aboutText.split(/\n{2,}/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </div>
        </div>

        <aside className="space-y-10 lg:col-span-4 lg:col-start-9">
          <div>
            <h2 className="eyebrow">Consent and privacy</h2>
            <p className="mt-3 leading-relaxed text-ink/80">
              Only people who have agreed to be shared appear on this site, and only the details they approved. If
              you want your profile removed, ask and it comes down.{" "}
              <Link href="/privacy" className="underline underline-offset-4 hover:text-ember">Read the privacy policy</Link>.
            </p>
          </div>
          <div>
            <h2 className="eyebrow">Follow along</h2>
            <p className="mt-3 leading-relaxed text-ink/80">
              New introductions are added as they happen. Browse{" "}
              <Link href="/people" className="underline underline-offset-4 hover:text-ember">the people</Link>, or follow
              the journey on social.
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {(["tiktok", "instagram", "youtube"] as const)
                .filter((k) => settings.socialLinks[k])
                .map((k) => (
                  <li key={k}>
                    <a
                      href={settings.socialLinks[k]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium capitalize underline underline-offset-4 hover:text-ember"
                    >
                      {k === "tiktok" ? "TikTok" : k === "youtube" ? "YouTube" : "Instagram"} ↗
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
