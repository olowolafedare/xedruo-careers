import type { ReactNode } from "react";

export function PageHeader({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-[#0B1B3D] sm:text-3xl">{title}</h1>
        <p className="mt-1 text-[15px] leading-6 text-[#64748B]">{children}</p>
      </div>
      {action}
    </header>
  );
}
