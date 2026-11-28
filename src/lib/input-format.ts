export const phonePattern = String.raw`\+?(?=(?:\D*\d){8,15}\D*$)(?:\d+|\x28\d+\x29)(?:[ .\x2D]*(?:\d+|\x28\d+\x29))*`;
export const phoneMaxLength = 30;
export const leadPhoneLength = 10;
export const leadPhonePattern = `[0-9]{${leadPhoneLength}}`;
export const leadPhoneRegex = new RegExp(`^${leadPhonePattern}$`);

export function isPhoneNumber(value: string) {
  return new RegExp(`^(?:${phonePattern})$`).test(value);
}

const numericFields = {
  bedrooms: { label: "จำนวนห้องนอน", min: 0, max: 255, decimals: 0 },
  bathrooms: { label: "จำนวนห้องน้ำ", min: 0, max: 255, decimals: 0 },
  familyMembers: { label: "จำนวนสมาชิกในครอบครัว", min: 1, max: 99, decimals: 0 },
  usable_area_sqm: { label: "พื้นที่ใช้สอย", min: 0, max: 999999.99, decimals: 2 },
  starting_price: { label: "ราคาเริ่มต้น", min: 0, max: 9999999999.99, decimals: 2 },
  latitude: { label: "ละติจูด", min: -90, max: 90, decimals: 7 },
  longitude: { label: "ลองจิจูด", min: -180, max: 180, decimals: 7 },
  sort_order: { label: "ลำดับการแสดง", min: 0, max: 2147483647, decimals: 0 },
};

export type NumericField = keyof typeof numericFields;

export function numericInputProps(name: string | undefined) {
  if (!name || !Object.hasOwn(numericFields, name)) return {};
  const { min, max, decimals } = numericFields[name as NumericField];
  return { min, max, step: 10 ** -decimals };
}

export class InputFormatError extends Error {}

export function parseNumericInput(raw: unknown, field: NumericField) {
  if (raw == null || (typeof raw === "string" && !raw.trim())) return null;
  const { label, min, max, decimals } = numericFields[field];
  const text = typeof raw === "string" ? raw.trim() : "";
  const value = typeof raw === "number" ? raw : Number(text);
  const validSyntax = typeof raw === "number" || /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text);
  const fraction = text.split(".")[1]?.replace(/0+$/, "") ?? "";
  if (
    !validSyntax ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    fraction.length > decimals ||
    Number(value.toFixed(decimals)) !== value
  ) {
    const precision = decimals ? ` (ทศนิยมไม่เกิน ${decimals} ตำแหน่ง)` : " (จำนวนเต็ม)";
    throw new InputFormatError(`กรุณากรอก${label}ระหว่าง ${min} ถึง ${max}${precision}`);
  }
  return value;
}
