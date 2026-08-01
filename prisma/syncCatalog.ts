import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { syncCatalogForOrganization } from "../src/server/lib/catalogSync.js";

const prisma = new PrismaClient();

async function main() {
  const org = await prisma.organization.findFirst({
    where: { slug: "info-job-service" },
    orderBy: { createdAt: "asc" },
  });

  if (!org) {
    throw new Error("Organisation introuvable. Exécutez d'abord npm run db:seed");
  }

  const result = await syncCatalogForOrganization(prisma, org.id);
  console.log(
    `Catalogue synchronisé : ${result.total} produit(s)/service(s) depuis prisma/data/catalog.json ` +
      `(${result.created} créé(s), ${result.updated} mis à jour)`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
