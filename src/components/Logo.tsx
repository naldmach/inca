import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  tone?: "dark" | "light";
  className?: string;
}

// Small house mark plus wordmark. Pure SVG so it needs no image file.
export default function Logo({ tone = "dark", className }: LogoProps) {
  const light = tone === "light";

  return (
    <Link
      href="/"
      className={cn("group flex items-center gap-2.5", className)}
      aria-label="InCA Homes home"
    >
      <span
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:-rotate-6",
          light ? "bg-white/10 ring-1 ring-white/20" : "bg-ink-800"
        )}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3.5 11 12 4l8.5 7"
            stroke="#f4cbbd"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6 9.5V20h12V9.5"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="14.5" r="2" fill="#df7f63" />
        </svg>
      </span>
      <span className="leading-none">
        <span
          className={cn(
            "block font-display text-xl font-semibold tracking-tight",
            light ? "text-white" : "text-ink-900"
          )}
        >
          InCA Homes
        </span>
        <span
          className={cn(
            "mt-1 block text-[10px] font-semibold uppercase tracking-[0.22em]",
            light ? "text-ink-200" : "text-primary-600"
          )}
        >
          Stays, booked direct
        </span>
      </span>
    </Link>
  );
}
