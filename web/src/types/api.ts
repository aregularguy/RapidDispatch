// Mirrors the JSON returned by the RapidDispatch API (api/src/services/*.ts). Keep in step with it.

export type Priority = "critical" | "urgent" | "normal";
export type AmbulanceType = "BLS" | "ALS";
export type AmbulanceStatus = "available" | "busy";
export type BookingStatus =
  | "requested"
  | "assigned"
  | "en_route"
  | "at_pickup"
  | "to_hospital"
  | "completed"
  | "cancelled";

export type LatLng = { lat: number; lng: number };

export type Booking = {
  id: string;
  patientName: string;
  phone: string;
  pickup: LatLng;
  destinationHospital: string;
  priority: Priority;
  status: BookingStatus;
  allowedNext: BookingStatus[];
  ambulance: { id: string; vehicleNumber: string; type: AmbulanceType } | null;
  etaMinutes: number | null;
  createdAt: string;
  updatedAt: string;
};

export type Page<T> = { data: T[]; page: number; limit: number; total: number };

export type Ambulance = {
  id: string;
  vehicleNumber: string;
  type: AmbulanceType;
  location: LatLng;
  status: AmbulanceStatus;
  activeBookingId: string | null;
  updatedAt: string;
};

export type NewBooking = {
  patientName: string;
  phone: string;
  pickup: LatLng;
  destinationHospital: string;
  priority: Priority;
};

export type FieldError = { field: string; message: string };

/** Every API error looks like this; `details` is a field list for 400s and an object for 409s. */
export type ApiErrorBody = { error: string; details?: unknown };

export type DailySummary = {
  date: string;
  timezone: string;
  totalBookings: number;
  byStatus: Record<BookingStatus, number>;
  averageMinutesToPickup: number | null;
  tripsReachedPickup: number;
};
