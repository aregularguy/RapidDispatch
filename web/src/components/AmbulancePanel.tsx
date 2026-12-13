"use client";

import { AMBULANCE_TYPE_STYLE } from "@/lib/display";
import { useAmbulances } from "@/lib/queries";
import { ErrorBox } from "./ErrorBox";
import { Skeleton } from "./Skeleton";

export function AmbulancePanel() {
  const { data, isPending, isError, error } = useAmbulances();

  return (
    <section aria-labelledby="ambulances-heading" className="rounded-md border border-gray-200 bg-white p-4 shadow-sm">
      <h2 id="ambulances-heading" className="font-semibold">
        Ambulances
      </h2>

      {isPending ? (
        <div aria-busy="true" className="mt-3 space-y-2">
          <Skeleton className="h-5" />
          <Skeleton className="h-5" />
          <Skeleton className="h-5" />
        </div>
      ) : isError && !data ? (
        <div className="mt-3">
          <ErrorBox message={error.message} />
        </div>
      ) : data && data.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">No ambulances in the fleet yet. Run the seed script.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100 text-sm">
          {[...(data ?? [])]
            .sort((a, b) => Number(a.status === "busy") - Number(b.status === "busy"))
            .map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 py-1.5">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={`h-2 w-2 rounded-full ${a.status === "available" ? "bg-emerald-500" : "bg-gray-400"}`}
                  />
                  <span className="font-mono text-xs">{a.vehicleNumber}</span>
                  <span className={`rounded px-1 text-[10px] font-semibold ${AMBULANCE_TYPE_STYLE[a.type]}`}>{a.type}</span>
                </span>
                <span className={`text-xs ${a.status === "available" ? "text-emerald-700" : "text-gray-500"}`}>
                  {a.status === "available" ? "Free" : "Busy"}
                </span>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
