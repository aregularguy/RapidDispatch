// Labels and colours in one place so the board, cards and form stay consistent.
import type { AmbulanceType, BookingStatus, Priority } from "@/types/api";

export const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: "Waiting",
  assigned: "Assigned",
  en_route: "En route",
  at_pickup: "At pickup",
  to_hospital: "To hospital",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Text on the button that moves a booking to this status. */
export const ACTION_LABEL: Record<BookingStatus, string> = {
  requested: "Reopen",
  assigned: "Assign ambulance",
  en_route: "Mark en route",
  at_pickup: "Mark at pickup",
  to_hospital: "Mark to hospital",
  completed: "Complete trip",
  cancelled: "Cancel",
};

/** Column header accent per status. */
export const STATUS_ACCENT: Record<BookingStatus, string> = {
  requested: "border-slate-400 text-slate-700",
  assigned: "border-blue-500 text-blue-700",
  en_route: "border-indigo-500 text-indigo-700",
  at_pickup: "border-violet-500 text-violet-700",
  to_hospital: "border-emerald-500 text-emerald-700",
  completed: "border-gray-300 text-gray-500",
  cancelled: "border-gray-300 text-gray-500",
};

export const PRIORITY_STYLE: Record<Priority, { card: string; badge: string; label: string }> = {
  critical: { card: "border-l-red-600", badge: "bg-red-600 text-white", label: "Critical" },
  urgent: { card: "border-l-amber-500", badge: "bg-amber-100 text-amber-900", label: "Urgent" },
  normal: { card: "border-l-gray-300", badge: "bg-gray-100 text-gray-700", label: "Normal" },
};

export const AMBULANCE_TYPE_STYLE: Record<AmbulanceType, string> = {
  ALS: "bg-red-50 text-red-800 ring-1 ring-red-200",
  BLS: "bg-sky-50 text-sky-800 ring-1 ring-sky-200",
};

export function maskPhone(phone: string): string {
  return phone.length <= 4 ? phone : `${"•".repeat(phone.length - 4)}${phone.slice(-4)}`;
}

/** "just now", "3 min ago", "1 h 05 min ago" since an ISO time. */
export function timeSince(iso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min ago`;
}
