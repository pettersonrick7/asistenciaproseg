export type Guard = {
  id: string;
  name: string;
  active: boolean;
  /** Empty = can clock in at any active site. */
  siteIds: string[];
};

export type Site = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusM: number;
  active: boolean;
  address?: string;
};

export type AttendanceType = "in" | "out";

export type AttendanceEvent = {
  id: string;
  guardId: string;
  guardName: string;
  siteId: string;
  siteName: string;
  type: AttendanceType;
  lat: number;
  lng: number;
  accuracyM: number;
  distanceM: number;
  /** YYYY-MM-DD in America/Hermosillo, set by the server. */
  localDate: string;
  /** ISO timestamp from Firestore serverTimestamp. */
  createdAtIso: string | null;
};
