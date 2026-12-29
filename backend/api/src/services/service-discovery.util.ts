import type { Prisma } from "@crescent/db";
import { isValidIndianPinCode, type ServiceDeliveryType } from "@crescent/shared";
import { AuthApiException } from "../auth/auth.types";

export interface DiscoveryLocationParams {
  deliveryType?: string;
  pinCode?: string;
  location?: string;
}

export function parseDiscoveryParams(query: {
  deliveryType?: string;
  pinCode?: string;
  location?: string;
}): {
  deliveryType?: ServiceDeliveryType;
  pinCode: string;
  location: string;
} {
  const rawDelivery = query.deliveryType?.trim().toUpperCase();
  let deliveryType: ServiceDeliveryType | undefined;
  if (rawDelivery) {
    if (rawDelivery !== "REMOTE" && rawDelivery !== "ONSITE") {
      throw new AuthApiException(
        "Invalid deliveryType. Allowed values are REMOTE or ONSITE.",
        400
      );
    }
    deliveryType = rawDelivery;
  }

  const pinCode = query.pinCode?.trim() || "";
  if (pinCode && !isValidIndianPinCode(pinCode)) {
    throw new AuthApiException(
      "Invalid Indian PIN code. Enter a 6-digit PIN starting with 1-9.",
      400
    );
  }

  const location = query.location?.trim() || "";
  return { deliveryType, pinCode, location };
}

function buildOnsiteLocationFilter(
  pinCode: string,
  location: string
): Prisma.ServiceWhereInput {
  if (pinCode) {
    return {
      deliveryType: "ONSITE",
      OR: [
        { servicePinCodes: { has: pinCode } },
        {
          inheritProviderPinCodes: true,
          provider: { servicePinCodes: { has: pinCode } },
        },
      ],
    };
  }

  if (location) {
    return {
      deliveryType: "ONSITE",
      OR: [
        { city: { contains: location, mode: "insensitive" } },
        { address: { contains: location, mode: "insensitive" } },
        { country: { contains: location, mode: "insensitive" } },
        ...(isValidIndianPinCode(location)
          ? [
              { servicePinCodes: { has: location } },
              {
                inheritProviderPinCodes: true,
                provider: { servicePinCodes: { has: location } },
              },
            ]
          : []),
      ],
    };
  }

  // No location selected: onsite services are hidden from public discovery
  return {
    deliveryType: "ONSITE",
    id: "__location_required__",
  };
}

/**
 * Builds the Prisma visibility filter enforcing REMOTE vs ONSITE discovery rules:
 * - REMOTE: always visible regardless of pinCode/location.
 * - ONSITE: visible only when pinCode/location matches coverage; hidden when location is missing.
 */
export function buildPublicDiscoveryWhere(
  params: DiscoveryLocationParams
): Prisma.ServiceWhereInput {
  const { deliveryType, pinCode, location } = parseDiscoveryParams(params);

  if (deliveryType === "REMOTE") {
    return { deliveryType: "REMOTE" };
  }

  if (deliveryType === "ONSITE") {
    return buildOnsiteLocationFilter(pinCode, location);
  }

  if (!pinCode && !location) {
    return { deliveryType: "REMOTE" };
  }

  return {
    OR: [
      { deliveryType: "REMOTE" },
      buildOnsiteLocationFilter(pinCode, location),
    ],
  };
}
