"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { useTranslation } from "@/components/language-provider";

/** Browser submission only; the project page owns the form fields and layout. */
export function LeadRegistrationForm({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [invalidField, setInvalidField] = useState<string>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(
      Array.from(new FormData(form)).filter(([, value]) => typeof value !== "string" || value.trim() !== ""),
    );
    setStatus("sending");
    setInvalidField(undefined);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!response.ok) {
        if (response.status === 400) {
          const result = await response.json();
          setInvalidField(result.field);
        }
        setStatus("error");
        return;
      }
      form.reset();
      setStatus("success");
    } catch {
      setStatus("error");
    }
  }
  if (status === "success")
    return (
      <div role="status" className="rounded-2xl bg-emerald-50 p-8 text-center text-emerald-800">
        <i className="fa-solid fa-circle-check text-4xl" aria-hidden="true" />
        <p className="mt-3 font-bold">{t({ th: "ส่งข้อมูลเรียบร้อย", en: "Your information has been sent." })}</p>
        <p className="mt-2 text-sm">
          {t({
            th: "ขอบคุณที่สนใจโครงการ MIDA ทีมงานจะติดต่อกลับโดยเร็วที่สุด",
            en: "Thank you for your interest in MIDA. Our team will contact you shortly.",
          })}
        </p>
      </div>
    );
  return (
    <form
      onSubmit={submit}
      onInvalid={(event) => {
        const input = event.target;
        if (input instanceof HTMLInputElement && input.name === "phone" && input.validity.patternMismatch) {
          input.setCustomValidity(
            t({
              th: "กรอกเบอร์โทรเป็นตัวเลข 10 หลัก เช่น 0812345678",
              en: "Enter a 10-digit phone number, such as 0812345678.",
            }),
          );
        }
      }}
      onInput={(event) => {
        const input = event.target;
        if (input instanceof HTMLInputElement && input.name === "phone") input.setCustomValidity("");
      }}
      className="lead-registration-form space-y-6"
    >
      <fieldset disabled={status === "sending"} className="min-w-0 space-y-6 disabled:opacity-60">
        {children}
      </fieldset>
      {status === "error" && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-600">
          {invalidField === "phone"
            ? t({
                th: "กรุณากรอกเบอร์โทรศัพท์เป็นตัวเลข 10 หลัก",
                en: "Enter a 10-digit phone number.",
              })
            : invalidField === "email"
              ? t({ th: "กรุณากรอกอีเมลให้ถูกต้อง", en: "Enter a valid email address." })
              : invalidField === "familyMembers"
                ? t({
                    th: "กรุณากรอกจำนวนสมาชิกในครอบครัวเป็นจำนวนเต็ม 1–99 คน",
                    en: "Enter a whole number from 1 to 99 for family members.",
                  })
                : t({
                    th: "ส่งข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
                    en: "Unable to send your information. Please try again.",
                  })}
        </p>
      )}
      <button
        type="submit"
        disabled={status === "sending"}
        className="button-primary min-h-13 w-full py-3.5 text-base disabled:opacity-60"
      >
        {status === "sending"
          ? t({ th: "กำลังส่ง…", en: "Sending…" })
          : t({ th: "ลงทะเบียนรับข้อเสนอพิเศษ", en: "Register for a special offer" })}
        <i
          className={`fa-solid ${status === "sending" ? "fa-spinner animate-spin" : "fa-arrow-right"}`}
          aria-hidden="true"
        />
      </button>
    </form>
  );
}
