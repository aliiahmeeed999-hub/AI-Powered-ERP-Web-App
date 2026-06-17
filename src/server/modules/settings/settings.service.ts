import { prisma } from "../../lib/prisma.js";
import type { UpdateSettingsDto } from "./settings.dto.js";

export async function getSettings(organizationId: string): Promise<Record<string, string>> {
  const rows = await prisma.setting.findMany({ where: { organizationId } });
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function updateSettings(
  organizationId: string,
  data: UpdateSettingsDto,
): Promise<Record<string, string>> {
  await prisma.$transaction(
    Object.entries(data).map(([key, value]) =>
      prisma.setting.upsert({
        where: { organizationId_key: { organizationId, key } },
        update: { value: String(value) },
        create: { organizationId, key, value: String(value) },
      }),
    ),
  );

  return getSettings(organizationId);
}
