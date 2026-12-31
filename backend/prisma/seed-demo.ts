import bcrypt from "bcryptjs";
import {
  PrismaClient,
  PriceType,
  ServiceDeliveryType,
  StaffAssignmentMode,
  StaffType,
  TravelCalculationMode,
} from "@prisma/client";

const prisma = new PrismaClient();

export const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || "DemoPass123!";
const DEMO_EMAIL_SUFFIX = "@crescent.test";

export const VERIFIED_MUMBAI_PIN_CODES = [
  { pinCode: "400053", locality: "Andheri West / Oshiwara", city: "Mumbai", state: "Maharashtra", source: "India Post (Andheri H.O)" },
  { pinCode: "400058", locality: "Andheri West (D.N. Nagar / Azad Nagar)", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400059", locality: "J.B. Nagar / Marol", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400060", locality: "Jogeshwari East", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400062", locality: "Goregaon West", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400063", locality: "Goregaon East", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400064", locality: "Malad West", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400065", locality: "Aarey Colony", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400066", locality: "Borivali East", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400067", locality: "Kandivali West / Charkop", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400069", locality: "Andheri East", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400090", locality: "Bangur Nagar (Malad West)", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400091", locality: "Borivali (Borivali H.O)", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400092", locality: "Borivali West", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400093", locality: "Chakala MIDC (Andheri East)", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400095", locality: "Malad West (Kharodi)", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400097", locality: "Malad East", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400101", locality: "Kandivali East", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400102", locality: "Jogeshwari West / Oshiwara", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400103", locality: "IC Colony / Mandapeshwar", city: "Mumbai", state: "Maharashtra", source: "India Post" },
  { pinCode: "400104", locality: "Goregaon West (Motilal Nagar)", city: "Mumbai", state: "Maharashtra", source: "India Post" },
] as const;

const STANDARD_WORKING_HOURS = {
  monday: [{ start: "09:00", end: "20:00" }],
  tuesday: [{ start: "09:00", end: "20:00" }],
  wednesday: [{ start: "09:00", end: "20:00" }],
  thursday: [{ start: "09:00", end: "20:00" }],
  friday: [{ start: "09:00", end: "20:00" }],
  saturday: [{ start: "09:30", end: "18:30" }],
  sunday: [],
};

const SKILL_DEFINITIONS = [
  { name: "Desktop Support", slug: "desktop-support", category: "IT" },
  { name: "Laptop Repair", slug: "laptop-repair", category: "IT" },
  { name: "Windows Installation", slug: "windows-installation", category: "IT" },
  { name: "Networking", slug: "networking", category: "IT" },
  { name: "Printer Support", slug: "printer-support", category: "IT" },
  { name: "CCTV Installation", slug: "cctv-installation", category: "IT" },
  { name: "Server Maintenance", slug: "server-maintenance", category: "IT" },
  { name: "Electrical Repair", slug: "electrical-repair", category: "Electrical" },
  { name: "Wiring", slug: "wiring", category: "Electrical" },
  { name: "Fan Installation", slug: "fan-installation", category: "Electrical" },
  { name: "Switchboard Repair", slug: "switchboard-repair", category: "Electrical" },
  { name: "Lighting Installation", slug: "lighting-installation", category: "Electrical" },
  { name: "Electrical Inspection", slug: "electrical-inspection", category: "Electrical" },
] as const;

interface ProviderSpec {
  key: string;
  email: string;
  name: string;
  businessName: string;
  city: string;
  address: string;
  bio: string;
  avatarUrl: string;
  pinCodes: string[];
  assignmentMode: StaffAssignmentMode;
  travelMode: TravelCalculationMode;
  skillSlugs: string[];
  staff: Array<{
    email: string;
    name: string;
    role: string;
    staffType: StaffType;
    skillSlugs: string[];
  }>;
}

