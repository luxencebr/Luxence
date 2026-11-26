import { NextResponse } from "next/server";
import { prisma } from "@/utils/prisma";
import { uploadToSpaces } from "@/lib/uploadToSpaces";
import { randomUUID } from "crypto";
import { hash } from "bcryptjs";
import { createFreeSubscription } from "@/lib/subscription-helpers";
import { TERMS_VERSION } from "@/lib/terms-version";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();

    // ========== EXTRAIR DADOS ==========
    // Dados da conta
    const name = formData.get("name") as string;
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    const gender = formData.get("gender") as "MALE" | "FEMALE" | "TRANS";
    const preferences = formData.getAll("preferences") as ("MALE" | "FEMALE" | "TRANS")[];

    // Dados do perfil
    const birthday = formData.get("birthday") as string;
    const nationality = formData.get("nationality") as string;
    const document = formData.get("document") as string;
    const phone = formData.get("phone") as string;
    const agreedTerms = formData.get("agreedTerms") === "true";
    const agreedImageUse = formData.get("agreedImageUse") === "true";

    // Arquivos de verificação
    const documentFrontFile = formData.get("documentFrontFile") as File | null;
    const documentBackFile = formData.get("documentBackFile") as File | null;
    const selfieWithDocumentFile = formData.get("selfieWithDocumentFile") as File | null;

    // ========== VALIDAÇÕES ==========
    if (!name || !email || !password || !gender || preferences.length === 0) {
      return NextResponse.json(
        { error: "Dados da conta incompletos." },
        { status: 400 },
      );
    }

    if (!birthday || !nationality || !document || !phone) {
      return NextResponse.json(
        { error: "Dados do perfil incompletos." },
        { status: 400 },
      );
    }

    if (!agreedTerms || !agreedImageUse) {
      return NextResponse.json(
        { error: "É necessário aceitar os termos e o uso de imagem para concluir o cadastro." },
        { status: 400 },
      );
    }

    // Verificar email duplicado (excluindo usuários com soft delete)
    const existingUser = await prisma.user.findUnique({ 
      where: { email, isDeleted: false } 
    });
    if (existingUser) {
      return NextResponse.json(
        { error: "Este email já está cadastrado." },
        { status: 400 },
      );
    }

    // Verificar documento duplicado (excluindo usuários com soft delete)
    const cleanDocument = document.replace(/\D/g, "");
    const existingProducer = await prisma.producer.findFirst({
      where: {
        OR: [{ document }, { document: cleanDocument }],
        user: { isDeleted: false }, // Excluir usuários com soft delete
      },
    });

    if (existingProducer) {
      return NextResponse.json(
        { error: "Este documento já está cadastrado." },
        { status: 400 },
      );
    }

    // ========== CRIAR USUÁRIO ==========
    const hashedPassword = await hash(password, 10);
    const [day, month, year] = birthday.split("/");
    const birthdayDate = new Date(`${year}-${month}-${day}`);

    const user = await prisma.$transaction(async (tx) => {
      const verifiedToken = await tx.emailVerificationToken.findFirst({
        where: {
          email,
          verifiedAt: { not: null },
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!verifiedToken) return null;

      const createdUser = await tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          gender,
          preferences: {
            create: preferences.map((pref) => ({ gender: pref })),
          },
          role: "ADVERTISER",
          termsAccepted: true,
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          imageUseAccepted: true,
          imageUseAcceptedAt: new Date(),
          imageUseTermsVersion: TERMS_VERSION,
        },
      });

      await tx.emailVerificationToken.delete({ where: { id: verifiedToken.id } });
      return createdUser;
    });

    if (!user) {
      return NextResponse.json(
        { error: "Verifique seu e-mail para concluir o cadastro." },
        { status: 400 },
      );
    }

    // ========== UPLOAD DE DOCUMENTOS ==========
    const verificationFolder = `verification/${user.id}`;
    const uniqueId = randomUUID();

    let documentFrontPhoto = "";
    let documentBackPhoto = "";
    let selfieWithDocument = "";

    try {
      if (documentFrontFile?.size) {
        const frontBuffer = Buffer.from(await documentFrontFile.arrayBuffer());
        documentFrontPhoto = await uploadToSpaces({
          buffer: frontBuffer,
          filename: `${uniqueId}-front-${documentFrontFile.name}`,
          contentType: documentFrontFile.type,
          folder: verificationFolder,
        });
      }

      if (documentBackFile?.size) {
        const backBuffer = Buffer.from(await documentBackFile.arrayBuffer());
        documentBackPhoto = await uploadToSpaces({
          buffer: backBuffer,
          filename: `${uniqueId}-back-${documentBackFile.name}`,
          contentType: documentBackFile.type,
          folder: verificationFolder,
        });
      }

      if (selfieWithDocumentFile?.size) {
        const selfieBuffer = Buffer.from(await selfieWithDocumentFile.arrayBuffer());
        selfieWithDocument = await uploadToSpaces({
          buffer: selfieBuffer,
          filename: `${uniqueId}-selfie-${selfieWithDocumentFile.name}`,
          contentType: selfieWithDocumentFile.type,
          folder: verificationFolder,
        });
      }
    } catch (uploadError: any) {
      console.error("Upload error:", uploadError);
      // Rollback: deletar usuário se upload falhar
      await prisma.user.delete({ where: { id: user.id } });
      return NextResponse.json(
        { error: "Erro ao fazer upload das imagens." },
        { status: 500 },
      );
    }

    // ========== CRIAR PRODUCER E PERFIL ==========
    const contactOptions = await prisma.contactOption.findMany({
      select: { id: true },
    });

    const producer = await prisma.producer.create({
      data: {
        name: "", // Perfil sem nome inicialmente
        birthday: birthdayDate,
        nationality,
        document,
        phone,
        documentFrontPhoto,
        documentBackPhoto,
        selfieWithDocument,
        signature: "COPPER",
        user: {
          connect: { id: user.id },
        },
        profile: {
          create: {
            slogan: "",
            description: "",
            images: [],
            scholarity: "",
            languages: [],
            neighborhoods: [],
            contacts: {
              create: contactOptions.map((option, index) => ({
                option: {
                  connect: { id: option.id },
                },
                value: "",
                label: null,
                isPrimary: false,
                isPublic: false,
                order: index,
              })),
            },
          },
        },
      },
      include: {
        profile: {
          include: {
            contacts: {
              include: { option: true },
            },
          },
        },
      },
    });

    // Criar localidade padrão
    await prisma.locality.create({
      data: {
        userId: user.id,
        country: "Brasil",
        state: "RJ",
        city: "Rio de Janeiro",
      },
    });

    // Criar assinatura gratuita COPPER
    await createFreeSubscription(user.id);

    return NextResponse.json({ producer }, { status: 201 });
  } catch (error: any) {
    console.error("Registration error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
