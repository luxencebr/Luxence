import crypto from "crypto";
import { prisma } from "@/utils/prisma";

export async function POST(req: Request) {
  try {
    const { email, code } = await req.json();

    if (
      typeof email !== "string" ||
      typeof code !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\d{6}$/.test(code)
    ) {
      return Response.json(
        { error: "Email e código são obrigatórios." },
        { status: 400 }
      );
    }

    const now = new Date();
    const latestToken = await prisma.emailVerificationToken.findFirst({
      where: { email, expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
    });

    if (!latestToken) {
      return Response.json(
        { error: "Código inválido ou expirado." },
        { status: 400 },
      );
    }

    if (latestToken.verifiedAt) {
      return Response.json({ ok: true, verified: true });
    }

    if (latestToken.attempts >= 5) {
      return Response.json(
        { error: "Limite de tentativas excedido. Solicite um novo código." },
        { status: 429 },
      );
    }

    // Hash do código para comparar com o banco
    const hashedToken = crypto.createHash("sha256").update(code).digest("hex");

    const tokenMatches = crypto.timingSafeEqual(
      Buffer.from(latestToken.token, "hex"),
      Buffer.from(hashedToken, "hex"),
    );

    if (!tokenMatches) {
      const attempts = latestToken.attempts + 1;
      await prisma.emailVerificationToken.update({
        where: { id: latestToken.id },
        data: {
          attempts,
          ...(attempts >= 5 ? { expiresAt: now } : {}),
        },
      });
      return Response.json(
        { error: "Código inválido ou expirado." },
        { status: attempts >= 5 ? 429 : 400 }
      );
    }

    await prisma.emailVerificationToken.update({
      where: { id: latestToken.id },
      data: { verifiedAt: now },
    });

    return Response.json({ ok: true, verified: true });
  } catch (error) {
    console.error("Verify email error:", error);
    return Response.json(
      { error: "Erro ao verificar código." },
      { status: 500 }
    );
  }
}
