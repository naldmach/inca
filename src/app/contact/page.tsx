import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Clock, Mail, MapPin, Phone } from "lucide-react";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Questions about a stay, a booking or hosting with InCA Homes? Send a message or reach us by email or phone.",
};

const inputClass =
  "w-full rounded-xl border border-sand-300 bg-sand-50 px-4 py-3 text-gray-900 placeholder:text-gray-400 transition focus:border-primary-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-200";

const labelClass = "mb-2 block text-sm font-semibold text-ink-800";

export default function ContactPage() {
  const channels = [
    {
      icon: Mail,
      title: "Email",
      lines: ["info@incahomes.com", "support@incahomes.com"],
    },
    {
      icon: Phone,
      title: "Phone",
      lines: ["+63 2 8123 4567", "+63 917 123 4567"],
    },
    {
      icon: MapPin,
      title: "Office",
      lines: ["Mandaluyong City, Metro Manila", "Philippines 1550"],
    },
  ];

  const hours = [
    { day: "Monday to Friday", time: "9:00 AM to 6:00 PM" },
    { day: "Saturday", time: "9:00 AM to 2:00 PM" },
    { day: "Sunday", time: "Closed" },
  ];

  return (
    <div className="min-h-screen">
      {/* Header band */}
      <section className="border-b border-sand-200 bg-gradient-to-b from-white to-sand-100">
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-14 sm:px-6 lg:px-8">
          <p className="eyebrow">Contact</p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold leading-tight text-ink-900 md:text-5xl">
            Questions before you book?{" "}
            <span className="italic text-primary-600 md:block">
              We&apos;re happy to help.
            </span>
          </h1>
          <p className="mt-4 max-w-xl text-lg text-gray-600">
            Ask about a unit, your dates, payment or hosting with us. You&apos;ll
            hear back from a real person.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-5">
          {/* Contact details */}
          <div className="space-y-4 lg:col-span-2">
            {channels.map((channel) => {
              const Icon = channel.icon;
              return (
                <div
                  key={channel.title}
                  className="flex items-start gap-4 rounded-2xl border border-sand-200 bg-white p-5 shadow-card"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink-800 text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-semibold text-ink-900">
                      {channel.title}
                    </h2>
                    {channel.lines.map((line) => (
                      <p key={line} className="text-gray-600">
                        {line}
                      </p>
                    ))}
                  </div>
                </div>
              );
            })}

            <div className="rounded-2xl bg-ink-800 p-6 text-white">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary-300" />
                <h2 className="font-display text-lg font-semibold">
                  Business hours
                </h2>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                {hours.map((row) => (
                  <div
                    key={row.day}
                    className="flex justify-between border-b border-white/10 pb-2 last:border-0 last:pb-0"
                  >
                    <dt className="text-ink-100">{row.day}</dt>
                    <dd className="font-semibold">{row.time}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <Link
              href="/properties"
              className="group flex items-center justify-between rounded-2xl border border-sand-300 bg-sand-50 p-5 font-semibold text-ink-800 transition hover:border-primary-300 hover:bg-white"
            >
              Browse available stays
              <ArrowRight className="h-5 w-5 text-primary-600 transition group-hover:translate-x-1" />
            </Link>
          </div>

          {/* Contact form */}
          <div className="lg:col-span-3">
            <div className="rounded-3xl border border-sand-200 bg-white p-6 shadow-lift sm:p-10">
              <h2 className="font-display text-2xl font-semibold text-ink-900 md:text-3xl">
                Send us a message
              </h2>
              <p className="mt-2 text-gray-600">
                Tell us which unit and dates you have in mind, if you know them.
              </p>

              <form className="mt-8 space-y-5">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div>
                    <label htmlFor="firstName" className={labelClass}>
                      First name
                    </label>
                    <input
                      type="text"
                      id="firstName"
                      name="firstName"
                      className={inputClass}
                      placeholder="Juan"
                    />
                  </div>
                  <div>
                    <label htmlFor="lastName" className={labelClass}>
                      Last name
                    </label>
                    <input
                      type="text"
                      id="lastName"
                      name="lastName"
                      className={inputClass}
                      placeholder="Dela Cruz"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="email" className={labelClass}>
                    Email
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    className={inputClass}
                    placeholder="you@example.com"
                  />
                </div>

                <div>
                  <label htmlFor="subject" className={labelClass}>
                    Subject
                  </label>
                  <input
                    type="text"
                    id="subject"
                    name="subject"
                    className={inputClass}
                    placeholder="Booking question, hosting, payment..."
                  />
                </div>

                <div>
                  <label htmlFor="message" className={labelClass}>
                    Message
                  </label>
                  <textarea
                    id="message"
                    name="message"
                    rows={6}
                    className={inputClass}
                    placeholder="Hi! I'd like to ask about..."
                  ></textarea>
                </div>

                <button type="submit" className="btn-primary w-full py-3.5 text-base">
                  Send message
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
