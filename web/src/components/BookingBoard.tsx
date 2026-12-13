"use client";

import { BOARD_STATUSES } from "@/lib/api";
import { STATUS_ACCENT, STATUS_LABEL } from "@/lib/display";
import { useActiveBookings } from "@/lib/queries";
import { useNow } from "@/lib/useNow";
import type { Booking, BookingStatus } from "@/types/api";
import { BookingCard } from "./BookingCard";
import { ErrorBox } from "./ErrorBox";
import { Skeleton } from "./Skeleton";

/** Bookings arrive sorted critical -> urgent -> normal, oldest first; grouping keeps that order. */
function groupByStatus(bookings: Booking[]): Record<BookingStatus, Booking[]> {
  const groups = Object.fromEntries(BOARD_STATUSES.map((s) => [s, [] as Booking[]])) as Record<
    BookingStatus,
    Booking[]
  >;
  for (const b of bookings) groups[b.status]?.push(b);
  return groups;
}

export function BookingBoard() {
  const { data, isPending, isError, error } = useActiveBookings();
  const now = useNow(30_000);

  if (isPending) {
    return (
      <div aria-busy="true" aria-label="Loading bookings" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {BOARD_STATUSES.map((s) => (
          <div key={s} className="space-y-2">
            <Skeleton className="h-6" />
            <Skeleton className="h-28" />
          </div>
        ))}
      </div>
    );
  }

  if (isError && !data) {
    return <ErrorBox title="Can't load bookings" message={error.message} />;
  }

  const bookings = data?.data ?? [];
  const groups = groupByStatus(bookings);

  return (
    <div className="space-y-3">
      {isError && <ErrorBox title="Live updates paused" message={`${error.message} Showing the last data received.`} />}
      {data && data.total > data.data.length && (
        <p className="text-xs text-amber-800">
          Showing {data.data.length} of {data.total} active bookings.
        </p>
      )}

      {bookings.length === 0 ? (
        <div className="rounded-md border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
          <p className="font-medium text-gray-700">No active bookings</p>
          <p>Create one with the form when a call comes in.</p>
        </div>
      ) : (
        // Columns scroll sideways on small screens instead of being squashed.
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <div className="grid min-w-[1100px] grid-cols-5 gap-3 xl:min-w-0">
            {BOARD_STATUSES.map((status) => (
              <div key={status} className="flex flex-col gap-2">
                <h2
                  className={`flex items-center justify-between border-b-2 pb-1 text-sm font-semibold ${STATUS_ACCENT[status]}`}
                >
                  {STATUS_LABEL[status]}
                  <span className="rounded-full bg-gray-100 px-2 text-xs text-gray-600">{groups[status].length}</span>
                </h2>
                {groups[status].map((b) => (
                  <BookingCard key={b.id} booking={b} now={now} />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
