// Made-up pickup areas and hospitals in Hyderabad, for the booking form.
import type { LatLng } from "@/types/api";

export const LOCALITIES: Array<{ name: string } & LatLng> = [
  { name: "Ameerpet", lat: 17.4375, lng: 78.4482 },
  { name: "Banjara Hills", lat: 17.4156, lng: 78.4347 },
  { name: "Begumpet", lat: 17.4447, lng: 78.4664 },
  { name: "Charminar", lat: 17.3616, lng: 78.4747 },
  { name: "Dilsukhnagar", lat: 17.3687, lng: 78.5247 },
  { name: "Gachibowli", lat: 17.4401, lng: 78.3489 },
  { name: "Hitec City", lat: 17.4435, lng: 78.3772 },
  { name: "Kondapur", lat: 17.4632, lng: 78.3609 },
  { name: "Kukatpally", lat: 17.4849, lng: 78.4138 },
  { name: "LB Nagar", lat: 17.3457, lng: 78.5522 },
  { name: "Madhapur", lat: 17.4483, lng: 78.3915 },
  { name: "Mehdipatnam", lat: 17.395, lng: 78.4312 },
  { name: "Secunderabad", lat: 17.4399, lng: 78.4983 },
  { name: "Uppal", lat: 17.4058, lng: 78.5591 },
];

export const HOSPITALS = [
  "Banjara Hills Hospital",
  "Charminar Care Hospital",
  "Gachibowli Multispeciality",
  "Hitec City General Hospital",
  "Hussain Sagar Medical Centre",
  "Kukatpally Trauma Centre",
  "Secunderabad Heart Institute",
  "Uppal Community Hospital",
] as const;
