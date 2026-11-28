import { after, NextResponse } from "next/server";
import { z } from "zod";
import { leadPhoneRegex } from "@/lib/input-format";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { leadAgeRanges, leadOccupations } from "@/lib/lead-options";
import { sendLeadNotificationEmail } from "@/lib/lead-notification-email";
import { takeRateLimit } from "@/lib/rate-limit";

const leadSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    phone: z.string().regex(leadPhoneRegex),
    email: z.string().trim().max(190).email().optional(),
    familyMembers: z
      .union([z.number(), z.string().trim().regex(/^\d+$/).transform(Number)])
      .pipe(z.number().int().min(1).max(99))
      .optional(),
    ageRange: z.enum(leadAgeRanges).optional(),
    occupation: z.enum(leadOccupations),
    province: z.string().trim().min(1).max(120).optional(),
    district: z.string().trim().min(1).max(120).optional(),
    subdistrict: z.string().min(1).max(120).optional(),
    residenceType: z.enum(["HOUSE", "CONDO", "DORMITORY"]).optional(),
    budget: z.string().min(1).max(80).optional(),
    preferredContactDate: z.string().date().optional(),
    preferredContactTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    consentNews: z.coerce.boolean().optional(),
    consentContact: z.coerce.boolean().optional(),
    projectId: z.string().uuid().optional(),
  })
  .refine(({ firstName, lastName }) => Array.from(`${firstName} ${lastName}`).length <= 120);

export async function POST(request: Request) {
  const rateLimit = takeRateLimit(`lead:${getClientIp(request) ?? "unknown"}`, 5, 10 * 60 * 1_000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: "ส่งข้อมูลบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfter) } },
    );
  }
  const parsed = leadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return NextResponse.json({ message: "กรุณาตรวจสอบข้อมูลที่กรอก", field }, { status: 400 });
  }
  const value = parsed.data;
  await prisma.lead.create({
    data: {
      project_id: value.projectId ?? null,
      name: `${value.firstName} ${value.lastName}`.trim(),
      first_name: value.firstName,
      last_name: value.lastName,
      phone: value.phone,
      email: value.email ?? null,
      family_members: value.familyMembers ?? null,
      age_range: value.ageRange ?? null,
      occupation: value.occupation,
      province: value.province ?? null,
      district: value.district ?? null,
      subdistrict: value.subdistrict ?? null,
      residence_type: value.residenceType ?? null,
      budget: value.budget ?? null,
      preferred_contact_date: value.preferredContactDate
        ? new Date(`${value.preferredContactDate}T00:00:00.000Z`)
        : null,
      preferred_contact_time: value.preferredContactTime
        ? new Date(`1970-01-01T${value.preferredContactTime}:00.000Z`)
        : null,
      consent_news: value.consentNews ?? false,
      consent_contact: value.consentContact ?? false,
    },
  });
  try {
    await prisma.activityLog.create({
      data: {
        area: "PUBLIC",
        action: "LEAD_CREATE",
        path: new URL(request.url).pathname,
        project_id: value.projectId ?? null,
        ip_address: getClientIp(request),
        detail: "ลงทะเบียนรับข้อเสนอพิเศษ",
      },
    });
  } catch (error) {
    console.error("Unable to write lead activity log", error);
  }
  after(async () => {
    try {
      await sendLeadNotificationEmail({
        projectId: value.projectId,
        name: `${value.firstName} ${value.lastName}`.trim(),
        phone: value.phone,
        ageRange: value.ageRange,
        occupation: value.occupation,
        province: value.province,
        district: value.district,
        budget: value.budget,
        preferredContactDate: value.preferredContactDate,
        preferredContactTime: value.preferredContactTime,
      });
    } catch (error) {
      console.error("Unable to send lead notification email", error);
    }
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
