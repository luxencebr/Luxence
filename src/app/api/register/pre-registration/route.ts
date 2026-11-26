import { randomUUID } from "crypto";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma } from "@/utils/prisma";
import { uploadProfileImage, deleteProfileImageUrl } from "@/lib/profile-media";
import { createFreeSubscription } from "@/lib/subscription-helpers";
import { TERMS_VERSION } from "@/lib/terms-version";

const genderValues = ["MALE", "FEMALE", "TRANS"] as const;
const audienceNames: Record<(typeof genderValues)[number], string> = {
  MALE: "masculino",
  FEMALE: "feminino",
  TRANS: "trans",
};

export async function GET(request: Request) {
  const headers = new Headers(request.headers);
  const cityHeader = headers.get("cf-ipcity")?.trim();
  const stateHeader = headers.get("cf-region-code")?.trim().toUpperCase();
  const city = cityHeader && cityHeader.length <= 100 ? cityHeader : "Rio de Janeiro";
  const state = stateHeader && /^[A-Z]{2}$/.test(stateHeader) ? stateHeader : "RJ";
  const [priceOptions, contactOptions] = await Promise.all([
    prisma.priceOption.findMany({ orderBy: { id: "asc" }, select: { id: true, label: true } }),
    prisma.contactOption.findMany({ orderBy: { id: "asc" }, select: { id: true, label: true } }),
  ]);
  return NextResponse.json({ city, state, priceOptions, contactOptions });
}

export async function POST(request: Request) {
  let uploadedImage: Awaited<ReturnType<typeof uploadProfileImage>> | null = null;
  let createdUserId: number | null = null;
  try {
    const form = await request.formData();
    const accountName = String(form.get("accountName") || "").trim();
    const profileName = String(form.get("profileName") || "").trim();
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const gender = String(form.get("gender") || "");
    const preferences = form.getAll("preferences").map(String);
    const age = Number(form.get("age"));
    const contact = String(form.get("contact") || "").trim();
    const contactOptionId = Number(form.get("contactOptionId"));
    const priceOptionId = Number(form.get("priceOptionId"));
    const price = Number(String(form.get("price") || "").replace(",", "."));
    const city = String(form.get("city") || "").trim();
    const state = String(form.get("state") || "").trim().toUpperCase();
    const agreedTerms = form.get("agreedTerms") === "true";
    const agreedImageUse = form.get("agreedImageUse") === "true";
    const image = form.get("image");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        accountName.length < 3 || accountName.length > 120 ||
        !/^[\p{L}\p{M}0-9 .'-]{2,80}$/u.test(profileName) ||
        !Number.isInteger(age) || age < 18 || age > 99 ||
        !/^[A-Z]{2}$/.test(state) || !city || city.length > 100 ||
        contact.length < 6 || contact.length > 100 ||
        !Number.isInteger(contactOptionId) || !Number.isInteger(priceOptionId) ||
        !Number.isFinite(price) || price <= 0 || price > 1_000_000 ||
        !genderValues.includes(gender as (typeof genderValues)[number]) ||
        preferences.length === 0 || preferences.some((value) => !genderValues.includes(value as (typeof genderValues)[number])) ||
        new Set(preferences).size !== preferences.length ||
        password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[\W_]/.test(password) ||
        !agreedTerms || !agreedImageUse || !(image instanceof File) || image.size === 0) {
      return NextResponse.json({ error: "Confira os campos obrigatórios, os aceites e a foto. A idade mínima é 18 anos." }, { status: 400 });
    }

    const [existingUser, contactOption, priceOption, audienceOptions] = await Promise.all([
      prisma.user.findUnique({ where: { email, isDeleted: false }, select: { id: true } }),
      prisma.contactOption.findUnique({ where: { id: contactOptionId } }),
      prisma.priceOption.findUnique({ where: { id: priceOptionId } }),
      prisma.audienceOption.findMany({ where: { name: { in: [...new Set(preferences.map((value) => audienceNames[value as keyof typeof audienceNames]))] } } }),
    ]);
    if (existingUser) return NextResponse.json({ error: "Este e-mail já está cadastrado." }, { status: 400 });
    if (!contactOption || !priceOption || audienceOptions.length !== new Set(preferences).size) {
      return NextResponse.json({ error: "Uma das opções selecionadas não está disponível." }, { status: 400 });
    }

    const hashedPassword = await hash(password, 10);
    const user = await prisma.$transaction(async (tx) => {
      const verifiedToken = await tx.emailVerificationToken.findFirst({
        where: { email, verifiedAt: { not: null }, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
      });
      if (!verifiedToken) return null;

      const created = await tx.user.create({
        data: {
          name: accountName,
          email,
          password: hashedPassword,
          gender: gender as (typeof genderValues)[number],
          role: "ADVERTISER",
          termsAccepted: true,
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          imageUseAccepted: true,
          imageUseAcceptedAt: new Date(),
          imageUseTermsVersion: TERMS_VERSION,
          preferences: { create: preferences.map((value) => ({ gender: value as (typeof genderValues)[number] })) },
          locality: { create: { country: "Brasil", city, state } },
          producer: {
            create: {
              isPreRegistrationDraft: true,
              name: profileName,
              birthday: null,
              nationality: null,
              document: null,
              phone: null,
              documentFrontPhoto: null,
              documentBackPhoto: null,
              selfieWithDocument: null,
              profile: {
                create: {
                  name: profileName,
                  age,
                  slogan: "",
                  description: "",
                  images: [],
                  scholarity: "",
                  languages: [{ name: "Português", level: "Fluente" }],
                  neighborhoods: [],
                  contacts: { create: { option: { connect: { id: contactOption.id } }, value: contact, isPrimary: true, isPublic: true } },
                  prices: { create: { option: { connect: { id: priceOption.id } }, value: price } },
                  audience: { create: audienceOptions.map((option) => ({ option: { connect: { id: option.id } }, status: "yes" })) },
                },
              },
            },
          },
        },
        include: { producer: { include: { profile: true } } },
      });

      await tx.emailVerificationToken.delete({ where: { id: verifiedToken.id } });
      return created;
    });

    if (!user) return NextResponse.json({ error: "Verifique seu e-mail para salvar o pré-cadastro." }, { status: 400 });
    createdUserId = user.id;
    if (!user.producer?.profile) throw new Error("Não foi possível criar o rascunho do perfil.");

    uploadedImage = await uploadProfileImage(user.producer.profile.id, image, { isPrivate: true });
    await prisma.producerProfile.update({
      where: { id: user.producer.profile.id },
      data: { images: [uploadedImage] },
    });
    await createFreeSubscription(user.id);

    return NextResponse.json({
      producerId: user.producer.id,
      profileId: user.producer.profile.id,
      signature: user.producer.signature,
      draft: true,
    }, { status: 201 });
  } catch (error) {
    if (uploadedImage) await deleteProfileImageUrl(uploadedImage.url).catch(() => {});
    if (createdUserId) await prisma.user.delete({ where: { id: createdUserId } }).catch(() => {});
    console.error("Pre-registration error:", error);
    return NextResponse.json({ error: "Não foi possível salvar o pré-cadastro. Tente novamente." }, { status: 500 });
  }
}
