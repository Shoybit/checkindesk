import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export { inputClass, labelClass } from "./field-styles";
export { Input, Select, Textarea } from "./controls";

export function FieldError({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <p id={id} role="alert" className={cn("mt-1.5 text-[11px] leading-snug text-rose-300", className)}>
      {children}
    </p>
  );
}
