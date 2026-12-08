import { cn, getInitials } from "@/lib/utils";

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-lg",
};

export function UserAvatar({
  name,
  avatarUrl,
  avatarColor = "#2563EB",
  size = "sm",
  className,
}: UserAvatarProps) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={cn(
          "rounded-full object-cover ring-2 ring-white",
          SIZE_MAP[size],
          className
        )}
      />
    );
  }

  return (
    <div
      style={{ backgroundColor: avatarColor }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white shadow-xs",
        SIZE_MAP[size],
        className
      )}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}
