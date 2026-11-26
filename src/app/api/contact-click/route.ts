import { prisma } from "@/utils/prisma";
import { NextResponse } from "next/server";
import { createHash } from "crypto";

const allowedTypes = new Set(["whatsapp", "telegram", "instagram"]);

export async function POST(request: Request) {
  try {
    const { profileId, contactType } = await request.json();
    const id = Number(profileId);
    if (!Number.isInteger(id) || id <= 0 || !allowedTypes.has(contactType)) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    const profile = await prisma.producerProfile.findUnique({
      where: { id },
      select: { id: true, producer: { select: { verificationStatus: true, isPreRegistrationDraft: true, user: { select: { isDeleted: true } } } } },
    });
    if (!profile || profile.producer.user.isDeleted || profile.producer.isPreRegistrationDraft || profile.producer.verificationStatus !== "GREEN") {
      return NextResponse.json({ error: "Perfil não encontrado" }, { status: 404 });
    }
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const visitorHash = createHash("sha256").update(`${id}:${ip}:${new Date().toISOString().slice(0, 10)}`).digest("hex");
    const recent = await prisma.contactClick.findFirst({ where: { profileId: id, contactType, visitorHash, clickedAt: { gte: new Date(Date.now() - 30 * 60 * 1000) } }, select: { id: true } });
    if (recent) return NextResponse.json({ ok: true, counted: false });
    await prisma.contactClick.create({ data: { profileId: id, contactType, visitorHash } });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Não foi possível registrar o clique" }, { status: 500 });
  }
}
