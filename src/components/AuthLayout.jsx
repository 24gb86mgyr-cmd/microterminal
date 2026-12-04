import React from "react";
import { Image } from "@/components/ui/image";
import { BRAND_LOCKUP } from "@/lib/brand";

export default function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Image
            src={BRAND_LOCKUP}
            alt="Night Heron — field intelligence system"
            className="mx-auto mb-5 w-[188px] max-w-[60vw] rounded-[2px] sm:w-[212px]"
          />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="text-muted-foreground mt-2">{subtitle}</p>}
        </div>
        <div className="bg-card rounded-2xl shadow-sm border border-border p-8">
          {children}
        </div>
        {footer && (
          <p className="text-center text-sm text-muted-foreground mt-6">{footer}</p>
        )}
      </div>
    </div>
  );
}