// The only place in the app that calls fetch. Components use these through TanStack Query.
import type {
  Ambulance,
  ApiErrorBody,
  Booking,
  BookingStatus,
  DailySummary,
  FieldError,
  NewBooking,
  Page,
} from "@/types/api";

/** A failed API call, with the server's message and, for 400s, which fields were wrong. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fieldErrors: FieldError[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function isFieldErrorList(value: unknown): value is FieldError[] {
  return (
    Array.isArray(value) &&
    value.every((v) => typeof v === "object" && v !== null && "field" in v && "message" in v)
  );
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError(0, "Can't reach the dispatch API. Check that it is running.");
  }

  if (res.ok) return (await res.json()) as T;

  let body: ApiErrorBody | null = null;
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    // Not JSON (e.g. the proxy could not reach the API).
  }
  const message =
    body?.error ?? (res.status >= 500 ? "The dispatch API is not responding." : `Request failed (${res.status})`);
  throw new ApiError(res.status, message, isFieldErrorList(body?.details) ? body.details : []);
}

/** Statuses shown on the board: everything that is not finished. */
export const BOARD_STATUSES: BookingStatus[] = ["requested", "assigned", "en_route", "at_pickup", "to_hospital"];

export function listActiveBookings(): Promise<Page<Booking>> {
  return request(`/bookings?status=${BOARD_STATUSES.join(",")}&limit=100`);
}

export async function listAmbulances(): Promise<Ambulance[]> {
  const body = await request<{ data: Ambulance[] }>("/ambulances");
  return body.data;
}

export function createBooking(input: NewBooking): Promise<Booking> {
  return request("/bookings", { method: "POST", body: JSON.stringify(input) });
}

export function assignAmbulance(bookingId: string): Promise<Booking> {
  return request(`/bookings/${bookingId}/assign`, { method: "POST" });
}

export function changeStatus(bookingId: string, status: BookingStatus): Promise<Booking> {
  return request(`/bookings/${bookingId}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
}

/** Today (in India) unless a YYYY-MM-DD date is given. */
export function getDailySummary(date?: string): Promise<DailySummary> {
  return request(date ? `/summary/daily?date=${date}` : "/summary/daily");
}
