"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, createBooking } from "@/lib/api";
import { PRIORITY_STYLE } from "@/lib/display";
import { HOSPITALS, LOCALITIES } from "@/lib/places";
import { queryKeys } from "@/lib/queryKeys";
import type { Priority } from "@/types/api";
import { ErrorBox } from "./ErrorBox";

type FormState = {
  patientName: string;
  phone: string;
  locality: string;
  lat: string;
  lng: string;
  destinationHospital: string;
  priority: Priority | "";
};

const EMPTY: FormState = {
  patientName: "",
  phone: "",
  locality: "",
  lat: "",
  lng: "",
  destinationHospital: "",
  priority: "",
};

const PRIORITIES: Priority[] = ["critical", "urgent", "normal"];

const inputClass =
  "mt-1 block w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 aria-invalid:border-red-500";

/** An empty box becomes NaN, which JSON sends as null, so the API reports "must be a number". */
const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));

export function CreateBookingForm() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [createdFor, setCreatedFor] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      createBooking({
        patientName: form.patientName,
        phone: form.phone,
        pickup: { lat: toNumber(form.lat), lng: toNumber(form.lng) },
        destinationHospital: form.destinationHospital,
        priority: form.priority as Priority, // the API rejects "" with a clear message
      }),
    onSuccess: (booking) => {
      setForm(EMPTY);
      setCreatedFor(booking.patientName);
      return queryClient.invalidateQueries({ queryKey: queryKeys.allBookings });
    },
  });

  const fieldErrors = create.error instanceof ApiError ? create.error.fieldErrors : [];
  const errorFor = (...fields: string[]) => fieldErrors.find((e) => fields.includes(e.field))?.message;
  const generalError = create.isError && fieldErrors.length === 0 ? create.error.message : null;

  // Editing the form clears the last result, so old errors never sit next to corrected values.
  function clearResult() {
    setCreatedFor(null);
    if (create.isError) create.reset();
  }

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    clearResult();
  }

  function chooseLocality(name: string) {
    const place = LOCALITIES.find((l) => l.name === name);
    setForm((f) => ({ ...f, locality: name, lat: place ? String(place.lat) : f.lat, lng: place ? String(place.lng) : f.lng }));
    clearResult();
  }

  const nameError = errorFor("patientName");
  const phoneError = errorFor("phone");
  const pickupError = errorFor("pickup", "pickup.lat", "pickup.lng");
  const hospitalError = errorFor("destinationHospital");
  const priorityError = errorFor("priority");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
      noValidate
      className="space-y-3 rounded-md border border-gray-200 bg-white p-4 shadow-sm"
    >
      <h2 className="font-semibold">New booking</h2>

      <div>
        <label htmlFor="patientName" className="text-sm font-medium">
          Patient name
        </label>
        <input
          id="patientName"
          value={form.patientName}
          onChange={(e) => update("patientName", e.target.value)}
          aria-invalid={Boolean(nameError)}
          aria-describedby={nameError ? "patientName-error" : undefined}
          className={inputClass}
          autoComplete="off"
        />
        {nameError && <p id="patientName-error" className="mt-1 text-xs text-red-700">{nameError}</p>}
      </div>

      <div>
        <label htmlFor="phone" className="text-sm font-medium">
          Phone
        </label>
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          placeholder="98765 43210"
          value={form.phone}
          onChange={(e) => update("phone", e.target.value)}
          aria-invalid={Boolean(phoneError)}
          aria-describedby={phoneError ? "phone-error" : undefined}
          className={inputClass}
        />
        {phoneError && <p id="phone-error" className="mt-1 text-xs text-red-700">{phoneError}</p>}
      </div>

      <div>
        <label htmlFor="locality" className="text-sm font-medium">
          Pickup area
        </label>
        <select id="locality" value={form.locality} onChange={(e) => chooseLocality(e.target.value)} className={inputClass}>
          <option value="">Choose an area…</option>
          {LOCALITIES.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name}
            </option>
          ))}
        </select>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="lat" className="text-xs text-gray-600">
              Latitude
            </label>
            <input
              id="lat"
              inputMode="decimal"
              value={form.lat}
              onChange={(e) => update("lat", e.target.value)}
              aria-invalid={Boolean(pickupError)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="lng" className="text-xs text-gray-600">
              Longitude
            </label>
            <input
              id="lng"
              inputMode="decimal"
              value={form.lng}
              onChange={(e) => update("lng", e.target.value)}
              aria-invalid={Boolean(pickupError)}
              className={inputClass}
            />
          </div>
        </div>
        {pickupError && <p className="mt-1 text-xs text-red-700">{pickupError}</p>}
      </div>

      <div>
        <label htmlFor="destinationHospital" className="text-sm font-medium">
          Destination hospital
        </label>
        <select
          id="destinationHospital"
          value={form.destinationHospital}
          onChange={(e) => update("destinationHospital", e.target.value)}
          aria-invalid={Boolean(hospitalError)}
          className={inputClass}
        >
          <option value="">Choose a hospital…</option>
          {HOSPITALS.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        {hospitalError && <p className="mt-1 text-xs text-red-700">{hospitalError}</p>}
      </div>

      <fieldset>
        <legend className="text-sm font-medium">Priority</legend>
        <div className="mt-1 flex gap-2">
          {PRIORITIES.map((p) => (
            <label
              key={p}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border px-2 py-1.5 text-sm has-checked:font-semibold ${
                form.priority === p ? PRIORITY_STYLE[p].badge + " border-transparent" : "border-gray-300"
              }`}
            >
              <input
                type="radio"
                name="priority"
                value={p}
                checked={form.priority === p}
                onChange={() => update("priority", p)}
                className="sr-only"
              />
              {PRIORITY_STYLE[p].label}
            </label>
          ))}
        </div>
        {priorityError && <p className="mt-1 text-xs text-red-700">{priorityError}</p>}
      </fieldset>

      {generalError && <ErrorBox message={generalError} />}
      {createdFor && (
        <p role="status" className="rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Booking created for {createdFor}.
        </p>
      )}

      <button
        type="submit"
        disabled={create.isPending}
        className="w-full rounded bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {create.isPending ? "Creating…" : "Create booking"}
      </button>
    </form>
  );
}
