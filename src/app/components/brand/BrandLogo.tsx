import { cn } from "@/app/components/ui/utils";
import logoUrl from "@/assets/info-job-service-logo.png";

type BrandLogoProps = {
  size?: "sm" | "md" | "lg" | "hero";
  className?: string;
};

const widthMap = {
  sm: "max-w-[160px]",
  md: "max-w-[200px]",
  lg: "max-w-[240px]",
  hero: "max-w-[320px]",
};

export function BrandLogo({ size = "md", className }: BrandLogoProps) {
  return (
    <img
      src={logoUrl}
      alt="Info Job Services"
      draggable={false}
      decoding="sync"
      className={cn(
        "erp-brand-logo h-auto w-full select-none object-contain",
        widthMap[size],
        className,
      )}
    />
  );
}

export function LoginBrandHero({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center justify-center", className)}>
      <BrandLogo size="hero" />
    </div>
  );
}
