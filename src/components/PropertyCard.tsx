import Link from "next/link";
import Image from "next/image";
import { BedDouble, Bath, Users, MapPin } from "lucide-react";

export interface ListingSummary {
  id: number | string;
  title: string;
  location?: string | null;
  city?: string | null;
  price: number;
  guests?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  images?: { url: string; is_primary?: boolean; alt_text?: string | null }[];
}

interface PropertyCardProps {
  property: ListingSummary;
  priority?: boolean;
  // Extra query string for the link, e.g. the searched dates
  query?: string;
}

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export default function PropertyCard({ property, priority, query }: PropertyCardProps) {
  const primaryImage =
    property.images?.find((img) => img.is_primary) || property.images?.[0];
  const place = property.city || property.location;

  return (
    <Link
      href={`/properties/${property.id}${query ? `?${query}` : ""}`}
      className="group block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-4 focus-visible:ring-offset-sand-100"
    >
      <article className="card-hover h-full">
        <div className="relative aspect-[4/3] overflow-hidden bg-sand-200">
          {primaryImage ? (
            <Image
              src={primaryImage.url}
              alt={primaryImage.alt_text || property.title}
              fill
              priority={priority}
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-ink-400">
              Photos coming soon
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/35 to-transparent" />
          {place && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink-900 shadow-sm backdrop-blur">
              <MapPin className="h-3.5 w-3.5 text-primary-600" />
              {place}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-3 p-5">
          <h3 className="line-clamp-2 min-h-[3.25rem] font-display text-lg font-semibold leading-snug text-ink-900">
            {property.title}
          </h3>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600">
            {property.bedrooms != null && (
              <span className="inline-flex items-center gap-1.5">
                <BedDouble className="h-4 w-4 text-ink-400" />
                {property.bedrooms} {property.bedrooms === 1 ? "bed" : "beds"}
              </span>
            )}
            {property.bathrooms != null && (
              <span className="inline-flex items-center gap-1.5">
                <Bath className="h-4 w-4 text-ink-400" />
                {property.bathrooms} {property.bathrooms === 1 ? "bath" : "baths"}
              </span>
            )}
            {property.guests != null && (
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-ink-400" />
                {property.guests} guests
              </span>
            )}
          </div>

          <div className="flex items-end justify-between border-t border-sand-200 pt-3">
            <p className="text-gray-600">
              <span className="text-xl font-bold text-ink-900">
                {peso.format(property.price)}
              </span>{" "}
              <span className="text-sm">/ night</span>
            </p>
            <span className="text-sm font-semibold text-primary-600 transition-transform duration-300 group-hover:translate-x-1">
              View stay →
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}
