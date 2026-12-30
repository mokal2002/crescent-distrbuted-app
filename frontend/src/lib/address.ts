export interface AddressFields {
  label?: string | null;
  recipientName?: string | null;
  phone?: string | null;
  houseNumber: string;
  building?: string | null;
  street: string;
  landmark?: string | null;
  city: string;
  state: string;
  country?: string | null;
  pinCode: string;
  instructions?: string | null;
}

export function formatCustomerAddress(addr: AddressFields): string {
  const line1 = [addr.houseNumber, addr.building].filter(Boolean).join(", ");
  const line2 = [addr.street, addr.landmark ? `Near ${addr.landmark}` : null]
    .filter(Boolean)
    .join(", ");
  const line3 = [addr.city, addr.state, addr.country || "India"]
    .filter(Boolean)
    .join(", ");
  return [line1, line2, `${line3} - ${addr.pinCode}`].filter(Boolean).join(", ");
}
