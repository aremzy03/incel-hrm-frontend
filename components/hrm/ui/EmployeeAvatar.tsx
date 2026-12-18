import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface EmployeeAvatarProps {
  name: string;
  userId?: string;
  /** Changes when a new passport is saved so a failed load can try again. */
  photoKey?: string;
  className?: string;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function EmployeeAvatar({ name, userId, photoKey, className }: EmployeeAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [userId, photoKey]);

  const showPhoto = Boolean(userId) && !failed;

  return (
    <span
      className={cn(
        "relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-xs font-bold text-primary",
        className
      )}
      aria-hidden
    >
      {showPhoto ? (
        // The passport endpoint 404s until a photo exists. Initials stay in that case.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/proxy/users/${userId}/passport/${photoKey ? `?v=${encodeURIComponent(photoKey)}` : ""}`}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        getInitials(name)
      )}
    </span>
  );
}
