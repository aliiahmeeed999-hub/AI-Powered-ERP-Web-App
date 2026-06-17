import { cn } from "@/app/components/ui/utils";
import logoUrl from "@/assets/info-job-service-logo.png";

type BrandLogoProps = {
  size?: "sm" | "md" | "lg" | "hero";
  className?: string;
};

const widthMap = {
  sm: "max-w-[140px]",
  md: "max-w-[180px]",
  lg: "max-w-[220px]",
  hero: "max-w-[260px]",
};

export function BrandLogo({ size = "md", className }: BrandLogoProps) {
  return (
    <img
      src={logoUrl}
      alt="Info Job Services"
      className={cn("relative h-auto w-full object-contain", widthMap[size], className)}
    />
  );
}

export function LoginBrandHero({ className }: { className?: string }) {
  return (
    <div className={cn("relative flex items-center justify-center", className)}>
      <svg
        className="pointer-events-none absolute h-[220px] w-[220px] text-white/[0.1]"
        viewBox="0 0 100 100"
        fill="none"
        aria-hidden
      >
        <polygon points="50,2 93,25 93,75 50,98 7,75 7,25" stroke="currentColor" strokeWidth="0.7" />
      </svg>
      <svg
        className="pointer-events-none absolute h-[178px] w-[178px] text-white/[0.14]"
        viewBox="0 0 100 100"
        fill="none"
        aria-hidden
      >
        <polygon points="50,2 93,25 93,75 50,98 7,75 7,25" stroke="currentColor" strokeWidth="0.8" />
      </svg>

      <BrandLogo size="hero" />
    </div>
  );
}
