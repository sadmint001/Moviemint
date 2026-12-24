import { usePageTitle } from '../lib/format';

interface StaticPageProps {
  title: string;
  eyebrow: string;
  body: string;
}

export default function StaticPage({ title, eyebrow, body }: StaticPageProps) {
  usePageTitle(title);

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-28 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-mint-400">{eyebrow}</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        {title}
      </h1>
      <div className="mt-6 rounded-2xl bg-white/[0.03] p-6 text-sm leading-relaxed text-fog-300 ring-1 ring-white/[0.06]">
        {body}
      </div>
    </div>
  );
}
