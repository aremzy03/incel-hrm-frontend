"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useChangePassword } from "@/lib/api/password";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/hrm/ui/PageHeader";
import { stitchCardClass, stitchFieldClass } from "@/lib/design/field-styles";

export default function ChangePasswordPage() {
  const { isLoading: authLoading, logout } = useAuth();
  const changePassword = useChangePassword();

  const [pwd, setPwd] = useState({
    current_password: "",
    new_password: "",
    new_password_confirm: "",
  });
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [showPwd, setShowPwd] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdError(null);

    if (!pwd.current_password || !pwd.new_password || !pwd.new_password_confirm) {
      setPwdError("Please fill in all password fields.");
      return;
    }
    if (pwd.new_password !== pwd.new_password_confirm) {
      setPwdError("New password and confirmation do not match.");
      return;
    }

    try {
      await changePassword.mutateAsync({
        current_password: pwd.current_password,
        new_password: pwd.new_password,
        new_password_confirm: pwd.new_password_confirm,
      });
      await logout();
    } catch (err: unknown) {
      setPwdError(err instanceof Error ? err.message : "Failed to change password.");
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader
        title="Change password"
        subtitle="After you update it, you will be signed out and need to sign in again."
      />

      <form onSubmit={handleChangePassword} className={`${stitchCardClass} p-6`}>
        {pwdError ? (
          <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {pwdError}
          </p>
        ) : null}

        <div className="space-y-4">
          <PasswordField
            id="current-password"
            label="Current password"
            autoComplete="current-password"
            value={pwd.current_password}
            shown={showPwd.current}
            disabled={changePassword.isPending}
            onChange={(value) => setPwd((current) => ({ ...current, current_password: value }))}
            onToggle={() => setShowPwd((current) => ({ ...current, current: !current.current }))}
          />
          <PasswordField
            id="new-password"
            label="New password"
            autoComplete="new-password"
            value={pwd.new_password}
            shown={showPwd.next}
            disabled={changePassword.isPending}
            onChange={(value) => setPwd((current) => ({ ...current, new_password: value }))}
            onToggle={() => setShowPwd((current) => ({ ...current, next: !current.next }))}
          />
          <PasswordField
            id="confirm-password"
            label="Confirm new password"
            autoComplete="new-password"
            value={pwd.new_password_confirm}
            shown={showPwd.confirm}
            disabled={changePassword.isPending}
            onChange={(value) =>
              setPwd((current) => ({ ...current, new_password_confirm: value }))
            }
            onToggle={() => setShowPwd((current) => ({ ...current, confirm: !current.confirm }))}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link
              href="/profile"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Back to my profile
            </Link>
            <button
              type="submit"
              disabled={changePassword.isPending}
              className="flex items-center gap-2 rounded-xl bg-primary-container px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
            >
              {changePassword.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Update password
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function PasswordField({
  id,
  label,
  autoComplete,
  value,
  shown,
  disabled,
  onChange,
  onToggle,
}: {
  id: string;
  label: string;
  autoComplete: string;
  value: string;
  shown: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
  onToggle: () => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={`${stitchFieldClass} pr-12`}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={shown ? "Hide password" : "Show password"}
          disabled={disabled}
        >
          {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
