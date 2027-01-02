import {
  Activity,
  Bell,
  Briefcase,
  Calendar,
  CalendarCheck,
  Clock,
  CreditCard,
  FileText,
  Heart,
  HelpCircle,
  Home,
  Info,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Mail,
  MapPin,
  MessageSquare,
  Search,
  ServerCog,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  UserCheck,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import type { NavUser } from "@/components/navbar";

export interface RoleMenuItem {
  id: string;
  label: string;
  description?: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
  match: (pathname: string, tab: string | null) => boolean;
}

export interface RoleMenuSection {
  id: string;
  title: string;
  items: RoleMenuItem[];
}

export function getRoleDisplayLabel(role: NavUser["role"]): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "ADMIN":
      return "Admin";
    case "PROVIDER":
      return "Provider";
    case "STAFF":
      return "Staff";
    default:
      return "Customer";
  }
}

const PUBLIC_DISCOVER_SECTION: RoleMenuSection = {
  id: "discover",
  title: "Discover",
  items: [
    {
      id: "browse-services",
      label: "Browse Services",
      description: "Search remote & onsite IT and electrical services",
      href: "/services",
      icon: Search,
      keywords: "browse services search remote onsite",
      match: (p) => p.startsWith("/services"),
    },
    {
      id: "categories",
      label: "Categories",
      description: "Explore service categories and specialties",
      href: "/categories",
      icon: LayoutGrid,
      keywords: "categories it electrical browse",
      match: (p) => p.startsWith("/categories"),
    },
    {
      id: "providers-list",
      label: "Verified Providers",
      description: "View trusted local service businesses",
      href: "/providers",
      icon: Store,
      keywords: "providers companies verified",
      match: (p) => p.startsWith("/providers"),
    },
    {
      id: "offers",
      label: "Service Offers",
      description: "Browse active deals and custom quotes",
      href: "/offers",
      icon: Sparkles,
      keywords: "offers quotes deals",
      match: (p) => p.startsWith("/offers"),
    },
  ],
};

const PUBLIC_INFO_SECTION: RoleMenuSection = {
  id: "support",
  title: "Help & Information",
  items: [
    {
      id: "about",
      label: "About Crescent",
      description: "How our verified marketplace works",
      href: "/about",
      icon: Info,
      keywords: "about crescent company",
      match: (p) => p === "/about",
    },
    {
      id: "faq",
      label: "Help & FAQ",
      description: "Common booking and account answers",
      href: "/faq",
      icon: HelpCircle,
      keywords: "faq help questions support",
      match: (p) => p === "/faq",
    },
    {
      id: "contact",
      label: "Contact Support",
      description: "Reach the Crescent support team",
      href: "/contact",
      icon: Mail,
      keywords: "contact support email",
      match: (p) => p === "/contact",
    },
    {
      id: "terms",
      label: "Terms & Conditions",
      href: "/terms",
      icon: FileText,
      keywords: "terms legal conditions",
      match: (p) => p === "/terms",
    },
    {
      id: "privacy",
      label: "Privacy Policy",
      href: "/privacy",
      icon: Shield,
      keywords: "privacy policy data",
      match: (p) => p === "/privacy",
    },
  ],
};

