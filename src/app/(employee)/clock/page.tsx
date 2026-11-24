import { requireAuthenticatedProfile } from "@/lib/auth/guards";
import { getDailyStatus } from "@/features/attendance/daily-status";
import { ClockClient } from "@/app/(employee)/clock/clock-client";

export default async function ClockPage() {
  const { profile } = await requireAuthenticatedProfile();
  const status = await getDailyStatus(profile.id);

  return <ClockClient profile={profile} initialStatus={status} />;
}
