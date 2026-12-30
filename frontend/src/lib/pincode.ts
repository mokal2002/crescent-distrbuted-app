export const INDIAN_PINCODE_REGEX = /^[1-9][0-9]{5}$/;

export function isValidIndianPinCode(pin: string): boolean {
  return INDIAN_PINCODE_REGEX.test(pin.trim());
}