export function getMenuSectionsForRole(user: NavUser | null): RoleMenuSection[] {
  if (!user) {
    return [
      {
        id: "guest-main",
        title: "Navigation",
        items: [
          {
            id: "home",
            label: "Home",
            description: "Return to Crescent homepage",
            href: "/",
            icon: Home,
            keywords: "home landing start",
            match: (p) => p === "/",
          },
          ...PUBLIC_DISCOVER_SECTION.items,
        ],
      },
      PUBLIC_INFO_SECTION,
    ];
  }

  if (user.role === "CUSTOMER") {
    return [
      {
        id: "customer-workspace",
        title: "Customer Workspace",
        items: [
          {
            id: "customer-dashboard",
            label: "Dashboard",
            description: "Your bookings, messages, and activity",
            href: "/dashboard",
            icon: LayoutDashboard,
            keywords: "dashboard home overview",
            match: (p, t) => p === "/dashboard" && !t,
          },
          {
            id: "customer-browse-services",
            label: "Browse Services",
            description: "Find remote & onsite services near you",
            href: "/services",
            icon: Search,
            keywords: "browse services search remote onsite",
            match: (p) => p.startsWith("/services"),
          },
          {
            id: "customer-categories",
            label: "Categories",
            description: "Explore IT support and electrical categories",
            href: "/categories",
            icon: LayoutGrid,
            keywords: "categories browse",
            match: (p) => p.startsWith("/categories"),
          },
          {
            id: "customer-bookings",
            label: "My Bookings",
            description: "Track upcoming and past appointments",
            href: "/dashboard?tab=bookings",
            icon: CalendarCheck,
            keywords: "my bookings appointments orders",
            match: (p, t) => p.startsWith("/dashboard") && (!t || t === "bookings"),
          },
          {
            id: "customer-favorites",
            label: "Favorites",
            description: "Saved services for quick booking",
            href: "/dashboard?tab=favorites",
            icon: Heart,
            keywords: "favorites saved services",
            match: (p, t) => p.startsWith("/dashboard") && t === "favorites",
          },
          {
            id: "customer-messages",
            label: "Messages",
            description: "Chat with service providers",
            href: "/dashboard?tab=messages",
            icon: MessageSquare,
            keywords: "messages chat inbox",
            match: (p, t) => p.startsWith("/dashboard") && t === "messages",
          },
          {
            id: "customer-notifications",
            label: "Notifications",
            description: "Booking confirmations and status updates",
            href: "/dashboard?tab=notifications",
            icon: Bell,
            keywords: "notifications alerts updates",
            match: (p, t) => p.startsWith("/dashboard") && t === "notifications",
          },
        ],
      },
      {
        id: "customer-account",
        title: "Account & Addresses",
        items: [
          {
            id: "customer-addresses",
            label: "Saved Addresses",
            description: "Manage onsite service locations & PIN codes",
            href: "/dashboard?tab=profile#saved-addresses",
            icon: MapPin,
            keywords: "saved addresses location pin code onsite",
            match: () => false,
          },
          {
            id: "customer-profile",
            label: "Profile",
            description: "Update your name, phone, and contact details",
            href: "/dashboard?tab=profile",
            icon: UserCheck,
            keywords: "profile personal info account",
            match: (p, t) => p.startsWith("/dashboard") && t === "profile",
          },
          {
            id: "customer-settings",
            label: "Settings",
            description: "Password and account preferences",
            href: "/dashboard?tab=profile#account-settings",
            icon: Settings,
            keywords: "settings password security preferences",
            match: () => false,
          },
        ],
      },
      PUBLIC_INFO_SECTION,
    ];
  }

  if (user.role === "PROVIDER") {
    return [
      {
        id: "provider-operations",
        title: "Business Operations",
        items: [
          {
            id: "provider-overview",
            label: "Overview",
            description: "KPIs, pending requests, and quick actions",
            href: "/dashboard?tab=overview",
            icon: LayoutDashboard,
            keywords: "overview dashboard kpi summary",
            match: (p, t) => p.startsWith("/dashboard") && (!t || t === "overview"),
          },
          {
            id: "provider-bookings",
            label: "Bookings",
            description: "Confirm requests and track service delivery",
            href: "/dashboard?tab=bookings",
            icon: CalendarCheck,
            keywords: "bookings jobs requests confirm",
            match: (p, t) => p.startsWith("/dashboard") && t === "bookings",
          },
          {
            id: "provider-services",
            label: "Services",
            description: "Create and manage remote & onsite listings",
            href: "/dashboard?tab=services",
            icon: Briefcase,
            keywords: "services listings remote onsite pricing",
            match: (p, t) => p.startsWith("/dashboard") && t === "services",
          },
          {
            id: "provider-staff",
            label: "Manage Staff",
            description: "Regular & freelancer technicians and skills",
            href: "/dashboard?tab=staff",
            icon: Users,
            keywords: "manage staff technicians freelancers skills",
            match: (p, t) => p.startsWith("/dashboard") && t === "staff",
          },
          {
            id: "provider-assignments",
            label: "Staff Assignments",
            description: "Scheduling calendar and job dispatch",
            href: "/dashboard?tab=calendar",
            icon: Calendar,
            keywords: "staff assignments calendar dispatch schedule",
            match: (p, t) => p.startsWith("/dashboard") && t === "calendar",
          },
          {
            id: "provider-availability",
            label: "Availability",
            description: "Working hours, buffers, and holiday blocks",
            href: "/dashboard?tab=availability",
            icon: Clock,
            keywords: "availability working hours holidays",
            match: (p, t) => p.startsWith("/dashboard") && t === "availability",
          },
          {
            id: "provider-service-areas",
            label: "Service Areas",
            description: "Configure covered PIN codes",
            href: "/dashboard?tab=service-areas",
            icon: MapPin,
            keywords: "service areas pin codes coverage",
            match: (p, t) => p.startsWith("/dashboard") && t === "service-areas",
          },
          {
            id: "provider-finance",
            label: "Finance",
            description: "Wallet balance, earnings, and payouts",
            href: "/dashboard?tab=wallet",
            icon: Wallet,
            keywords: "finance wallet payouts earnings",
            match: (p, t) => p.startsWith("/dashboard") && t === "wallet",
          },
        ],
      },
      {
        id: "provider-communication",
        title: "Communication",
        items: [
          {
            id: "provider-messages",
            label: "Messages",
            description: "Customer chats and booking inquiries",
            href: "/dashboard?tab=messages",
            icon: MessageSquare,
            keywords: "messages chat customers",
            match: (p, t) => p.startsWith("/dashboard") && t === "messages",
          },
          {
            id: "provider-notifications",
            label: "Notifications",
            description: "New bookings and staff offer alerts",
            href: "/dashboard?tab=notifications",
            icon: Bell,
            keywords: "notifications alerts",
            match: (p, t) => p.startsWith("/dashboard") && t === "notifications",
          },
        ],
      },
      {
        id: "provider-account",
        title: "Account & Settings",
        items: [
          {
            id: "provider-profile",
            label: "Profile",
            description: "Business profile and public details",
            href: "/dashboard?tab=profile",
            icon: Store,
            keywords: "profile business details",
            match: (p, t) => p.startsWith("/dashboard") && t === "profile",
          },
          {
            id: "provider-settings",
            label: "Settings",
            description: "Assignment mode, travel buffer & security",
            href: "/dashboard?tab=profile#account-settings",
            icon: Settings,
            keywords: "settings account password security",
            match: () => false,
          },
        ],
      },
    ];
  }

  if (user.role === "STAFF") {
    return [
      {
        id: "staff-workspace",
        title: "Field & Job Workspace",
        items: [
          {
            id: "staff-overview",
            label: "Overview",
            description: "Today's assignments and quick status",
            href: "/dashboard?tab=overview",
            icon: LayoutDashboard,
            keywords: "overview dashboard today",
            match: (p, t) => p.startsWith("/dashboard") && (!t || t === "overview"),
          },
          {
            id: "staff-offers",
            label: "Job Offers",
            description: "Review and accept available job offers",
            href: "/dashboard?tab=overview#job-offers",
            icon: Sparkles,
            keywords: "job offers accept reject pending",
            match: () => false,
          },
          {
            id: "staff-assigned-jobs",
            label: "Assigned Jobs",
            description: "Active appointments and status updates",
            href: "/dashboard?tab=bookings",
            icon: CalendarCheck,
            keywords: "assigned jobs bookings appointments",
            match: (p, t) => p.startsWith("/dashboard") && t === "bookings",
          },
          {
            id: "staff-schedule",
            label: "Schedule",
            description: "Working hours and leave calendar",
            href: "/dashboard?tab=schedule",
            icon: Clock,
            keywords: "schedule hours leave",
            match: (p, t) => p.startsWith("/dashboard") && t === "schedule",
          },
        ],
      },
      {
        id: "staff-communication",
        title: "Communication",
        items: [
          {
            id: "staff-notifications",
            label: "Notifications",
            description: "New job offers and schedule updates",
            href: "/dashboard?tab=notifications",
            icon: Bell,
            keywords: "notifications alerts offers",
            match: (p, t) => p.startsWith("/dashboard") && t === "notifications",
          },
          {
            id: "staff-messages",
            label: "Messages",
            description: "Coordinate with customers and provider",
            href: "/dashboard?tab=messages",
            icon: MessageSquare,
            keywords: "messages chat",
            match: (p, t) => p.startsWith("/dashboard") && t === "messages",
          },
        ],
      },
      {
        id: "staff-account",
        title: "Account & Skills",
        items: [
          {
            id: "staff-profile",
            label: "Profile",
            description: "Personal info and verified skills",
            href: "/dashboard?tab=profile",
            icon: UserCheck,
            keywords: "profile skills details",
            match: (p, t) => p.startsWith("/dashboard") && t === "profile",
          },
          {
            id: "staff-settings",
            label: "Settings",
            description: "Password and account preferences",
            href: "/dashboard?tab=profile#account-settings",
            icon: Settings,
            keywords: "settings password account",
            match: () => false,
          },
        ],
      },
    ];
  }

  if (user.role === "ADMIN") {
    return [
      {
        id: "admin-core",
        title: "Admin Operations",
        items: [
          {
            id: "admin-overview",
            label: "Overview",
            description: "Platform metrics and recent activity",
            href: "/admin",
            icon: LayoutDashboard,
            keywords: "overview dashboard kpi analytics",
            match: (p) => p === "/admin",
          },
          {
            id: "admin-providers",
            label: "Providers",
            description: "Manage providers and KYC verifications",
            href: "/admin/providers",
            icon: Store,
            keywords: "providers verifications kyc",
            match: (p) => p.startsWith("/admin/providers") || p.startsWith("/admin/verifications"),
          },
          {
            id: "admin-users",
            label: "Customers and Users",
            description: "User directory and customer accounts",
            href: "/admin/users",
            icon: Users,
            keywords: "customers users accounts",
            match: (p) => p.startsWith("/admin/users") || p.startsWith("/admin/customers"),
          },
          {
            id: "admin-services",
            label: "Services",
            description: "Review, approve, and feature listings",
            href: "/admin/services",
            icon: Briefcase,
            keywords: "services categories listings",
            match: (p) => p.startsWith("/admin/services") || p.startsWith("/admin/categories"),
          },
          {
            id: "admin-bookings",
            label: "Bookings",
            description: "Monitor platform bookings and disputes",
            href: "/admin/bookings",
            icon: CalendarCheck,
            keywords: "bookings orders schedule",
            match: (p) => p.startsWith("/admin/bookings"),
          },
        ],
      },
      {
        id: "admin-finance-ops",
        title: "Finance & Operations",
        items: [
          {
            id: "admin-finance",
            label: "Finance and Refunds",
            description: "Transactions, refunds, and payout approvals",
            href: "/admin/transactions",
            icon: CreditCard,
            keywords: "finance refunds transactions payouts",
            match: (p) =>
              p.startsWith("/admin/transactions") ||
              p.startsWith("/admin/refunds") ||
              p.startsWith("/admin/payouts"),
          },
          {
            id: "admin-operations",
            label: "Operations",
            description: "Verifications, abuse reports, and cache",
            href: "/admin/verifications",
            icon: Activity,
            keywords: "operations verifications moderation",
            match: (p) =>
              p.startsWith("/admin/abuse-reports") ||
              p.startsWith("/admin/cache") ||
              p.startsWith("/admin/audit-logs"),
          },
          {
            id: "admin-notifications",
            label: "Notifications",
            description: "System alerts and support messages",
            href: "/admin/notifications",
            icon: Bell,
            keywords: "notifications alerts messages",
            match: (p) => p.startsWith("/admin/notifications") || p.startsWith("/admin/messages"),
          },
        ],
      },
      {
        id: "admin-account",
        title: "Account",
        items: [
          {
            id: "admin-profile",
            label: "Profile",
            description: "Admin profile and 2FA status",
            href: "/admin/account-settings",
            icon: UserCog,
            keywords: "profile account 2fa totp",
            match: (p) => p.startsWith("/admin/account-settings"),
          },
          {
            id: "admin-settings",
            label: "Settings",
            description: "Personal account & workspace settings",
            href: "/dashboard?tab=profile",
            icon: Settings,
            keywords: "settings preferences",
            match: (p, t) => p.startsWith("/dashboard") && t === "profile",
          },
        ],
      },
    ];
  }

  // SUPER_ADMIN
  return [
    {
      id: "superadmin-governance",
      title: "Platform Governance",
      items: [
        {
          id: "sa-overview",
          label: "Overview",
          description: "Executive platform telemetry and health",
          href: "/admin",
          icon: LayoutDashboard,
          keywords: "overview dashboard telemetry",
          match: (p) => p === "/admin",
        },
        {
          id: "sa-admins",
          label: "Admin Management",
          description: "Manage admin accounts and 2FA resets",
          href: "/admin/roles",
          icon: ShieldCheck,
          keywords: "admin management super admin",
          match: (p) => p.startsWith("/admin/roles"),
        },
        {
          id: "sa-roles",
          label: "Role Management",
          description: "RBAC role permissions and access rules",
          href: "/admin/roles#permissions",
          icon: KeyRound,
          keywords: "role management rbac permissions",
          match: () => false,
        },
      ],
    },
    {
      id: "superadmin-marketplace",
      title: "Marketplace & Users",
      items: [
        {
          id: "sa-providers",
          label: "Providers",
          description: "Provider accounts and verification queue",
          href: "/admin/providers",
          icon: Store,
          keywords: "providers verifications",
          match: (p) => p.startsWith("/admin/providers") || p.startsWith("/admin/verifications"),
        },
        {
          id: "sa-users",
          label: "Users",
          description: "All platform users and customers",
          href: "/admin/users",
          icon: Users,
          keywords: "users customers accounts",
          match: (p) => p.startsWith("/admin/users") || p.startsWith("/admin/customers"),
        },
        {
          id: "sa-services",
          label: "Services",
          description: "Catalog, categories, and service settings",
          href: "/admin/services",
          icon: Briefcase,
          keywords: "services catalog categories",
          match: (p) => p.startsWith("/admin/services") || p.startsWith("/admin/categories"),
        },
        {
          id: "sa-bookings",
          label: "Bookings",
          description: "Platform-wide bookings and refunds",
          href: "/admin/bookings",
          icon: CalendarCheck,
          keywords: "bookings orders",
          match: (p) => p.startsWith("/admin/bookings"),
        },
      ],
    },
    {
      id: "superadmin-system",
      title: "Finance, Settings & Security",
      items: [
        {
          id: "sa-finance",
          label: "Finance",
          description: "Transactions, ledger, payouts, and reports",
          href: "/admin/transactions",
          icon: Wallet,
          keywords: "finance transactions payouts reports",
          match: (p) =>
            p.startsWith("/admin/transactions") ||
            p.startsWith("/admin/refunds") ||
            p.startsWith("/admin/payouts") ||
            p.startsWith("/admin/reports"),
        },
        {
          id: "sa-platform-settings",
          label: "Platform Settings",
          description: "Commission rate, branding, and site config",
          href: "/admin/website-settings",
          icon: SlidersHorizontal,
          keywords: "platform settings commission website config",
          match: (p) => p.startsWith("/admin/website-settings"),
        },
        {
          id: "sa-system-ops",
          label: "System Operations",
          description: "Cache revalidation and outbox operations",
          href: "/admin/cache",
          icon: ServerCog,
          keywords: "system operations cache outbox",
          match: (p) => p.startsWith("/admin/cache"),
        },
        {
          id: "sa-security",
          label: "Security",
          description: "TOTP 2FA and admin account security",
          href: "/admin/account-settings",
          icon: ShieldAlert,
          keywords: "security 2fa totp password",
          match: (p) => p.startsWith("/admin/account-settings"),
        },
        {
          id: "sa-audit",
          label: "Audit and Operations",
          description: "Immutable admin and security audit trail",
          href: "/admin/audit-logs",
          icon: FileText,
          keywords: "audit logs security operations",
          match: (p) => p.startsWith("/admin/audit-logs"),
        },
      ],
    },
  ];
}
