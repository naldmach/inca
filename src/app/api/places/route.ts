import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// Photon is a free OpenStreetMap search that allows type-ahead use without a
// key. Requests go through this route so the browser only talks to our own
// site, and the bounding box keeps results inside the Philippines.
const PHOTON_URL = "https://photon.komoot.io/api/";
const PH_BBOX = "116.9,4.5,126.7,21.2";

export interface PlaceSuggestion {
  label: string;
  street: string;
  city: string;
  province: string;
  latitude: number | null;
  longitude: number | null;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

// Independent cities that OSM files under no province
const CITY_PROVINCE: Record<string, string> = {
  angeles: "Pampanga",
  olongapo: "Zambales",
  baguio: "Benguet",
  "cebu city": "Cebu",
  cebu: "Cebu",
  "lapu-lapu": "Cebu",
  mandaue: "Cebu",
  "davao city": "Davao del Sur",
  davao: "Davao del Sur",
  "iloilo city": "Iloilo",
  bacolod: "Negros Occidental",
  "cagayan de oro": "Misamis Oriental",
  "general santos": "South Cotabato",
  "zamboanga city": "Zamboanga del Sur",
  "puerto princesa": "Palawan",
  lucena: "Quezon",
  naga: "Camarines Sur",
  "tacloban": "Leyte",
};

/**
 * In OSM's Philippine data "county" is usually the province and "state" the
 * region. Metro Manila is split into districts with no province, and some
 * cities sit under no province at all. When none of these give a clear
 * province the field is left for the host to type.
 */
function provinceFor(city: string, county: string, state: string): string {
  if (/manila district|metro manila|national capital/i.test(`${county} ${state}`)) {
    return "Metro Manila";
  }
  if (county && !/district/i.test(county)) return county;
  return CITY_PROVINCE[city.toLowerCase()] || "";
}

function toSuggestion(feature: PhotonFeature): PlaceSuggestion | null {
  const p = feature.properties || {};
  if (text(p.countrycode).toUpperCase() !== "PH") return null;

  const name = text(p.name);
  const houseNumber = text(p.housenumber);
  const streetName = text(p.street);
  const streetLine = [houseNumber, streetName].filter(Boolean).join(" ");
  // A named building ("Rockwell Center") reads better than a bare street
  const street = [name, streetLine].filter((part, i, all) => part && all.indexOf(part) === i).join(", ");

  const city = text(p.city) || text(p.town) || text(p.locality) || text(p.district);
  const province = provinceFor(city, text(p.county), text(p.state));

  if (!street && !city) return null;

  const [lon, lat] = feature.geometry?.coordinates || [];
  const label = [street, city, province].filter((part, i, all) => part && all.indexOf(part) === i).join(", ");

  return {
    label,
    street: street || city,
    city,
    province,
    latitude: typeof lat === "number" ? lat : null,
    longitude: typeof lon === "number" ? lon : null,
  };
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 120);
  if (q.length < 3) {
    return NextResponse.json({ suggestions: [] });
  }

  const limited = await enforceRateLimit(request, "places", 60, 60);
  if (limited) return limited;

  const url = `${PHOTON_URL}?q=${encodeURIComponent(q)}&limit=8&lang=en&bbox=${PH_BBOX}`;

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "InCA Homes listing form" },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return NextResponse.json({ suggestions: [] });
    }

    const data = (await response.json()) as { features?: PhotonFeature[] };
    const seen = new Set<string>();
    const suggestions = (data.features || [])
      .map(toSuggestion)
      .filter((s): s is PlaceSuggestion => {
        if (!s || seen.has(s.label)) return false;
        seen.add(s.label);
        return true;
      })
      .slice(0, 5);

    return NextResponse.json({ suggestions });
  } catch {
    // Suggestions are a convenience; typing the address by hand still works
    return NextResponse.json({ suggestions: [] });
  }
}
