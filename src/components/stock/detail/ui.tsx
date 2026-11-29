import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { Tone } from "@/lib/stockVerdict";
import { cn } from "@/lib/utils";

/** Warna konsisten untuk status: hijau = baik/naik, kuning = perhatikan, merah = risiko/turun. */
export const TONE_TEXT: Record<Tone, string> = {
  good: "text-up",
  warn: "text-warn",
  bad: "text-down",
  neutral: "text-muted-foreground",
};

export const TONE_SOFT: Record<Tone, string> = {
  good: "bg-up-soft text-up",
  warn: "bg-warn-soft text-warn",
  bad: "bg-down-soft text-down",
  neutral: "bg-muted text-muted-foreground",
};

export const TONE_DOT: Record<Tone, string> = {
  good: "bg-up",
  warn: "bg-warn",
  bad: "bg-down",
  neutral: "bg-muted-foreground/50",
};

export const TONE_BORDER: Record<Tone, string> = {
  good: "border-l-up",
  warn: "border-l-warn",
  bad: "border-l-down",
  neutral: "border-l-border",
};

/** Judul section halaman: ikon, judul, deskripsi singkat, dan slot kanan. */
export function SectionHeading({
  id,
  icon: Icon,
  title,
  description,
  right,
}: {
  id?: string;
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <h2 id={id} className="flex items-center gap-2 text-base font-semibold tracking-tight">
          {Icon && <Icon className="size-4 text-primary" aria-hidden />}
          {title}
        </h2>
        {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {right}
    </div>
  );
}

/** Chip status kecil (dipakai hemat — maksimal satu per blok). */
export function StatusChip({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap", TONE_SOFT[tone], className)}>
      <span className={cn("size-1.5 rounded-full", TONE_DOT[tone])} aria-hidden />
      {children}
    </span>
  );
}

/** Keadaan kosong: data tidak tersedia di sumber, dengan alasan yang jelas. */
export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-xl border border-dashed p-4">
      <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 text-[13px]">
        <p className="font-medium">{title}</p>
        {children && <div className="mt-0.5 text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}
