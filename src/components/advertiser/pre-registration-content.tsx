"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import AccountStep from "@/components/advertiser/steps/account-step";
import StepNavigation from "@/components/advertiser/step-navigation";
import { useSiteLocale } from "@/lib/site-locale";
import { uiText } from "@/lib/ui-text";
import styles from "./pre-registration.module.css";

type Option = { id: number; label: string };
type RegistrationOptions = { city: string; state: string; priceOptions: Option[]; contactOptions: Option[] };

export default function PreRegistrationContent() {
  const router = useRouter();
  const { update: updateSession } = useSession();
  const { locale } = useSiteLocale();
  const t = (text: string) => uiText(locale, text);
  const [step, setStep] = useState(1);
  const [accountSubstep, setAccountSubstep] = useState(1);
  const [accountValid, setAccountValid] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [options, setOptions] = useState<RegistrationOptions | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const sendCodeRef = useRef<(() => Promise<boolean>) | null>(null);
  const [account, setAccount] = useState({
    name: "", email: "", password: "", confirmPassword: "", gender: "", preferences: [] as string[], emailVerified: false,
  });
  const [profileName, setProfileName] = useState("");
  const [age, setAge] = useState("");
  const [contact, setContact] = useState("");
  const [contactOptionId, setContactOptionId] = useState("");
  const [priceOptionId, setPriceOptionId] = useState("");
  const [price, setPrice] = useState("");
  const [city, setCity] = useState("Rio de Janeiro");
  const [state, setState] = useState("RJ");
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedImageUse, setAgreedImageUse] = useState(false);

  useEffect(() => {
    fetch("/api/register/pre-registration", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(t("Não foi possível carregar as opções."));
        const result = (await response.json()) as RegistrationOptions;
        setOptions(result);
        setCity(result.city);
        setState(result.state);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!photo) { setPreview(""); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const handleAccountUpdate = useCallback((data: Partial<typeof account>) => {
    setAccount((previous) => ({ ...previous, ...data }));
    if (data.name && !profileName) setProfileName(data.name);
  }, [profileName]);

  const canContinue = Boolean(
    options && photo && profileName.trim().length >= 2 && Number(age) >= 18 && Number(age) <= 99 &&
    contact.trim().length >= 6 && contactOptionId && priceOptionId && Number(price) > 0 &&
    city.trim() && /^[A-Za-z]{2}$/.test(state) && agreedTerms && agreedImageUse
  );

  async function requestCode() {
    if (!sendCodeRef.current) return false;
    setIsTransitioning(true);
    const sent = await sendCodeRef.current();
    setIsTransitioning(false);
    return sent;
  }

  const goNext = useCallback(() => {
    if (step === 1 && accountSubstep === 1) {
      void requestCode();
      return;
    }
    if (step === 2 && canContinue) setStep(3);
  }, [step, accountSubstep, canContinue]);

  const goBack = () => {
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
    else if (accountSubstep === 2) setAccountSubstep(1);
  };

  useEffect(() => {
    const onVerified = () => {
      setAccount((current) => {
        if (current.emailVerified) setStep(2);
        return current;
      });
    };
    window.addEventListener("emailVerified", onVerified);
    return () => window.removeEventListener("emailVerified", onVerified);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canContinue || saving) return;
    setSaving(true);
    setError("");
    const form = new FormData();
    form.set("accountName", account.name);
    form.set("email", account.email);
    form.set("password", account.password);
    form.set("gender", account.gender);
    account.preferences.forEach((preference) => form.append("preferences", preference));
    form.set("profileName", profileName.trim());
    form.set("age", age);
    form.set("contact", contact.trim());
    form.set("contactOptionId", contactOptionId);
    form.set("priceOptionId", priceOptionId);
    form.set("price", price);
    form.set("city", city.trim());
    form.set("state", state.trim().toUpperCase());
    form.set("agreedTerms", String(agreedTerms));
    form.set("agreedImageUse", String(agreedImageUse));
    if (photo) form.set("image", photo);

    try {
      const response = await fetch("/api/register/pre-registration", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("Não foi possível salvar o pré-cadastro."));

      const login = await signIn("credentials", { redirect: false, email: account.email, password: account.password });
      if (login?.error) {
        router.push("/signin?callbackUrl=%2Fprofile%2Fcomplete");
        return;
      }
      await updateSession({ producerId: String(result.producerId), signature: result.signature });
      router.push("/profile/complete");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Não foi possível salvar o pré-cadastro."));
    } finally {
      setSaving(false);
    }
  }

  return <main className={styles.page}>
    <section className={styles.card}>
      <p className={styles.kicker}>{t("Cadastro de anunciante")}</p>
      <h1>{step === 1 ? t("Crie sua conta") : step === 2 ? t("Pré-cadastro do perfil") : t("Revise e salve")}</h1>
      <p className={styles.intro}>{step === 1 ? t("Confirme seu e-mail para começar.") : step === 2 ? t("Preencha os dados básicos. Sua localização veio como sugestão e pode ser alterada.") : t("Seu pré-cadastro ficará privado. Você poderá continuar o perfil depois.")}</p>

      {step === 1 && <>
        <AccountStep
          formData={account}
          onUpdate={handleAccountUpdate}
          onValidate={setAccountValid}
          substep={accountSubstep}
          onSubstepChange={setAccountSubstep}
          onSendVerificationCode={(send) => { sendCodeRef.current = send; }}
        />
        <StepNavigation
          currentStep={1} totalSteps={2} substep={accountSubstep} totalSubsteps={2}
          onNext={goNext} onPrev={goBack} onSubmit={() => {}}
          canProceed={() => accountValid} canProceedSubstep={() => accountValid}
          onNextSubstep={goNext} onPrevSubstep={goBack}
          isTransitioning={isTransitioning}
        />
      </>}

      {step === 2 && options && <form onSubmit={(event) => { event.preventDefault(); if (canContinue) setStep(3); }} className={styles.form}>
        <label className={styles.wide}>{t("Foto do perfil")}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] || null)} required />
          {preview && <img src={preview} alt={t("Prévia da foto")} className={styles.preview} />}
        </label>
        <div className={styles.grid}>
          <label>{t("Nome para exibir no perfil")}<input value={profileName} onChange={(event) => setProfileName(event.target.value)} required minLength={2} maxLength={80} /></label>
          <label>{t("Idade")}<input type="number" min="18" max="99" value={age} onChange={(event) => setAge(event.target.value)} required /></label>
          <label>{t("Tipo de contato")}
            <select value={contactOptionId} onChange={(event) => setContactOptionId(event.target.value)} required><option value="">{t("Selecione")}</option>{options.contactOptions.map((option) => <option key={option.id} value={option.id}>{t(option.label)}</option>)}</select>
          </label>
          <label>{t("Contato")}<input value={contact} onChange={(event) => setContact(event.target.value)} required minLength={6} maxLength={100} /></label>
          <label>{t("Serviço e valor")}
            <select value={priceOptionId} onChange={(event) => setPriceOptionId(event.target.value)} required><option value="">{t("Selecione o serviço")}</option>{options.priceOptions.map((option) => <option key={option.id} value={option.id}>{t(option.label)}</option>)}</select>
          </label>
          <label>{t("Valor em reais")}<input type="number" min="0.01" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required /></label>
          <label>{t("Cidade")}<input value={city} onChange={(event) => setCity(event.target.value)} required maxLength={100} /></label>
          <label>{t("Estado (UF)")}<input value={state} onChange={(event) => setState(event.target.value.toUpperCase())} required minLength={2} maxLength={2} /></label>
        </div>
        <p className={styles.note}>{t("A localização foi estimada pela conexão. Confirme ou corrija antes de salvar; ela não será publicada enquanto o perfil estiver incompleto.")}</p>
        <div className={styles.consent}>
          <label><input type="checkbox" checked={agreedTerms} onChange={(event) => setAgreedTerms(event.target.checked)} /> <span>{t("Concordo com os")} <a href="/terms" target="_blank" rel="noreferrer">{t("termos de cadastro do site")}</a>.</span></label>
          <label><input type="checkbox" checked={agreedImageUse} onChange={(event) => setAgreedImageUse(event.target.checked)} /> <span>{t("Concordo com o uso das imagens para divulgação, conforme os")} <a href="/terms#direito-de-imagem" target="_blank" rel="noreferrer">{t("termos do site")}</a>.</span></label>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={goBack}>{t("Voltar")}</button>
          <button type="submit" disabled={!canContinue}>{t("Revisar pré-cadastro")}</button>
        </div>
      </form>}

      {step === 3 && <form onSubmit={submit} className={styles.form}>
        <dl className={styles.summary}>
          <div><dt>{t("E-mail verificado")}</dt><dd>{account.email}</dd></div>
          <div><dt>{t("Nome do perfil")}</dt><dd>{profileName}</dd></div>
          <div><dt>{t("Idade")}</dt><dd>{age}</dd></div>
          <div><dt>{t("Localização")}</dt><dd>{city} - {state.toUpperCase()}</dd></div>
          <div><dt>{t("Contato")}</dt><dd>{contact}</dd></div>
          <div><dt>{t("Valor")}</dt><dd>R$ {price}</dd></div>
        </dl>
        <p className={styles.note}>{t("Ao salvar, a conta e o perfil ficam guardados como rascunho privado. O perfil não aparece no catálogo até você completar os dados restantes.")}</p>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={goBack}>{t("Voltar")}</button>
          <button type="submit" disabled={saving}>{saving ? t("Salvando...") : t("Salvar pré-cadastro")}</button>
        </div>
      </form>}
    </section>
  </main>;
}
