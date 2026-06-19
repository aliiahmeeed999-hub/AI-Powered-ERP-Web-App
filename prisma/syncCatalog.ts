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

  const count = await syncCatalogForOrganization(prisma, org.id);
  console.log(`Catalogue synchronisé : ${count} produit(s)/service(s) depuis prisma/data/catalog.json`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
