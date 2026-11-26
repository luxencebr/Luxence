"use client";
import { Suspense } from "react";
import PreRegistrationContent from "@/components/advertiser/pre-registration-content";
import { useSiteLocale } from "@/lib/site-locale";
import { uiText } from "@/lib/ui-text";

export default function AdvertiserRegistration() {
  const { locale } = useSiteLocale();
  return (
    <Suspense fallback={<div>{uiText(locale, "Carregando...")}</div>}>
      <PreRegistrationContent />
    </Suspense>
  );
}
