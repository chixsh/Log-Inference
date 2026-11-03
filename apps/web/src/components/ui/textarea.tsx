import * as React from "react";
import { cn } from "@/lib/utils";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "w-full resize-none rounded-lg border border-line bg-inset px-3 py-3 text-sm leading-6 text-text outline-none placeholder:text-[#6d7c96] focus:border-[#35548a]",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
