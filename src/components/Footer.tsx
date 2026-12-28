"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/Logo";

const links = [
  { href: "/properties", label: "Browse stays" },
  { href: "/become-a-host", label: "Become a host" },
  { href: "/contact", label: "Contact" },
  { href: "/login", label: "Log in" },
];

export default function Footer() {
  const pathname = usePathname();

  // The listing wizard is a focused full-screen flow, like the navbar rule
  if (pathname.startsWith("/become-a-host/start")) {
    return null;
  }

  return (
    <footer className="bg-ink-900 text-ink-100">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo tone="light" />
            <p className="mt-5 text-sm leading-relaxed text-ink-200">
              Comfortable condos in Metro Manila and Pampanga. Book straight
              with the host, with no middleman in between.
            </p>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-3 text-sm">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-ink-100 transition-colors hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-12 border-t border-white/10 pt-6 text-xs text-ink-300">
          © {new Date().getFullYear()} InCA Homes
        </div>
      </div>
    </footer>
  );
}
