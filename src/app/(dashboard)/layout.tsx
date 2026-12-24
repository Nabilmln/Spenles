import { AppShell } from "@/components/layout/app-shell";
import { requireSessionUser } from "@/lib/auth/require-session";
import { ensureUserFoundation } from "@/modules/onboarding";
import { getProfile, getProfileFresh } from "@/modules/profiles";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSessionUser();
  let profile = await getProfile(user.id);

  if (!profile) {
    // Provision the user's foundation on first entry or if setup was
    // incomplete, then re-read uncached to avoid React request-cache staleness.
    const displayName = user.name || user.email || "Spenles User";
    await ensureUserFoundation({ id: user.id, name: displayName });
    profile = await getProfileFresh(user.id);
  }
  if (!profile) {
    throw new Error(
      `Profil belum dapat diinisialisasi (user ${user.id}). Pastikan migrasi database sudah dijalankan dan DATABASE_URL menunjuk ke database yang sama.`,
    );
  }
  return <AppShell profile={profile} email={user.email ?? ""}>{children}</AppShell>;
}
