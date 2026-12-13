"use client";

import { useTodaySummary } from "@/lib/queries";
import { ErrorBox } from "./ErrorBox";
import { Skeleton } from "./Skeleton";

interface StatProps {
  label: string;
  value: number | string;
}

function Stat({ label, value }: StatProps) {
  return (
    <div className="rounded bg-gray-50 px-2 py-1.5">
      <dt className="text-[11px] text-gray-500">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** Today's numbers from GET /summary/daily: bookings by outcome and average time to pickup. */
export function TodaySummary() {
  const { data, isPending, isError, error } = useTodaySummary();

  return (
    <section aria-labelledby="today-heading" className="rounded-md border border-gray-200 bg-white p-4 shadow-sm">
      <h2 id="today-heading" className="font-semibold">
        Today
      </h2>

      {isPending ? (
        <div aria-busy="true" className="mt-3 grid grid-cols-2 gap-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : isError && !data ? (
        <div className="mt-3">
          <ErrorBox message={error.message} />
        </div>
      ) : data && data.totalBookings === 0 ? (
        <p className="mt-2 text-sm text-gray-500">No bookings yet today.</p>
      ) : data ? (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Bookings" value={data.totalBookings} />
            <Stat
              label="Avg time to pickup"
              value={data.averageMinutesToPickup === null ? "–" : `${data.averageMinutesToPickup} min`}
            />
            <Stat label="Completed" value={data.byStatus.completed} />
            <Stat label="Cancelled" value={data.byStatus.cancelled} />
          </dl>
          <p className="mt-2 text-[11px] text-gray-400">
            Average over {data.tripsReachedPickup} trip{data.tripsReachedPickup === 1 ? "" : "s"} that reached the
            patient. Day in India time.
          </p>
        </>
      ) : null}
    </section>
  );
}
