import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const org = await prisma.organization.findFirst({
    where: { slug: "info-job-service" },
    orderBy: { createdAt: "asc" },
  });

  if (!org) {
    throw new Error("Organisation introuvable. Exécutez d'abord npm run db:seed");
  }

  const orgId = org.id;

  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { organizationId: orgId } }),
    prisma.emailDeliveryLog.deleteMany({ where: { organizationId: orgId } }),
    prisma.activityLog.deleteMany({ where: { organizationId: orgId } }),
    prisma.auditLog.deleteMany({ where: { organizationId: orgId } }),
    prisma.aISession.deleteMany({ where: { organizationId: orgId } }),
    prisma.businessDocument.deleteMany({ where: { organizationId: orgId } }),
    prisma.invoice.deleteMany({ where: { organizationId: orgId } }),
    prisma.deliveryNote.deleteMany({ where: { organizationId: orgId } }),
    prisma.order.deleteMany({ where: { organizationId: orgId } }),
    prisma.quote.deleteMany({ where: { organizationId: orgId } }),
    prisma.product.deleteMany({ where: { organizationId: orgId } }),
    prisma.client.deleteMany({ where: { organizationId: orgId } }),
    prisma.upload.deleteMany({ where: { organizationId: orgId } }),
    prisma.documentCounter.updateMany({
      where: { organizationId: orgId },
      data: { value: 0 },
    }),
  ]);

  await prisma.documentCounter.updateMany({
    where: { organizationId: orgId, prefix: "DEV" },
    data: { value: 224 },
  });

  console.log("Base nettoyée pour la démo.");
  console.log("- Supprimé : clients, produits, devis, bons de livraison, factures, commandes");
  console.log("- Supprimé : sessions IA, notifications, historique d'activité, emails envoyés");
  console.log("- Compteurs de documents remis à zéro (DEV, BL, FAC…)");
  console.log("- Conservé : compte admin, organisation, paramètres entreprise");
  console.log("");
  console.log("Connexion : admin@infojob.ma / Admin123!");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
