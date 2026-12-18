"use client";

import Link from "next/link";
import { KeyRound, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/hrm/ui/PageHeader";
import { PersonnelForm } from "@/components/hrm/personnel/PersonnelForm";

export default function ProfilePage() {
  const { user, isLoading: authLoading, refreshUser } = useAuth();

  if (authLoading || !user?.id) {
    return (
      <div
        className="flex min-h-[40vh] items-center justify-center gap-3 text-sm text-muted-foreground"
        role="status"
      >
        <Loader2 className="h-8 w-8 animate-spin motion-reduce:animate-none" aria-hidden />
        Loading your profile
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="My profile"
        subtitle="Your personnel record and documents"
        action={
          <Link
            href="/profile/password"
            className="inline-flex items-center gap-2 rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <KeyRound className="h-4 w-4" aria-hidden />
            Change password
          </Link>
        }
      />

      <div className="mx-auto max-w-6xl">
        <PersonnelForm
          userId={user.id}
          documentsAccess="edit"
          onSaved={() => refreshUser()}
        />
      </div>
    </div>
  );
}
