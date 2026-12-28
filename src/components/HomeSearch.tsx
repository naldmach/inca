"use client";

import { useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, MapPin, Search, Users } from "lucide-react";
import { addDays, localToday, nightsBetween } from "@/lib/dates";

export type Place = {
  city: string;
  region: string;
  stays: number;
};

// Lower case with accents removed, so "paranaque" finds "Parañaque"
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const GUEST_OPTIONS = [
  { value: "1", label: "1 guest" },
  { value: "2", label: "2 guests" },
  { value: "3", label: "3 guests" },
  { value: "4", label: "4 guests" },
  { value: "5", label: "5+ guests" },
];

export default function HomeSearch({ places }: { places: Place[] }) {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [guests, setGuests] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const today = localToday();
  const [triedEmpty, setTriedEmpty] = useState(false);

  const matches = useMemo(() => {
    const q = fold(query);
    if (!q) return places;
    return places.filter(
      (p) => fold(p.city).includes(q) || fold(p.region).includes(q)
    );
  }, [query, places]);

  // The place the typed text names exactly, if any
  const chosen = useMemo(
    () => places.find((p) => fold(p.city) === fold(query)) ?? null,
    [query, places]
  );

  // With no listings to suggest from, any typed place is accepted
  const whereDone = places.length > 0 ? chosen !== null : query.trim() !== "";
  const guestsDone = guests !== "";
  const checkInDone = checkIn !== "" && checkIn >= today;
  const checkOutDone =
    checkOut !== "" && checkInDone && nightsBetween(checkIn, checkOut) >= 1;
  const datesDone = checkInDone && checkOutDone;
  const ready = whereDone && datesDone && guestsDone;

  function pick(place: Place) {
    setQuery(place.city);
    setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (!open || matches.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + matches.length) % matches.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(matches[Math.min(active, matches.length - 1)]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready) {
      setTriedEmpty(true);
      return;
    }
    const params = new URLSearchParams({
      city: chosen ? chosen.city : query.trim(),
      checkIn,
      checkOut,
      guests,
    });
    router.push(`/properties?${params.toString()}`);
  }

  const missing: string[] = [];
  if (!whereDone) missing.push("where you're going");
  if (!datesDone) missing.push("your dates");
  if (!guestsDone) missing.push("how many guests");

  let hint = "";
  if (!whereDone && query.trim() && places.length > 0 && missing.length === 1)
    hint = "Pick a place from the list so we can find stays there.";
  else if (checkIn && checkOut && checkInDone && !checkOutDone)
    hint = "Check-out has to be at least one night after check-in.";
  else if (missing.length > 0) {
    const list =
      missing.length === 1
        ? missing[0]
        : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
    hint = `Choose ${list}.`;
  } else {
    const n = nightsBetween(checkIn, checkOut);
    hint = `${n} ${n === 1 ? "night" : "nights"}`;
  }

  return (
    <div className="mt-10 max-w-5xl">
      <form
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-2 rounded-3xl bg-white p-2 shadow-lift md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]"
      >
        <div className="relative">
          <label
            className={`flex items-center rounded-2xl px-4 py-2 hover:bg-sand-50 ${
              triedEmpty && !whereDone ? "ring-2 ring-primary-300" : ""
            }`}
          >
            <MapPin className="mr-3 h-5 w-5 shrink-0 text-primary-600" />
            <span className="flex w-full flex-col">
              <span className="text-xs font-semibold text-ink-900">Where</span>
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                  setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 120)}
                onKeyDown={onKeyDown}
                placeholder="Search a city"
                className="w-full border-0 bg-transparent p-0 text-sm focus:ring-0"
              />
            </span>
          </label>

          {open && (
            <ul
              id={listId}
              role="listbox"
              className="absolute left-0 right-0 top-full z-30 mt-2 max-h-72 overflow-auto rounded-2xl bg-white py-2 shadow-lift ring-1 ring-sand-200 md:right-auto md:w-[22rem]"
            >
              {matches.length === 0 ? (
                <li className="px-4 py-3 text-sm text-ink-600">
                  {places.length === 0
                    ? "Type the city you're going to."
                    : "No stays there yet. Try another city."}
                </li>
              ) : (
                matches.map((place, i) => (
                  <li
                    key={place.city}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pick(place);
                    }}
                    onMouseEnter={() => setActive(i)}
                    className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 ${
                      i === active ? "bg-sand-100" : ""
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sand-100 text-primary-600">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold text-ink-900">
                        {place.city}
                      </span>
                      <span className="truncate text-xs text-ink-600">
                        {place.region} · {place.stays}{" "}
                        {place.stays === 1 ? "stay" : "stays"}
                      </span>
                    </span>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>

        <label
          className={`flex items-center rounded-2xl px-4 py-2 hover:bg-sand-50 lg:border-l lg:border-sand-200 ${
            triedEmpty && !checkInDone ? "ring-2 ring-primary-300" : ""
          }`}
        >
          <CalendarDays className="mr-3 h-5 w-5 shrink-0 text-primary-600" />
          <span className="flex w-full flex-col">
            <span className="text-xs font-semibold text-ink-900">Check in</span>
            <input
              type="date"
              min={today}
              value={checkIn}
              onChange={(e) => {
                const value = e.target.value;
                setCheckIn(value);
                // Keep check-out after check-in
                if (value && (!checkOut || nightsBetween(value, checkOut) < 1)) {
                  setCheckOut(addDays(value, 1));
                }
              }}
              className={`w-full border-0 bg-transparent p-0 text-sm focus:ring-0 ${
                checkIn ? "" : "text-ink-400"
              }`}
            />
          </span>
        </label>

        <label
          className={`flex items-center rounded-2xl px-4 py-2 hover:bg-sand-50 lg:border-l lg:border-sand-200 ${
            triedEmpty && !checkOutDone ? "ring-2 ring-primary-300" : ""
          }`}
        >
          <CalendarDays className="mr-3 h-5 w-5 shrink-0 text-primary-600" />
          <span className="flex w-full flex-col">
            <span className="text-xs font-semibold text-ink-900">Check out</span>
            <input
              type="date"
              min={checkIn ? addDays(checkIn, 1) : addDays(today, 1)}
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className={`w-full border-0 bg-transparent p-0 text-sm focus:ring-0 ${
                checkOut ? "" : "text-ink-400"
              }`}
            />
          </span>
        </label>

        <label
          className={`flex items-center rounded-2xl px-4 py-2 hover:bg-sand-50 lg:border-l lg:border-sand-200 ${
            triedEmpty && !guestsDone ? "ring-2 ring-primary-300" : ""
          }`}
        >
          <Users className="mr-3 h-5 w-5 shrink-0 text-primary-600" />
          <span className="flex w-full flex-col">
            <span className="text-xs font-semibold text-ink-900">Guests</span>
            <select
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
              className={`w-full border-0 bg-transparent p-0 text-sm focus:ring-0 ${
                guests ? "" : "text-ink-400"
              }`}
            >
              <option value="" disabled>
                Add guests
              </option>
              {GUEST_OPTIONS.map((o) => (
                <option key={o.value} value={o.value} className="text-ink-900">
                  {o.label}
                </option>
              ))}
            </select>
          </span>
        </label>

        <button
          type="submit"
          disabled={!ready}
          aria-disabled={!ready}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-600 px-7 py-4 md:col-span-2 lg:col-span-1 font-semibold text-white transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:bg-primary-300"
        >
          <Search className="h-5 w-5" />
          Search stays
        </button>
      </form>
      {hint && (
        <p className="mt-3 pl-2 text-sm text-white/85" aria-live="polite">
          {hint}
        </p>
      )}
    </div>
  );
}
