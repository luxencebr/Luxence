import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/utils/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ profileId: string; filename: string }> },
) {
  const { profileId, filename } = await params;
  const directory = process.env.PROFILE_MEDIA_DIR;
  if (!directory || !/^\d+$/.test(profileId) || !/^[a-f0-9-]+\.webp$/.test(filename)) {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const numericProfileId = Number(profileId);
    const profile = await prisma.producerProfile.findUnique({
      where: { id: numericProfileId },
      select: {
        producer: {
          select: {
            isPreRegistrationDraft: true,
            userId: true,
            user: { select: { isDeleted: true } },
          },
        },
      },
    });
    if (!profile || profile.producer.user.isDeleted) return new NextResponse(null, { status: 404 });

    if (profile.producer.isPreRegistrationDraft) {
      const session = await auth();
      const isOwner = session?.user?.id === String(profile.producer.userId);
      const isAdmin = session?.user?.role === "ADMIN";
      if (!isOwner && !isAdmin) return new NextResponse(null, { status: 404 });
    }

    const image = await readFile(path.join(directory, profileId, filename));
    return new NextResponse(image, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": profile.producer.isPreRegistrationDraft ? "private, no-store" : "public, max-age=86400",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
