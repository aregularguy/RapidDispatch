/**
 * Seeds 12 ambulances around Hyderabad and a few sample bookings.
 * Safe to run more than once: ambulances are keyed by vehicle number, and
 * sample bookings are only added to an empty bookings table.
 * All names and numbers are made up.
 */
import { pool } from './pool.js';
import { withTransaction } from './tx.js';

type SeedAmbulance = {
  vehicleNumber: string;
  type: 'BLS' | 'ALS';
  area: string;
  lat: number;
  lng: number;
};

const ambulances: SeedAmbulance[] = [
  { vehicleNumber: 'TS09 EA 1101', type: 'ALS', area: 'Gachibowli', lat: 17.4401, lng: 78.3489 },
  { vehicleNumber: 'TS09 EA 1102', type: 'BLS', area: 'Madhapur', lat: 17.4483, lng: 78.3915 },
  { vehicleNumber: 'TS09 EA 1103', type: 'BLS', area: 'Kondapur', lat: 17.4632, lng: 78.3609 },
  { vehicleNumber: 'TS08 EB 2201', type: 'ALS', area: 'Kukatpally', lat: 17.4849, lng: 78.4138 },
  { vehicleNumber: 'TS09 EB 2202', type: 'BLS', area: 'Ameerpet', lat: 17.4375, lng: 78.4482 },
  { vehicleNumber: 'TS09 EC 3301', type: 'ALS', area: 'Banjara Hills', lat: 17.4156, lng: 78.4347 },
  { vehicleNumber: 'TS10 EC 3302', type: 'BLS', area: 'Secunderabad', lat: 17.4399, lng: 78.4983 },
  { vehicleNumber: 'TS08 ED 4401', type: 'BLS', area: 'Uppal', lat: 17.4058, lng: 78.5591 },
  { vehicleNumber: 'TS07 ED 4402', type: 'ALS', area: 'LB Nagar', lat: 17.3457, lng: 78.5522 },
  { vehicleNumber: 'TS07 EE 5501', type: 'BLS', area: 'Dilsukhnagar', lat: 17.3687, lng: 78.5247 },
  { vehicleNumber: 'TS13 EE 5502', type: 'ALS', area: 'Mehdipatnam', lat: 17.395, lng: 78.4312 },
  { vehicleNumber: 'TS09 EF 6601', type: 'BLS', area: 'Begumpet', lat: 17.4447, lng: 78.4664 },
];

const sampleBookings = [
  {
    patientName: 'Ravi Kumar',
    phone: '9876500001',
    lat: 17.4504,
    lng: 78.3808,
    hospital: 'Hitec City General Hospital',
    priority: 'critical',
  },
  {
    patientName: 'Lakshmi Devi',
    phone: '9876500002',
    lat: 17.3616,
    lng: 78.4747,
    hospital: 'Charminar Care Hospital',
    priority: 'urgent',
  },
  {
    patientName: 'Arjun Reddy',
    phone: '9876500003',
    lat: 17.4239,
    lng: 78.4738,
    hospital: 'Hussain Sagar Medical Centre',
    priority: 'normal',
  },
] as const;

async function seed(): Promise<void> {
  await withTransaction(async (client) => {
    for (const a of ambulances) {
      await client.query(
        `INSERT INTO ambulances (vehicle_number, type, lat, lng)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (vehicle_number) DO NOTHING`,
        [a.vehicleNumber, a.type, a.lat, a.lng],
      );
    }

    const { rows } = await client.query<{ count: string }>('SELECT count(*) FROM bookings');
    if (Number(rows[0]?.count ?? 0) > 0) return;

    for (const b of sampleBookings) {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO bookings (patient_name, phone, pickup_lat, pickup_lng, destination_hospital, priority)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [b.patientName, b.phone, b.lat, b.lng, b.hospital, b.priority],
      );
      await client.query(
        `INSERT INTO booking_status_history (booking_id, from_status, to_status)
         VALUES ($1, NULL, 'requested')`,
        [inserted.rows[0]?.id],
      );
    }
  });

  const { rows } = await pool.query<{ type: string; count: string }>(
    'SELECT type, count(*) FROM ambulances GROUP BY type ORDER BY type',
  );
  console.log('Seeded ambulances:', rows.map((r) => `${r.type}=${r.count}`).join(', '));
}

seed()
  .catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
