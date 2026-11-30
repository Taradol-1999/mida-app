export const propertyTypeLabels = {
  DETACHED_HOUSE: "บ้านเดี่ยว",
  SEMI_DETACHED: "บ้านแฝด",
  TOWNHOME: "ทาวน์โฮม",
  COMMERCIAL: "อาคารพาณิชย์",
} as const;

export type PropertyTypeCode = keyof typeof propertyTypeLabels;

export function isPropertyType(value: unknown): value is PropertyTypeCode {
  return typeof value === "string" && Object.hasOwn(propertyTypeLabels, value);
}

export function projectPropertyTypes(primary: PropertyTypeCode, additional: unknown): PropertyTypeCode[] {
  return [...new Set([primary, ...(Array.isArray(additional) ? additional.filter(isPropertyType) : [])])];
}

export const propertyTypeTranslations: Record<
  (typeof propertyTypeLabels)[PropertyTypeCode],
  { th: string; en: string }
> = {
  บ้านเดี่ยว: { th: "บ้านเดี่ยว", en: "Detached house" },
  บ้านแฝด: { th: "บ้านแฝด", en: "Semi-detached house" },
  ทาวน์โฮม: { th: "ทาวน์โฮม", en: "Townhome" },
  อาคารพาณิชย์: { th: "อาคารพาณิชย์", en: "Commercial building" },
};
