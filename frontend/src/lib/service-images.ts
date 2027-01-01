const STITCH_SERVICE_PHOTOS = [
  "/images/services/service_remote_it.jpg",
  "/images/services/service_laptop_repair.jpg",
  "/images/services/service_wifi_network.jpg",
  "/images/services/service_electrical_ups.jpg",
];

const CATEGORY_STITCH_IMAGES: Record<string, string> = {
  electrical: "/images/services/service_electrical_ups.jpg",
  "electrical-services": "/images/services/service_electrical_ups.jpg",
  "it-support": "/images/services/service_remote_it.jpg",
  "it-support-computer-services": "/images/services/service_remote_it.jpg",
  computer: "/images/services/service_laptop_repair.jpg",
  cleaning: "/images/services/cleaning.jpg",
  plumbing: "/images/services/plumbing.jpg",
  appliance: "/images/services/appliance.jpg",
  "car-wash": "/images/services/carwash.jpg",
  carpentry: "/images/services/carpentry.jpg",
  construction: "/images/services/carpentry.jpg",
  interior: "/images/services/cleaning.jpg",
};

export function getStitchServicePhoto(params: {
  slug: string;
  categorySlug: string;
  deliveryType?: "REMOTE" | "ONSITE";
  title?: string;
}): string {
  const lowerTitle = (params.title || params.slug).toLowerCase();
  if (lowerTitle.includes("wi-fi") || lowerTitle.includes("wifi") || lowerTitle.includes("network") || lowerTitle.includes("router") || lowerTitle.includes("lan")) {
    return "/images/services/service_wifi_network.jpg";
  }
  if (lowerTitle.includes("ups") || lowerTitle.includes("mcb") || lowerTitle.includes("inverter") || lowerTitle.includes("electrical") || lowerTitle.includes("switch")) {
    return "/images/services/service_electrical_ups.jpg";
  }
  if (lowerTitle.includes("laptop") || lowerTitle.includes("ssd") || lowerTitle.includes("ram") || lowerTitle.includes("desktop") || lowerTitle.includes("hardware")) {
    return "/images/services/service_laptop_repair.jpg";
  }
  if (params.deliveryType === "REMOTE") {
    return "/images/services/service_remote_it.jpg";
  }
  if (CATEGORY_STITCH_IMAGES[params.categorySlug]) {
    return CATEGORY_STITCH_IMAGES[params.categorySlug];
  }
  let hash = 0;
  for (let i = 0; i < params.slug.length; i++) {
    hash = (hash * 31 + params.slug.charCodeAt(i)) >>> 0;
  }
  return STITCH_SERVICE_PHOTOS[hash % STITCH_SERVICE_PHOTOS.length];
}
