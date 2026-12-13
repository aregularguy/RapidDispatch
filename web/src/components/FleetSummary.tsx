"use client";

import { useActiveBookings, useAmbulances } from "@/lib/queries";
import { useNow } from "@/lib/useNow";

/** Header line: how many ambulances are free, and how fresh the board is. */
export function FleetSummary() {
  const ambulances = useAmbulances();
  const bookings = useActiveBookings();
  const now = useNow(1000);

  if (!ambulances.data) {
    return ambulances.isError ? (
      <p role="alert" className="rounded bg-red-50 px-2 py-1 text-sm text-red-700">
        Fleet status unavailable: {ambulances.error.message}
      </p>
    ) : (
      <p className="text-sm text-gray-500" aria-busy="true">
        Loading fleet…
      </p>
    );
  }

  const free = ambulances.data.filter((a) => a.status === "available").length;
  const seconds = bookings.dataUpdatedAt && now !== null ? Math.max(0, Math.round((now - bookings.dataUpdatedAt) / 1000)) : null;

  return (
    <p className="text-sm text-gray-600">
      <span className={free === 0 ? "font-semibold text-red-700" : "font-semibold text-emerald-700"}>
        {free} of {ambulances.data.length}
      </span>{" "}
      ambulances free
      {seconds !== null && <span className="text-gray-400"> · updated {seconds}s ago</span>}
    </p>
  );
}