const PROVIDER_SPECS: ProviderSpec[] = [
  {
    key: "mumbai-it",
    email: `demo.provider.mumbai-it${DEMO_EMAIL_SUFFIX}`,
    name: "Rohan Deshmukh",
    businessName: "Mumbai IT Solutions",
    city: "Mumbai",
    address: "204, Crystal Plaza, Andheri West, Mumbai",
    bio: "Full-stack desktop, laptop, server, and business IT support across Andheri to Goregaon.",
    avatarUrl: "/images/provider-40.jpg",
    pinCodes: ["400053", "400058", "400059", "400060", "400062", "400063", "400069", "400093", "400102"],
    assignmentMode: "AUTOMATIC",
    travelMode: "DISTANCE_BASED",
    skillSlugs: ["desktop-support", "laptop-repair", "windows-installation", "networking", "server-maintenance"],
    staff: [
      { email: `demo.staff.1${DEMO_EMAIL_SUFFIX}`, name: "Aarav Kulkarni", role: "Senior Systems Engineer", staffType: "REGULAR", skillSlugs: ["desktop-support", "laptop-repair", "windows-installation", "server-maintenance"] },
      { email: `demo.staff.2${DEMO_EMAIL_SUFFIX}`, name: "Neha Sawant", role: "IT & Network Specialist", staffType: "FREELANCER", skillSlugs: ["desktop-support", "windows-installation", "networking", "server-maintenance"] },
    ],
  },
  {
    key: "andheri-care",
    email: `demo.provider.andheri-care${DEMO_EMAIL_SUFFIX}`,
    name: "Vikram Joshi",
    businessName: "Andheri Computer Care",
    city: "Mumbai",
    address: "Shop 12, Marol Naka, Andheri East, Mumbai",
    bio: "Dedicated laptop hardware, SSD/RAM upgrades, and printer support in Andheri & Jogeshwari.",
    avatarUrl: "/images/provider-41.jpg",
    pinCodes: ["400053", "400058", "400059", "400060", "400069", "400093", "400102"],
    assignmentMode: "MANUAL",
    travelMode: "FIXED",
    skillSlugs: ["desktop-support", "laptop-repair", "windows-installation", "printer-support"],
    staff: [
      { email: `demo.staff.3${DEMO_EMAIL_SUFFIX}`, name: "Siddharth Nair", role: "Laptop Hardware Technician", staffType: "REGULAR", skillSlugs: ["desktop-support", "laptop-repair", "printer-support"] },
      { email: `demo.staff.4${DEMO_EMAIL_SUFFIX}`, name: "Pooja Parab", role: "OS & Software Engineer", staffType: "REGULAR", skillSlugs: ["desktop-support", "laptop-repair", "windows-installation", "printer-support"] },
    ],
  },
  {
    key: "western-tech",
    email: `demo.provider.western-tech${DEMO_EMAIL_SUFFIX}`,
    name: "Karan Malhotra",
    businessName: "Western Tech Support",
    city: "Mumbai",
    address: "18, Oshiwara Link Road, Jogeshwari West, Mumbai",
    bio: "Remote software troubleshooting, Microsoft 365 setup, and onsite workstation care.",
    avatarUrl: "/images/provider-42.jpg",
    pinCodes: ["400053", "400060", "400062", "400063", "400064", "400090", "400102", "400104"],
    assignmentMode: "AUTOMATIC",
    travelMode: "FIXED",
    skillSlugs: ["desktop-support", "windows-installation", "networking", "printer-support"],
    staff: [
      { email: `demo.staff.5${DEMO_EMAIL_SUFFIX}`, name: "Tanvi Shetty", role: "Remote Support Lead", staffType: "REGULAR", skillSlugs: ["desktop-support", "windows-installation", "networking", "printer-support"] },
      { email: `demo.staff.6${DEMO_EMAIL_SUFFIX}`, name: "Omkar Patil", role: "Field Support Engineer", staffType: "FREELANCER", skillSlugs: ["desktop-support", "windows-installation", "networking", "printer-support"] },
    ],
  },
  {
    key: "goregaon-it",
    email: `demo.provider.goregaon-it${DEMO_EMAIL_SUFFIX}`,
    name: "Priya Menon",
    businessName: "Goregaon IT Services",
    city: "Mumbai",
    address: "B-14, Film City Road, Goregaon East, Mumbai",
    bio: "Home & studio IT care, Wi-Fi optimization, and Aarey/Goregaon/Malad onsite support.",
    avatarUrl: "/images/provider-43.jpg",
    pinCodes: ["400062", "400063", "400064", "400065", "400097", "400104"],
    assignmentMode: "MANUAL",
    travelMode: "DISTANCE_BASED",
    skillSlugs: ["desktop-support", "laptop-repair", "networking", "cctv-installation"],
    staff: [
      { email: `demo.staff.7${DEMO_EMAIL_SUFFIX}`, name: "Pratik Kamble", role: "Network & CCTV Technician", staffType: "REGULAR", skillSlugs: ["desktop-support", "networking", "cctv-installation"] },
      { email: `demo.staff.8${DEMO_EMAIL_SUFFIX}`, name: "Sneha Iyer", role: "PC & Laptop Specialist", staffType: "REGULAR", skillSlugs: ["desktop-support", "laptop-repair", "networking"] },
    ],
  },
  {
    key: "malad-net",
    email: `demo.provider.malad-net${DEMO_EMAIL_SUFFIX}`,
    name: "Harish Verma",
    businessName: "Malad Computer & Network Care",
    city: "Mumbai",
    address: "301, Evershine Mall, Malad West, Mumbai",
    bio: "Structured LAN cabling, router setup, IP cameras, and office printer servicing.",
    avatarUrl: "/images/provider-44.jpg",
    pinCodes: ["400064", "400067", "400090", "400095", "400097", "400101"],
    assignmentMode: "AUTOMATIC",
    travelMode: "FIXED",
    skillSlugs: ["networking", "printer-support", "cctv-installation", "desktop-support"],
    staff: [
      { email: `demo.staff.9${DEMO_EMAIL_SUFFIX}`, name: "Nikhil More", role: "Network & CCTV Installer", staffType: "REGULAR", skillSlugs: ["networking", "cctv-installation", "printer-support"] },
      { email: `demo.staff.10${DEMO_EMAIL_SUFFIX}`, name: "Rutuja Bane", role: "IT & Printer Technician", staffType: "FREELANCER", skillSlugs: ["networking", "printer-support", "desktop-support", "cctv-installation"] },
    ],
  },
  {
    key: "kandivali-it",
    email: `demo.provider.kandivali-it${DEMO_EMAIL_SUFFIX}`,
    name: "Sandeep Gupta",
    businessName: "Kandivali IT Maintenance",
    city: "Mumbai",
    address: "22, Thakur Village, Kandivali East, Mumbai",
    bio: "AMC contracts, small-office server maintenance, and workstation support for Kandivali & Borivali.",
    avatarUrl: "/images/provider-45.jpg",
    pinCodes: ["400066", "400067", "400091", "400092", "400097", "400101", "400103"],
    assignmentMode: "MANUAL",
    travelMode: "FIXED",
    skillSlugs: ["server-maintenance", "networking", "desktop-support", "windows-installation"],
    staff: [
      { email: `demo.staff.11${DEMO_EMAIL_SUFFIX}`, name: "Kunal Chavan", role: "Server & Infrastructure Engineer", staffType: "REGULAR", skillSlugs: ["server-maintenance", "networking", "desktop-support"] },
      { email: `demo.staff.12${DEMO_EMAIL_SUFFIX}`, name: "Anjali Rao", role: "Systems Administrator", staffType: "REGULAR", skillSlugs: ["server-maintenance", "networking", "windows-installation", "desktop-support"] },
    ],
  },
  {
    key: "borivali-tech",
    email: `demo.provider.borivali-tech${DEMO_EMAIL_SUFFIX}`,
    name: "Meera Kulkarni",
    businessName: "Borivali Technical Services",
    city: "Mumbai",
    address: "9, IC Colony Road, Borivali West, Mumbai",
    bio: "Combined IT hardware, UPS, CCTV, and home electrical maintenance across Borivali & Kandivali.",
    avatarUrl: "/images/avatar-50.jpg",
    pinCodes: ["400066", "400067", "400091", "400092", "400101", "400103"],
    assignmentMode: "AUTOMATIC",
    travelMode: "DISTANCE_BASED",
    skillSlugs: ["laptop-repair", "cctv-installation", "electrical-repair", "electrical-inspection", "wiring"],
    staff: [
      { email: `demo.staff.13${DEMO_EMAIL_SUFFIX}`, name: "Rakesh Shinde", role: "Multi-Skill IT & Electrical Tech", staffType: "REGULAR", skillSlugs: ["laptop-repair", "cctv-installation", "electrical-repair", "electrical-inspection"] },
      { email: `demo.staff.14${DEMO_EMAIL_SUFFIX}`, name: "Deepak Yadav", role: "Field Technician", staffType: "FREELANCER", skillSlugs: ["laptop-repair", "cctv-installation", "electrical-repair", "wiring", "electrical-inspection"] },
    ],
  },
  {
    key: "mumbai-elec",
    email: `demo.provider.mumbai-elec${DEMO_EMAIL_SUFFIX}`,
    name: "Rajesh Parab",
    businessName: "Mumbai Electrical Solutions",
    city: "Mumbai",
    address: "45, S.V. Road, Andheri West, Mumbai",
    bio: "Licensed residential and commercial electrical fault diagnosis, MCB/DB work, and wiring.",
    avatarUrl: "/images/avatar-51.jpg",
    pinCodes: ["400053", "400058", "400059", "400060", "400062", "400063", "400064", "400069", "400093", "400102"],
    assignmentMode: "AUTOMATIC",
    travelMode: "DISTANCE_BASED",
    skillSlugs: ["electrical-repair", "wiring", "switchboard-repair", "electrical-inspection"],
    staff: [
      { email: `demo.staff.15${DEMO_EMAIL_SUFFIX}`, name: "Manoj Tawde", role: "Senior Licensed Electrician", staffType: "REGULAR", skillSlugs: ["electrical-repair", "wiring", "switchboard-repair", "electrical-inspection"] },
      { email: `demo.staff.16${DEMO_EMAIL_SUFFIX}`, name: "Ganesh Kadam", role: "Commercial Electrician", staffType: "FREELANCER", skillSlugs: ["electrical-repair", "wiring", "switchboard-repair", "electrical-inspection"] },
    ],
  },
  {
    key: "western-elec",
    email: `demo.provider.western-elec${DEMO_EMAIL_SUFFIX}`,
    name: "Suresh Bane",
    businessName: "Western Line Electrical Services",
    city: "Mumbai",
    address: "102, Link Road, Malad West, Mumbai",
    bio: "Fans, lighting, inverter/UPS connections, and electrical inspections from Goregaon to Borivali.",
    avatarUrl: "/images/avatar-52.jpg",
    pinCodes: ["400062", "400063", "400064", "400065", "400066", "400067", "400090", "400091", "400092", "400095", "400097", "400101", "400103", "400104"],
    assignmentMode: "MANUAL",
    travelMode: "FIXED",
    skillSlugs: ["fan-installation", "lighting-installation", "electrical-repair", "electrical-inspection"],
    staff: [
      { email: `demo.staff.17${DEMO_EMAIL_SUFFIX}`, name: "Vinayak Rane", role: "Lighting & Fan Specialist", staffType: "REGULAR", skillSlugs: ["fan-installation", "lighting-installation", "electrical-repair"] },
      { email: `demo.staff.18${DEMO_EMAIL_SUFFIX}`, name: "Amol Jadhav", role: "Inspection & Power Technician", staffType: "REGULAR", skillSlugs: ["fan-installation", "lighting-installation", "electrical-repair", "electrical-inspection"] },
    ],
  },
  {
    key: "reliable-elec",
    email: `demo.provider.reliable-elec${DEMO_EMAIL_SUFFIX}`,
    name: "Nitin Salvi",
    businessName: "Reliable Home Electricians",
    city: "Mumbai",
    address: "7, Lokhandwala Complex, Andheri West, Mumbai",
    bio: "Fast home electrical repairs, switchboards, geyser/AC points, and earthing safety checks.",
    avatarUrl: "/images/provider-40.jpg",
    pinCodes: ["400053", "400058", "400060", "400062", "400064", "400066", "400067", "400090", "400092", "400102", "400104"],
    assignmentMode: "AUTOMATIC",
    travelMode: "FIXED",
    skillSlugs: ["electrical-repair", "switchboard-repair", "fan-installation", "wiring", "lighting-installation"],
    staff: [
      { email: `demo.staff.19${DEMO_EMAIL_SUFFIX}`, name: "Sagar Bhosale", role: "Home Electrical Technician", staffType: "REGULAR", skillSlugs: ["electrical-repair", "switchboard-repair", "fan-installation", "wiring", "lighting-installation"] },
      { email: `demo.staff.20${DEMO_EMAIL_SUFFIX}`, name: "Tejas Mhatre", role: "Emergency Electrician", staffType: "FREELANCER", skillSlugs: ["electrical-repair", "switchboard-repair", "fan-installation", "wiring", "lighting-installation"] },
    ],
  },
];

