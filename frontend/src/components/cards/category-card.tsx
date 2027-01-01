import Link from "next/link";
import {
  ArrowRight,
  Car,
  Droplets,
  Hammer,
  Home,
  Laptop,
  Paintbrush,
  Sparkles,
  Wrench,
  Zap,
} from "lucide-react";

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  appliance: <Wrench className="h-5 w-5" />,
  "car-wash": <Car className="h-5 w-5" />,
  carpentry: <Hammer className="h-5 w-5" />,
  cleaning: <Sparkles className="h-5 w-5" />,
  computer: <Laptop className="h-5 w-5" />,
  "it-support": <Laptop className="h-5 w-5" />,
  "it-support-computer-services": <Laptop className="h-5 w-5" />,
  construction: <Home className="h-5 w-5" />,
  electrical: <Zap className="h-5 w-5" />,
  "electrical-services": <Zap className="h-5 w-5" />,
  interior: <Paintbrush className="h-5 w-5" />,
  plumbing: <Droplets className="h-5 w-5" />,
};

export function CategoryCard({
  name,
  slug,
  description,
  serviceCount,
  icon,
}: {
  name: string;
  slug: string;
  description?: string | null;
  serviceCount: number;
  icon?: React.ReactNode;
}) {
  const isElectrical = slug.includes("electrical");
  return (
    <Link
      href={`/categories/${slug}`}
      className="group rounded-xl border border-border bg-card p-5 md:p-6 flex flex-col justify-between gap-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-md shrink-0 ${
              isElectrical
                ? "bg-accent text-accent-foreground"
                : "bg-secondary text-secondary-foreground"
            }`}
          >
            {icon ?? CATEGORY_ICONS[slug] ?? <Sparkles className="h-5 w-5" />}
          </span>
          <span className="px-2.5 py-1 rounded-sm bg-muted text-muted-foreground font-mono text-xs tabular-nums">
            {serviceCount} {serviceCount === 1 ? "service" : "services"}
          </span>
        </div>

        <div className="space-y-1">
          <h2 className="font-semibold text-base text-foreground group-hover:text-primary transition-colors">
            {name}
          </h2>
          <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">
            {description || `Browse verified ${name} specialists near you.`}
          </p>
        </div>
      </div>

      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
        Explore {name}
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
