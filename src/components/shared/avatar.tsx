"use client";

import { useState } from "react";
import { User } from "lucide-react";

interface AvatarProps {
  src?: string | null;
  alt?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  name?: string;
  className?: string;
}

const sizeClasses = {
  xs: "size-6 text-xs",
  sm: "size-8 text-sm",
  md: "size-10 text-base",
  lg: "size-12 text-lg",
  xl: "size-16 text-xl",
  "2xl": "size-24 text-2xl",
};

function getInitials(name: string): string {
  if (!name) return "?";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function getColorFromName(name: string): string {
  if (!name) return "bg-gray-100 text-gray-600";
  
  const colors = [
    "bg-blue-100 text-blue-700",
    "bg-emerald-100 text-emerald-700",
    "bg-amber-100 text-amber-700",
    "bg-purple-100 text-purple-700",
    "bg-pink-100 text-pink-700",
    "bg-indigo-100 text-indigo-700",
    "bg-orange-100 text-orange-700",
    "bg-teal-100 text-teal-700",
    "bg-cyan-100 text-cyan-700",
    "bg-rose-100 text-rose-700",
  ];

  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  
  return colors[Math.abs(hash) % colors.length];
}

export function Avatar({ src, alt, size = "md", name, className = "" }: AvatarProps) {
  const sizeClass = sizeClasses[size];
  const colorClass = name ? getColorFromName(name) : "bg-gray-100 text-gray-600";
  const initials = name ? getInitials(name) : "?";

  if (src) {
    return (
      <div className={`relative inline-block overflow-hidden rounded-full ${sizeClass} ${className}`}>
        <img
          src={src}
          alt={alt || name || "Profile picture"}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center rounded-full ${sizeClass} ${colorClass} font-semibold ${className}`}
      aria-label={name ? `${name}'s avatar` : "Default avatar"}
    >
      <User size={size === "xs" ? 10 : size === "sm" ? 12 : size === "md" ? 16 : size === "lg" ? 20 : size === "xl" ? 28 : 36} />
    </div>
  );
}

export function AvatarWithFallback({ src, name, size = "md", className = "", ...props }: AvatarProps & React.HTMLAttributes<HTMLDivElement>) {
  const [imageError, setImageError] = useState(false);
  
  if (src && !imageError) {
    return (
      <Avatar
        src={src}
        name={name}
        size={size}
        className={className}
        {...props}
      />
    );
  }

  return (
    <Avatar
      name={name}
      size={size}
      className={className}
      {...props}
    />
  );
}