"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";

// "Request to book" button that keeps the dates and guests from a search
export default function BookLink({
  propertyId,
  className,
  children,
}: {
  propertyId: number | string;
  className?: string;
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    const from = new URLSearchParams(window.location.search);
    const keep = new URLSearchParams();
    for (const key of ["checkIn", "checkOut", "guests"]) {
      const value = from.get(key);
      if (value) keep.set(key, value);
    }
    setQuery(keep.toString());
  }, []);

  return (
    <Link
      href={`/properties/${propertyId}/book${query ? `?${query}` : ""}`}
      className={className}
    >
      {children}
    </Link>
  );
}