interface ServiceSpec {
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  categorySlug: "it-support" | "electrical";
  providerKey: string;
  deliveryType: ServiceDeliveryType;
  price: number;
  priceType: PriceType;
  durationMinutes: number;
  instantBooking: boolean;
  featured: boolean;
  image: string;
  includes: string[];
  skillSlugs: string[];
}

function buildServices(): ServiceSpec[] {
  const itImg = "/images/services/appliance.jpg";
  const itThumb = "/images/service-thumb-03.jpg";
  const elecImg = "/images/services/electrical.jpg";
  const elecSafety =
    " Safety notice: Work is performed strictly within licensed residential/commercial low-voltage scope; high-tension utility mains and structural meter-room modifications require utility authority approval.";

  const raw: ServiceSpec[] = [];
  const add = (s: Omit<ServiceSpec, "slug"> & { slug?: string }) => {
    const slug =
      s.slug ||
      `demo-${s.categorySlug === "it-support" ? "it" : "elec"}-${s.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")}`;
    raw.push({ ...s, slug });
  };

  // Group 1: Desktop & Laptop Support (20 ONSITE)
  const group1: Array<[string, string, number, number, PriceType, string[]]> = [
    ["Desktop Computer Repair", "andheri-care", 699, 60, "STARTING_FROM", ["desktop-support"]],
    ["Laptop Repair & Diagnostics", "mumbai-it", 599, 60, "STARTING_FROM", ["laptop-repair"]],
    ["Laptop Screen Replacement", "andheri-care", 1299, 90, "STARTING_FROM", ["laptop-repair"]],
    ["Laptop Keyboard Replacement", "andheri-care", 799, 60, "STARTING_FROM", ["laptop-repair"]],
    ["SSD Installation & Upgrade", "mumbai-it", 549, 45, "FIXED", ["desktop-support", "laptop-repair"]],
    ["RAM Upgrade Service", "andheri-care", 399, 30, "FIXED", ["desktop-support", "laptop-repair"]],
    ["Custom Desktop Computer Assembly", "mumbai-it", 1499, 120, "FIXED", ["desktop-support"]],
    ["Gaming PC Thermal & Fan Maintenance", "goregaon-it", 999, 90, "FIXED", ["desktop-support"]],
    ["Laptop Hinge & Body Fabrication", "borivali-tech", 899, 90, "STARTING_FROM", ["laptop-repair"]],
    ["Laptop Battery & DC Jack Replacement", "andheri-care", 699, 45, "STARTING_FROM", ["laptop-repair"]],
    ["Desktop Power Supply (SMPS) Replacement", "western-tech", 499, 45, "FIXED", ["desktop-support"]],
    ["Motherboard Level Diagnostics", "mumbai-it", 799, 60, "STARTING_FROM", ["desktop-support", "laptop-repair"]],
    ["Computer Internal Dust Cleaning & Thermal Paste", "goregaon-it", 649, 60, "FIXED", ["desktop-support", "laptop-repair"]],
    ["Laptop Touchpad & Trackpad Repair", "borivali-tech", 699, 60, "STARTING_FROM", ["laptop-repair"]],
    ["Hard Drive to SSD Cloning & Migration", "andheri-care", 899, 90, "FIXED", ["desktop-support", "laptop-repair"]],
    ["BIOS & Firmware Troubleshooting", "mumbai-it", 699, 60, "FIXED", ["desktop-support"]],
    ["Data Recovery Assessment (HDD/SSD)", "mumbai-it", 799, 60, "STARTING_FROM", ["desktop-support"]],
    ["Graphics Card & Dual-Monitor Setup", "goregaon-it", 599, 45, "FIXED", ["desktop-support"]],
    ["UPS Battery & Desktop Backup Setup", "borivali-tech", 499, 45, "FIXED", ["desktop-support"]],
    ["Workstation Ergonomic & Dock Setup", "western-tech", 749, 60, "FIXED", ["desktop-support"]],
  ];
  for (const [title, providerKey, price, durationMinutes, priceType, skillSlugs] of group1) {
    add({
      title,
      shortDescription: `Onsite ${title.toLowerCase()} across Mumbai western suburbs.`,
      description: `Professional onsite ${title.toLowerCase()} performed at your home or office with antistatic tools and transparent parts/labor reporting.`,
      categorySlug: "it-support",
      providerKey,
      deliveryType: "ONSITE",
      price,
      priceType,
      durationMinutes,
      instantBooking: priceType === "FIXED",
      featured: price >= 1000,
      image: itImg,
      includes: ["Hardware inspection & diagnostic report", "Clean component fitting & post-test verification", "Excludes replacement spare part cost unless quoted"],
      skillSlugs,
    });
  }

  // Group 2: Software & Remote IT Support (15 REMOTE)
  const group2: Array<[string, string, number, number, PriceType, string[]]> = [
    ["Remote Desktop Support Session", "western-tech", 399, 45, "FIXED", ["windows-installation"]],
    ["Windows Troubleshooting & Boot Repair", "mumbai-it", 499, 60, "FIXED", ["windows-installation"]],
    ["Operating System Installation & Setup", "western-tech", 799, 90, "FIXED", ["windows-installation"]],
    ["Software Installation & Configuration", "western-tech", 349, 30, "FIXED", ["windows-installation"]],
    ["Virus & Malware Removal (Remote)", "mumbai-it", 599, 60, "FIXED", ["windows-installation"]],
    ["Cloud & Local Data Backup Setup", "kandivali-it", 699, 60, "FIXED", ["windows-installation"]],
    ["Computer Performance Optimization", "western-tech", 449, 45, "FIXED", ["desktop-support", "windows-installation"]],
    ["Blue Screen (BSOD) Crash Diagnosis", "mumbai-it", 599, 60, "FIXED", ["windows-installation"]],
    ["Device Driver Installation & Update", "western-tech", 299, 30, "FIXED", ["windows-installation"]],
    ["Microsoft Office & Outlook Setup", "western-tech", 499, 45, "FIXED", ["windows-installation"]],
    ["Business Email & IMAP/SMTP Configuration", "kandivali-it", 599, 45, "FIXED", ["networking"]],
    ["Remote Printer Driver & Queue Fix", "andheri-care", 349, 30, "FIXED", ["printer-support"]],
    ["Remote VPN & Work-From-Home Setup", "kandivali-it", 699, 60, "FIXED", ["networking"]],
    ["Remote Data Migration Assistance", "mumbai-it", 899, 90, "HOURLY", ["windows-installation"]],
    ["Remote IT Security & Browser Hardening", "western-tech", 499, 45, "FIXED", ["windows-installation"]],
  ];
  for (const [title, providerKey, price, durationMinutes, priceType, skillSlugs] of group2) {
    add({
      title,
      shortDescription: `Fast remote ${title.toLowerCase()} with zero travel wait.`,
      description: `Live remote ${title.toLowerCase()} delivered securely via encrypted screen-sharing session. No physical PIN code required.`,
      categorySlug: "it-support",
      providerKey,
      deliveryType: "REMOTE",
      price,
      priceType,
      durationMinutes,
      instantBooking: true,
      featured: title.includes("Remote Desktop") || title.includes("Virus"),
      image: itThumb,
      includes: ["Encrypted remote session", "Configuration & stability check", "Follow-up summary notes"],
      skillSlugs,
    });
  }

  // Group 3: Network, Printer & CCTV Services (15: 12 ONSITE + 3 REMOTE)
  const group3: Array<[string, string, ServiceDeliveryType, number, number, string[]]> = [
    ["Wi-Fi Router Installation & Coverage Setup", "malad-net", "ONSITE", 599, 60, ["networking"]],
    ["Wi-Fi Dead-Zone & Mesh Troubleshooting", "goregaon-it", "ONSITE", 699, 60, ["networking"]],
    ["Structured LAN Cable Installation", "malad-net", "ONSITE", 999, 90, ["networking"]],
    ["Office Network Switch & Patch Panel Setup", "malad-net", "ONSITE", 1499, 120, ["networking"]],
    ["Printer Installation & Wi-Fi Sharing", "andheri-care", "ONSITE", 499, 45, ["printer-support"]],
    ["Laser & Inkjet Printer Repair", "andheri-care", "ONSITE", 699, 60, ["printer-support"]],
    ["Document Scanner Configuration", "western-tech", "REMOTE", 399, 30, ["printer-support"]],
    ["Network Printer Setup (Multi-User)", "malad-net", "ONSITE", 649, 60, ["printer-support", "networking"]],
    ["CCTV Camera Installation (4-Channel)", "malad-net", "ONSITE", 2499, 180, ["cctv-installation"]],
    ["CCTV DVR/NVR Troubleshooting", "borivali-tech", "ONSITE", 699, 60, ["cctv-installation"]],
    ["IP Camera & Mobile Viewing Setup", "goregaon-it", "ONSITE", 799, 60, ["cctv-installation", "networking"]],
    ["Remote Router Port & DNS Diagnostics", "malad-net", "REMOTE", 449, 45, ["networking"]],
    ["Remote Network Diagnostics & Speed Audit", "western-tech", "REMOTE", 499, 45, ["networking"]],
    ["Biometric Attendance & LAN Integration", "malad-net", "ONSITE", 1199, 90, ["networking"]],
    ["Intercom & Smart Door Camera Networking", "borivali-tech", "ONSITE", 899, 90, ["cctv-installation", "networking"]],
  ];
  for (const [title, providerKey, deliveryType, price, durationMinutes, skillSlugs] of group3) {
    add({
      title,
      shortDescription: `${deliveryType === "REMOTE" ? "Remote" : "Onsite"} ${title.toLowerCase()}.`,
      description: `${deliveryType === "REMOTE" ? "Remote" : "Onsite"} ${title.toLowerCase()} for homes, clinics, and offices across the Western Suburbs.`,
      categorySlug: "it-support",
      providerKey,
      deliveryType,
      price,
      priceType: price >= 1400 ? "STARTING_FROM" : "FIXED",
      durationMinutes,
      instantBooking: price < 1400,
      featured: title.includes("CCTV Camera Installation"),
      image: itImg,
      includes: ["Signal/connectivity testing", "Device & user access verification", "Cables/hardware billed separately if needed"],
      skillSlugs,
    });
  }

  // Group 4: Server & Business IT Maintenance (10: 6 ONSITE + 4 REMOTE)
  const group4: Array<[string, string, ServiceDeliveryType, number, number, PriceType, string[]]> = [
    ["Small Office Server Maintenance", "kandivali-it", "ONSITE", 1999, 120, "STARTING_FROM", ["server-maintenance"]],
    ["Remote Server Health & Log Monitoring", "kandivali-it", "REMOTE", 1299, 60, "FIXED", ["server-maintenance"]],
    ["Small Office IT Maintenance Visit", "mumbai-it", "ONSITE", 1499, 120, "HOURLY", ["desktop-support", "networking"]],
    ["Annual IT Maintenance Contract Assessment", "kandivali-it", "ONSITE", 999, 90, "FIXED", ["server-maintenance", "desktop-support"]],
    ["IT Equipment Inventory & Audit Inspection", "mumbai-it", "ONSITE", 1299, 90, "FIXED", ["server-maintenance"]],
    ["NAS Storage & Office Backup Setup", "kandivali-it", "ONSITE", 1799, 120, "STARTING_FROM", ["server-maintenance", "networking"]],
    ["Remote Active Directory & User Policy Setup", "kandivali-it", "REMOTE", 1499, 90, "HOURLY", ["server-maintenance"]],
    ["Remote Server Backup Verification", "mumbai-it", "REMOTE", 899, 60, "FIXED", ["server-maintenance"]],
    ["Remote IT Architecture Consultation", "mumbai-it", "REMOTE", 999, 60, "FIXED", ["server-maintenance", "networking"]],
    ["Office UPS & Rack Cabling Inspection", "kandivali-it", "ONSITE", 1199, 90, "FIXED", ["server-maintenance", "networking"]],
  ];
  for (const [title, providerKey, deliveryType, price, durationMinutes, priceType, skillSlugs] of group4) {
    add({
      title,
      shortDescription: `Business-grade ${title.toLowerCase()}.`,
      description: `Reliable ${title.toLowerCase()} tailored for SMB offices, clinics, and retail outlets.`,
      categorySlug: "it-support",
      providerKey,
      deliveryType,
      price,
      priceType,
      durationMinutes,
      instantBooking: priceType === "FIXED",
      featured: false,
      image: itThumb,
      includes: ["Health & uptime checklist", "Backup/redundancy recommendations", "Written service log"],
      skillSlugs,
    });
  }

  // Group 5: Electrical Installation & Repairs (25 ONSITE)
  const group5: Array<[string, string, number, number, PriceType, string[]]> = [
    ["Electrical Fault Diagnosis", "mumbai-elec", 449, 45, "FIXED", ["electrical-repair"]],
    ["Switchboard Repair & Refitting", "reliable-elec", 499, 45, "FIXED", ["switchboard-repair"]],
    ["Modular Switch Replacement (Up to 4)", "reliable-elec", 349, 30, "FIXED", ["switchboard-repair"]],
    ["Power Socket Installation (6A/16A)", "reliable-elec", 399, 45, "FIXED", ["switchboard-repair", "wiring"]],
    ["Burnt Socket Repair & Terminal Rewire", "mumbai-elec", 449, 45, "FIXED", ["switchboard-repair", "electrical-repair"]],
    ["Ceiling Fan Installation", "western-elec", 449, 45, "FIXED", ["fan-installation"]],
    ["Ceiling Fan Repair & Capacitor Replacement", "western-elec", 399, 45, "FIXED", ["fan-installation", "electrical-repair"]],
    ["Kitchen / Bathroom Exhaust Fan Installation", "western-elec", 499, 60, "FIXED", ["fan-installation"]],
    ["Wall Light & Batten Installation", "western-elec", 349, 30, "FIXED", ["lighting-installation"]],
    ["LED Panel & Downlight Replacement", "western-elec", 399, 45, "FIXED", ["lighting-installation"]],
    ["Tube Light & Holder Installation", "reliable-elec", 299, 30, "FIXED", ["lighting-installation"]],
    ["Decorative & False-Ceiling Lighting Setup", "western-elec", 999, 90, "STARTING_FROM", ["lighting-installation"]],
    ["Chandelier Installation & Mounting", "western-elec", 1499, 120, "STARTING_FROM", ["lighting-installation"]],
    ["MCB / RCCB Replacement", "mumbai-elec", 549, 45, "FIXED", ["electrical-repair", "switchboard-repair"]],
    ["Electrical Wiring Repair (Internal/Surface)", "mumbai-elec", 699, 60, "STARTING_FROM", ["wiring", "electrical-repair"]],
    ["New Point Electrical Wiring", "reliable-elec", 799, 90, "STARTING_FROM", ["wiring"]],
    ["Short-Circuit Troubleshooting", "mumbai-elec", 599, 60, "FIXED", ["electrical-repair"]],
    ["Sudden Power Failure Diagnosis", "mumbai-elec", 549, 45, "FIXED", ["electrical-repair"]],
    ["Home Inverter & Battery Connection", "western-elec", 899, 90, "FIXED", ["wiring", "electrical-repair"]],
    ["Inverter Troubleshooting & Bypass Check", "western-elec", 499, 45, "FIXED", ["electrical-repair"]],
    ["Electrical Doorbell Installation", "reliable-elec", 299, 30, "FIXED", ["switchboard-repair"]],
    ["Video Doorbell Power & Wiring Setup", "borivali-tech", 799, 60, "FIXED", ["wiring", "electrical-repair"]],
    ["Geyser 16A Electrical Connection & MCB", "reliable-elec", 499, 45, "FIXED", ["switchboard-repair", "wiring"]],
    ["AC 20A/25A Power Point & Isolator Setup", "reliable-elec", 699, 60, "FIXED", ["switchboard-repair", "wiring"]],
    ["Heavy Appliance Electrical Connection", "mumbai-elec", 449, 45, "FIXED", ["electrical-repair"]],
  ];
  for (const [title, providerKey, price, durationMinutes, priceType, skillSlugs] of group5) {
    add({
      title,
      shortDescription: `Safe onsite ${title.toLowerCase()} by verified electricians.`,
      description: `Onsite ${title.toLowerCase()} using insulated tools and IS-compliant accessories.${elecSafety}`,
      categorySlug: "electrical",
      providerKey,
      deliveryType: "ONSITE",
      price,
      priceType,
      durationMinutes,
      instantBooking: priceType === "FIXED",
      featured: title.includes("Chandelier") || title.includes("Inverter"),
      image: elecImg,
      includes: ["Circuit isolation & safety test", "Load & polarity verification", "Spares/switches billed separately unless supplied"],
      skillSlugs,
    });
  }

  // Group 6: Electrical Inspection & Maintenance (15 ONSITE)
  const group6: Array<[string, string, number, number, PriceType, string[]]> = [
    ["Distribution Board (DB) Inspection", "mumbai-elec", 699, 60, "FIXED", ["electrical-inspection"]],
    ["Home Earthing & Voltage Inspection", "mumbai-elec", 799, 60, "FIXED", ["electrical-inspection"]],
    ["Office Electrical Maintenance Visit", "mumbai-elec", 1499, 120, "HOURLY", ["electrical-repair", "electrical-inspection"]],
    ["Commercial Electrical Safety Inspection", "mumbai-elec", 1999, 120, "STARTING_FROM", ["electrical-inspection"]],
    ["Electrical Load Assessment & Balancing", "western-elec", 1299, 90, "FIXED", ["electrical-inspection"]],
    ["Emergency Electrical Fault Repair", "reliable-elec", 799, 60, "FIXED", ["electrical-repair"]],
    ["Preventive Home Electrical Maintenance", "reliable-elec", 999, 90, "FIXED", ["electrical-inspection", "electrical-repair"]],
    ["Complete Home Electrical Inspection", "western-elec", 1199, 90, "FIXED", ["electrical-inspection"]],
    ["Home UPS & Surge Protection Check", "western-elec", 599, 45, "FIXED", ["electrical-inspection"]],
    ["ELCB / RCCB Trip Testing & Calibration", "mumbai-elec", 649, 45, "FIXED", ["electrical-inspection"]],
    ["Kitchen Electrical Load & Socket Audit", "reliable-elec", 699, 60, "FIXED", ["electrical-inspection"]],
    ["Monsoon Moisture & Leakage Safety Check", "mumbai-elec", 749, 60, "FIXED", ["electrical-inspection"]],
    ["3-Phase Panel & Phase-Failure Inspection", "mumbai-elec", 1499, 90, "STARTING_FROM", ["electrical-inspection"]],
    ["Shop & Clinic Lighting Energy Audit", "western-elec", 899, 60, "FIXED", ["electrical-inspection", "lighting-installation"]],
    ["Old Flat Rewiring Survey & Estimate", "borivali-tech", 699, 60, "FIXED", ["electrical-inspection", "wiring"]],
  ];
  for (const [title, providerKey, price, durationMinutes, priceType, skillSlugs] of group6) {
    add({
      title,
      shortDescription: `Preventive ${title.toLowerCase()} for homes & offices.`,
      description: `Detailed ${title.toLowerCase()} with thermal/voltage multimeter checks and practical safety recommendations.${elecSafety}`,
      categorySlug: "electrical",
      providerKey,
      deliveryType: "ONSITE",
      price,
      priceType,
      durationMinutes,
      instantBooking: priceType === "FIXED",
      featured: false,
      image: elecImg,
      includes: ["Multimeter & earth-leakage check", "Written safety findings", "Repair work quoted separately"],
      skillSlugs,
    });
  }

  // Group 7: Additional Specialist IT & Electrical Services (10: 5 REMOTE + 5 ONSITE)
  const group7: Array<[string, "it-support" | "electrical", string, ServiceDeliveryType, number, number, string[]]> = [
    ["Remote Backup & Ransomware Readiness Review", "it-support", "kandivali-it", "REMOTE", 999, 60, ["server-maintenance"]],
    ["Remote Mac & Cross-Platform Office Setup", "it-support", "western-tech", "REMOTE", 549, 45, ["windows-installation"]],
    ["Remote Cloud Drive & Google Workspace Sync", "it-support", "mumbai-it", "REMOTE", 649, 60, ["networking"]],
    ["Remote CCTV Playback & Export Assistance", "it-support", "malad-net", "REMOTE", 449, 45, ["cctv-installation"]],
    ["Remote IT Consultation for Home Office", "it-support", "western-tech", "REMOTE", 499, 45, ["desktop-support", "networking"]],
    ["Onsite Home Office IT & Power Surge Setup", "it-support", "borivali-tech", "ONSITE", 1199, 90, ["desktop-support", "networking"]],
    ["Smart Wi-Fi Switch & Dimmer Installation", "electrical", "western-elec", "ONSITE", 799, 60, ["switchboard-repair", "wiring"]],
    ["Dedicated Router & Modem UPS Power Setup", "electrical", "borivali-tech", "ONSITE", 499, 45, ["wiring", "electrical-repair"]],
    ["Sub-Meter & Split-AC Timer Installation", "electrical", "reliable-elec", "ONSITE", 849, 60, ["switchboard-repair", "wiring"]],
    ["Outdoor Weatherproof Socket & Light Fitting", "electrical", "mumbai-elec", "ONSITE", 699, 60, ["lighting-installation", "wiring"]],
  ];
  for (const [title, categorySlug, providerKey, deliveryType, price, durationMinutes, skillSlugs] of group7) {
    add({
      title,
      shortDescription: `Specialist ${deliveryType.toLowerCase()} ${title.toLowerCase()}.`,
      description: `Specialized ${title.toLowerCase()} tailored for modern Mumbai homes and small businesses.${
        categorySlug === "electrical" ? elecSafety : ""
      }`,
      categorySlug,
      providerKey,
      deliveryType,
      price,
      priceType: "FIXED",
      durationMinutes,
      instantBooking: true,
      featured: false,
      image: categorySlug === "electrical" ? elecImg : itThumb,
      includes: ["Pre-check & configuration", "End-to-end functional test"],
      skillSlugs,
    });
  }

  return raw;
}

