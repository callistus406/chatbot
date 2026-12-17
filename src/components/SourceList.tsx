import type { Citation } from "@/types/chat";

/** The pages a reply cites, one entry per URL. */
export function SourceList({ citations }: { citations: Citation[] }) {
  const sources = [...new Map(citations.map((c) => [c.url, c])).values()];
  if (sources.length === 0) return null;

  return (
    <section aria-label="Sources" className="mt-2 w-full min-w-0">
      <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Sources</h3>
      <ul className="mt-1 flex flex-wrap gap-2">
        {sources.map(({ url, title }) => {
          const domain = new URL(url).hostname.replace(/^www\./, "");
          return (
            <li key={url} className="max-w-full sm:max-w-xs">
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 flex-col justify-center rounded-lg border border-zinc-200 px-3 py-1.5 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                <span className="truncate text-sm">{title || domain}</span>
                <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">{domain}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
