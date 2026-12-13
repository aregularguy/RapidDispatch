import { AmbulancePanel } from "@/components/AmbulancePanel";
import { BookingBoard } from "@/components/BookingBoard";
import { CreateBookingForm } from "@/components/CreateBookingForm";
import { FleetSummary } from "@/components/FleetSummary";
import { TodaySummary } from "@/components/TodaySummary";

export default function DispatcherPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3 sm:px-6">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            Rapid<span className="text-red-600">Dispatch</span>
          </h1>
          <p className="text-xs text-gray-500">Hyderabad dispatch board</p>
        </div>
        <FleetSummary />
      </header>

      <main className="flex flex-1 flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-start">
        <aside className="flex w-full flex-col gap-4 lg:sticky lg:top-6 lg:w-80 lg:shrink-0">
          <CreateBookingForm />
          <TodaySummary />
          <AmbulancePanel />
        </aside>
        <section aria-label="Active bookings" className="min-w-0 flex-1">
          <BookingBoard />
        </section>
      </main>
    </div>
  );
}