const CUSTOMER_SPECS = [
  {
    email: `demo.customer.andheri${DEMO_EMAIL_SUFFIX}`,
    name: "Ananya Sharma",
    firstName: "Ananya",
    lastName: "Sharma",
    phone: "+91 98200 11001",
    city: "Mumbai",
    addresses: [
      {
        label: "Home (Andheri West)",
        houseNumber: "B-402",
        building: "Sea Breeze Apartments",
        street: "JP Road, Seven Bungalows, Andheri West",
        landmark: "Near Versova Metro Station",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400053",
        latitude: 19.1306,
        longitude: 72.8213,
        isDefault: true,
      },
      {
        label: "Office (Andheri East)",
        houseNumber: "305",
        building: "Solitaire Corporate Park",
        street: "Guru Hargovindji Road, Chakala, Andheri East",
        landmark: "Near Chakala Metro",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400069",
        latitude: 19.1136,
        longitude: 72.8697,
        isDefault: false,
      },
    ],
  },
  {
    email: `demo.customer.goregaon${DEMO_EMAIL_SUFFIX}`,
    name: "Karan Mehta",
    firstName: "Karan",
    lastName: "Mehta",
    phone: "+91 98200 11002",
    city: "Mumbai",
    addresses: [
      {
        label: "Home (Goregaon East)",
        houseNumber: "1104",
        building: "Oberoi Woods",
        street: "Mohan Gokhale Road, Goregaon East",
        landmark: "Near Oberoi Mall",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400063",
        latitude: 19.1726,
        longitude: 72.8606,
        isDefault: true,
      },
    ],
  },
  {
    email: `demo.customer.malad${DEMO_EMAIL_SUFFIX}`,
    name: "Priya Nair",
    firstName: "Priya",
    lastName: "Nair",
    phone: "+91 98200 11003",
    city: "Mumbai",
    addresses: [
      {
        label: "Home (Malad West)",
        houseNumber: "A-701",
        building: "Interface Heights",
        street: "New Link Road, Mindspace, Malad West",
        landmark: "Near Inorbit Mall",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400064",
        latitude: 19.1802,
        longitude: 72.8367,
        isDefault: true,
      },
    ],
  },
  {
    email: `demo.customer.kandivali${DEMO_EMAIL_SUFFIX}`,
    name: "Rohan Verma",
    firstName: "Rohan",
    lastName: "Verma",
    phone: "+91 98200 11004",
    city: "Mumbai",
    addresses: [
      {
        label: "Home (Kandivali East)",
        houseNumber: "502",
        building: "Vicinia Residency",
        street: "Thakur Village, Kandivali East",
        landmark: "Near Thakur College",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400101",
        latitude: 19.2094,
        longitude: 72.8744,
        isDefault: true,
      },
    ],
  },
  {
    email: `demo.customer.borivali${DEMO_EMAIL_SUFFIX}`,
    name: "Sneha Kulkarni",
    firstName: "Sneha",
    lastName: "Kulkarni",
    phone: "+91 98200 11005",
    city: "Mumbai",
    addresses: [
      {
        label: "Home (Borivali West)",
        houseNumber: "C-203",
        building: "Satyam Shivam Heights",
        street: "LT Road, Borivali West",
        landmark: "Near Borivali Station",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400092",
        latitude: 19.2307,
        longitude: 72.8567,
        isDefault: true,
      },
    ],
  },
];

