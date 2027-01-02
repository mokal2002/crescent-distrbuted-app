import Link from "next/link";
import { Mail, MapPin, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { FooterNewsletter } from "@/components/footer-newsletter";

export function Footer() {
  return (
    <footer className="hidden md:block border-t border-border bg-card mt-auto">
      <div className="public-container py-10 md:py-12">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-4 lg:col-span-4">
            <BrandLogo />
            <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
              Trusted IT support, computer repair, network maintenance &amp; electrical services—with
              transparent ₹ pricing, verified providers, and provider-assigned specialists.
            </p>
            <div className="space-y-2 text-xs text-muted-foreground pt-1">
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                <span>Mumbai PIN-Verified Onsite &amp; Pan-India Remote</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                <span>Verified Providers · Secure Payments</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                <span>support@crescent.com</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-semibold text-sm mb-3.5 text-foreground">Company</h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              <li>
                <Link href="/about" className="hover:text-foreground transition-colors">
                  About us
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-foreground transition-colors">
                  Help &amp; FAQ
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-foreground transition-colors">
                  Terms &amp; conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-foreground transition-colors">
                  Privacy policy
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-semibold text-sm mb-3.5 text-foreground">Customers &amp; Partners</h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              <li>
                <Link href="/services" className="hover:text-foreground transition-colors">
                  Browse services
                </Link>
              </li>
              <li>
                <Link href="/categories" className="hover:text-foreground transition-colors">
                  Service categories
                </Link>
              </li>
              <li>
                <Link href="/providers" className="hover:text-foreground transition-colors">
                  Verified professionals
                </Link>
              </li>
              <li>
                <Link href="/offers" className="hover:text-foreground transition-colors">
                  Post a custom request
                </Link>
              </li>
              <li>
                <Link
                  href="/register?role=PROVIDER"
                  className="hover:text-foreground transition-colors"
                >
                  Become a provider
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-foreground transition-colors">
                  Contact support
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3 lg:col-span-3">
            <h3 className="font-semibold text-sm text-foreground">Stay updated</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Receive seasonal service offers, provider spotlights, and platform updates.
            </p>
            <FooterNewsletter />
          </div>
        </div>

        <div className="mt-10 border-t border-border pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>&copy; {new Date().getFullYear()} Crescent. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="hover:text-foreground transition-colors">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-foreground transition-colors">
              Terms
            </Link>
            <Link href="/contact" className="hover:text-foreground transition-colors">
              Contact
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
