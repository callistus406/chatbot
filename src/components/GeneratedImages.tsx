import { Download } from "lucide-react";
import Image from "next/image";
import type { MessageImage } from "@/types/chat";

export function GeneratedImages({ images }: { images: MessageImage[] }) {
  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      {images.map(({ id, prompt }) => (
        <figure key={id} className="flex flex-col items-start gap-1">
          <Image
            src={`/api/images/${id}`}
            alt={prompt}
            width={1024}
            height={1024}
            // Served by our own API at its final size, so there is nothing to optimize.
            unoptimized
            className="h-auto w-full rounded-xl border border-zinc-200 dark:border-zinc-800"
          />
          <a
            href={`/api/images/${id}`}
            download={`image-${id}.jpg`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <Download className="size-4" />
            Download
          </a>
        </figure>
      ))}
    </div>
  );
}