async function cleanupDemoData() {
  console.info("[DemoSeed] Cleaning up @crescent.test demo records...");
  const demoServices = await prisma.service.findMany({
    where: { slug: { startsWith: "demo-" } },
    select: { id: true },
  });
  const demoServiceIds = demoServices.map((s) => s.id);
  if (demoServiceIds.length > 0) {
    await prisma.serviceSkill.deleteMany({ where: { serviceId: { in: demoServiceIds } } });
    await prisma.service.deleteMany({ where: { id: { in: demoServiceIds } } });
  }
  const demoUsers = await prisma.user.findMany({
    where: { email: { endsWith: DEMO_EMAIL_SUFFIX } },
    select: { id: true },
  });
  const demoUserIds = demoUsers.map((u) => u.id);
  if (demoUserIds.length > 0) {
    await prisma.staffMember.deleteMany({ where: { providerId: { in: demoUserIds } } });
    await prisma.customerAddress.deleteMany({ where: { userId: { in: demoUserIds } } });
    await prisma.providerSubscription.deleteMany({ where: { providerId: { in: demoUserIds } } });
    await prisma.verificationRequest.deleteMany({ where: { userId: { in: demoUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: demoUserIds } } });
  }
  console.info("[DemoSeed] Cleanup complete.");
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data when NODE_ENV=production.");
  }

  if (process.argv.includes("--cleanup")) {
    await cleanupDemoData();
    return;
  }

  console.info("[DemoSeed] Seeding Crescent IT & Electrical demo dataset (Andheri to Borivali, Mumbai)...");
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  // 1. Demo Admin
  const demoAdmin = await prisma.user.upsert({
    where: { email: `demo.admin${DEMO_EMAIL_SUFFIX}` },
    create: {
      email: `demo.admin${DEMO_EMAIL_SUFFIX}`,
      passwordHash,
      name: "Demo Operations Admin",
      firstName: "Demo",
      lastName: "Admin",
      role: "ADMIN",
      city: "Mumbai",
      country: "India",
      isVerifiedProvider: true,
      emailVerified: new Date(),
    },
    update: {},
  });

  // 2. Categories (upsert IT Support & Computer Services; reuse/ensure Electrical Services)
  const itCategory = await prisma.category.upsert({
    where: { slug: "it-support" },
    create: {
      name: "IT Support & Computer Services",
      slug: "it-support",
      description: "Desktop, laptop, software, networking, printer, CCTV, and business IT maintenance.",
      icon: "Laptop",
      imageUrl: "/images/services/appliance.jpg",
      sortOrder: 1,
      isActive: true,
      featured: true,
    },
    update: {
      name: "IT Support & Computer Services",
      isActive: true,
      featured: true,
    },
  });

  const electricalCategory = await prisma.category.upsert({
    where: { slug: "electrical" },
    create: {
      name: "Electrical Services",
      slug: "electrical",
      description: "Home and office electrical installation, repair, fault diagnosis, and safety inspections.",
      icon: "Zap",
      imageUrl: "/images/services/electrical.jpg",
      sortOrder: 2,
      isActive: true,
      featured: true,
    },
    update: {
      name: "Electrical Services",
      isActive: true,
      featured: true,
    },
  });

  const categoriesBySlug = {
    "it-support": itCategory.id,
    electrical: electricalCategory.id,
  };

  // 3. Skills
  const skillIdBySlug = new Map<string, string>();
  for (const sk of SKILL_DEFINITIONS) {
    const record = await prisma.skill.upsert({
      where: { slug: sk.slug },
      create: {
        name: sk.name,
        slug: sk.slug,
        category: sk.category,
        isActive: true,
      },
      update: {
        isActive: true,
        category: sk.category,
      },
    });
    skillIdBySlug.set(sk.slug, record.id);
  }

  // 4. Demo Membership Plan (maxServices: 50 so providers can publish freely)
  const demoPlan = await prisma.membershipPlan.upsert({
    where: { slug: "demo-partner-pro" },
    create: {
      name: "Demo Partner Pro",
      slug: "demo-partner-pro",
      price: 0,
      durationDays: 365,
      maxServices: 50,
      features: ["Up to 50 published services", "Staff & automatic offer scheduling"],
      isActive: true,
    },
    update: {
      maxServices: 50,
      isActive: true,
    },
  });

  // 5. Demo Providers & Staff
  const providerIdByKey = new Map<string, string>();
  const staffIdsByProviderAndSkill = new Map<string, Array<{ staffId: string; skillSlugs: string[] }>>();

  for (const p of PROVIDER_SPECS) {
    const provider = await prisma.user.upsert({
      where: { email: p.email },
      create: {
        email: p.email,
        passwordHash,
        name: p.name,
        businessName: p.businessName,
        role: "PROVIDER",
        city: p.city,
        country: "India",
        address: p.address,
        bio: p.bio,
        avatarUrl: p.avatarUrl,
        isVerifiedProvider: true,
        isActive: true,
        emailVerified: new Date(),
        servicePinCodes: p.pinCodes,
        workingHours: STANDARD_WORKING_HOURS,
        bookingBufferMinutes: 15,
        minBookingNoticeMinutes: 60,
        maxAdvanceBookingDays: 90,
        timezone: "Asia/Kolkata",
        staffAssignmentMode: p.assignmentMode,
        initialOfferDelayMinutes: 0,
        staffOfferTimeoutMinutes: 15,
        travelCalculationMode: p.travelMode,
        fixedTravelBufferMinutes: 30,
        travelSafetyMarginMinutes: 15,
        travelFallbackBufferMinutes: 45,
      },
      update: {
        businessName: p.businessName,
        isVerifiedProvider: true,
        isActive: true,
        servicePinCodes: p.pinCodes,
        workingHours: STANDARD_WORKING_HOURS,
        staffAssignmentMode: p.assignmentMode,
        travelCalculationMode: p.travelMode,
      },
    });
    providerIdByKey.set(p.key, provider.id);

    const existingSub = await prisma.providerSubscription.findFirst({
      where: { providerId: provider.id, status: "ACTIVE" },
    });
    if (!existingSub) {
      await prisma.providerSubscription.create({
        data: {
          providerId: provider.id,
          planId: demoPlan.id,
          status: "ACTIVE",
          startsAt: new Date(),
          endsAt: new Date(Date.now() + 365 * 86_400_000),
        },
      });
    }

    const existingVer = await prisma.verificationRequest.findFirst({
      where: { userId: provider.id, status: "APPROVED" },
    });
    if (!existingVer) {
      await prisma.verificationRequest.create({
        data: {
          userId: provider.id,
          documentType: "GST & Business Registration",
          documentUrl: "/images/hero-professionals.jpg",
          status: "APPROVED",
          reviewedBy: demoAdmin.id,
          reviewedAt: new Date(),
        },
      });
    }

    const staffList: Array<{ staffId: string; skillSlugs: string[] }> = [];
    for (const s of p.staff) {
      const staffUser = await prisma.user.upsert({
        where: { email: s.email },
        create: {
          email: s.email,
          passwordHash,
          name: s.name,
          role: "STAFF",
          employerId: provider.id,
          city: "Mumbai",
          country: "India",
          isActive: true,
          emailVerified: new Date(),
        },
        update: {
          employerId: provider.id,
          isActive: true,
        },
      });

      let staffMember = await prisma.staffMember.findFirst({
        where: { userId: staffUser.id },
      });
      if (!staffMember) {
        staffMember = await prisma.staffMember.create({
          data: {
            providerId: provider.id,
            userId: staffUser.id,
            name: s.name,
            email: s.email,
            role: s.role,
            staffType: s.staffType,
            isActive: true,
            workingHours: STANDARD_WORKING_HOURS,
          },
        });
      }

      for (const skSlug of s.skillSlugs) {
        const skillId = skillIdBySlug.get(skSlug);
        if (!skillId) continue;
        await prisma.staffSkill.upsert({
          where: {
            staffMemberId_skillId: {
              staffMemberId: staffMember.id,
              skillId,
            },
          },
          create: {
            staffMemberId: staffMember.id,
            skillId,
            approvedById: provider.id,
          },
          update: {},
        });
      }
      staffList.push({ staffId: staffMember.id, skillSlugs: s.skillSlugs });
    }
    staffIdsByProviderAndSkill.set(p.key, staffList);
  }

  // 6. Demo Services (110 distinct services)
  const services = buildServices();
  const serviceIdsByProvider = new Map<string, string[]>();

  for (const svc of services) {
    const providerId = providerIdByKey.get(svc.providerKey);
    if (!providerId) throw new Error(`Unknown providerKey: ${svc.providerKey}`);

    const record = await prisma.service.upsert({
      where: { slug: svc.slug },
      create: {
        title: svc.title,
        slug: svc.slug,
        shortDescription: svc.shortDescription,
        description: svc.description,
        price: svc.price,
        currency: "INR",
        priceType: svc.priceType,
        durationMinutes: svc.durationMinutes,
        status: "PUBLISHED",
        deliveryType: svc.deliveryType,
        instantBooking: svc.instantBooking,
        featured: svc.featured,
        city: "Mumbai",
        country: "India",
        gallery: [svc.image],
        includes: svc.includes,
        inheritProviderPinCodes: true,
        servicePinCodes: [],
        categoryId: categoriesBySlug[svc.categorySlug],
        providerId,
      },
      update: {
        title: svc.title,
        shortDescription: svc.shortDescription,
        description: svc.description,
        price: svc.price,
        priceType: svc.priceType,
        durationMinutes: svc.durationMinutes,
        status: "PUBLISHED",
        deliveryType: svc.deliveryType,
        instantBooking: svc.instantBooking,
        featured: svc.featured,
        gallery: [svc.image],
        includes: svc.includes,
        inheritProviderPinCodes: true,
        categoryId: categoriesBySlug[svc.categorySlug],
        providerId,
      },
    });

    for (const skSlug of svc.skillSlugs) {
      const skillId = skillIdBySlug.get(skSlug);
      if (!skillId) continue;
      await prisma.serviceSkill.upsert({
        where: {
          serviceId_skillId: {
            serviceId: record.id,
            skillId,
          },
        },
        create: {
          serviceId: record.id,
          skillId,
        },
        update: {},
      });
    }

    const list = serviceIdsByProvider.get(svc.providerKey) ?? [];
    list.push(record.id);
    serviceIdsByProvider.set(svc.providerKey, list);
  }

  // Ensure each demo staff member's serviceIds includes services for their provider
  for (const p of PROVIDER_SPECS) {
    const provServices = serviceIdsByProvider.get(p.key) ?? [];
    const staffList = staffIdsByProviderAndSkill.get(p.key) ?? [];
    for (const st of staffList) {
      await prisma.staffMember.update({
        where: { id: st.staffId },
        data: { serviceIds: provServices },
      });
    }
  }

  // 7. Demo Customers & Saved Addresses
  for (const c of CUSTOMER_SPECS) {
    const cust = await prisma.user.upsert({
      where: { email: c.email },
      create: {
        email: c.email,
        passwordHash,
        name: c.name,
        firstName: c.firstName,
        lastName: c.lastName,
        phone: c.phone,
        role: "CUSTOMER",
        city: c.city,
        country: "India",
        isActive: true,
        emailVerified: new Date(),
      },
      update: {
        name: c.name,
        phone: c.phone,
        isActive: true,
      },
    });

    const existingCount = await prisma.customerAddress.count({
      where: { userId: cust.id },
    });
    if (existingCount === 0) {
      for (const addr of c.addresses) {
        await prisma.customerAddress.create({
          data: {
            userId: cust.id,
            ...addr,
          },
        });
      }
    }
  }

  console.info(
    `[DemoSeed] Complete: ${VERIFIED_MUMBAI_PIN_CODES.length} verified PIN codes, 2 categories, ${PROVIDER_SPECS.length} providers, 20 staff, ${CUSTOMER_SPECS.length} customers, ${services.length} services.`
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[DemoSeed] Error:", err);
    process.exit(1);
  });
