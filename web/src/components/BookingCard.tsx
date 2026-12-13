"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { assignAmbulance, changeStatus } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { ACTION_LABEL, AMBULANCE_TYPE_STYLE, PRIORITY_STYLE, maskPhone, timeSince } from "@/lib/display";
import type { Booking, BookingStatus } from "@/types/api";
import { ErrorBox } from "./ErrorBox";

interface BookingCardProps {
  booking: Booking;
  /** Null until the browser has the time (see useNow). */
  now: number | null;
}

export function BookingCard({ booking, now }: BookingCardProps) {
  const queryClient = useQueryClient();

  // One mutation per card: assigning goes to /assign, every other move is a PATCH with an explicit target.
  const action = useMutation({
    mutationFn: (target: BookingStatus) =>
      target === "assigned" ? assignAmbulance(booking.id) : changeStatus(booking.id, target),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.allBookings }),
        queryClient.invalidateQueries({ queryKey: queryKeys.allAmbulances }),
      ]),
  });

  const priority = PRIORITY_STYLE[booking.priority];
  const forward = booking.allowedNext.filter((s) => s !== "cancelled");
  const canCancel = booking.allowedNext.includes("cancelled");
  const unassignedCritical = booking.priority === "critical" && booking.status === "requested";

  function run(target: BookingStatus) {
    if (target === "cancelled" && !window.confirm(`Cancel the booking for ${booking.patientName}?`)) return;
    action.mutate(target);
  }

  return (
    <article
      className={`rounded-md border border-l-4 border-gray-200 bg-white p-3 shadow-sm ${priority.card} ${
        unassignedCritical ? "ring-2 ring-red-500" : ""
      }`}
      aria-label={`${priority.label} booking for ${booking.patientName}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-medium">{booking.patientName}</h3>
          <p className="text-xs text-gray-500">{maskPhone(booking.phone)}</p>
        </div>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold ${priority.badge}`}>
          {priority.label}
        </span>
      </div>

      <dl className="mt-2 space-y-0.5 text-xs text-gray-600">
        <div className="flex gap-1">
          <dt className="sr-only">Destination</dt>
          <dd className="truncate">→ {booking.destinationHospital}</dd>
        </div>
        {now !== null && (
          <div className="flex gap-1">
            <dt>Requested</dt>
            <dd>{timeSince(booking.createdAt, now)}</dd>
          </div>
        )}
        {booking.ambulance && (
          <div className="flex items-center gap-1.5 pt-1">
            <dt className="sr-only">Ambulance</dt>
            <dd className="font-mono text-gray-800">{booking.ambulance.vehicleNumber}</dd>
            <dd className={`rounded px-1 text-[10px] font-semibold ${AMBULANCE_TYPE_STYLE[booking.ambulance.type]}`}>
              {booking.ambulance.type}
            </dd>
            {booking.etaMinutes !== null && booking.status === "assigned" && (
              <dd className="text-gray-600">ETA {booking.etaMinutes} min</dd>
            )}
          </div>
        )}
      </dl>

      {action.isError && (
        <div className="mt-2">
          <ErrorBox message={action.error.message} />
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {forward.map((target) => (
          <button
            key={target}
            type="button"
            onClick={() => run(target)}
            disabled={action.isPending}
            className="rounded bg-gray-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {action.isPending && action.variables === target ? "Working…" : ACTION_LABEL[target]}
          </button>
        ))}
        {canCancel && (
          <button
            type="button"
            onClick={() => run("cancelled")}
            disabled={action.isPending}
            className="rounded border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {action.isPending && action.variables === "cancelled" ? "Cancelling…" : ACTION_LABEL.cancelled}
          </button>
        )}
      </div>
    </article>
  );
}
