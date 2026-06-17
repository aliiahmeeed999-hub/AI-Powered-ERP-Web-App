import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const PERMISSIONS = [
  { key: "clients:read", name: "Lire clients", module: "clients" },
  { key: "clients:write", name: "Gérer clients", module: "clients" },
  { key: "clients:delete", name: "Supprimer clients", module: "clients" },
  { key: "products:read", name: "Lire produits", module: "products" },
  { key: "products:write", name: "Gérer produits", module: "products" },
  { key: "products:delete", name: "Supprimer produits", module: "products" },
  { key: "documents:read", name: "Lire documents", module: "documents" },
  { key: "documents:write", name: "Gérer documents", module: "documents" },
  { key: "documents:send", name: "Envoyer documents", module: "documents" },
  { key: "ai:use", name: "Utiliser l'IA", module: "ai" },
  { key: "ai:history", name: "Historique IA", module: "ai" },
  { key: "dashboard:read", name: "Tableau de bord", module: "dashboard" },
  { key: "analytics:read", name: "Analytics", module: "analytics" },
  { key: "settings:read", name: "Lire paramètres", module: "settings" },
  { key: "settings:write", name: "Modifier paramètres", module: "settings" },
  { key: "users:read", name: "Lire utilisateurs", module: "users" },
  { key: "users:write", name: "Gérer utilisateurs", module: "users" },
  { key: "organizations:read", name: "Lire organisation", module: "organizations" },
  { key: "organizations:write", name: "Gérer organisation", module: "organizations" },
  { key: "teams:read", name: "Lire équipes", module: "teams" },
  { key: "teams:write", name: "Gérer équipes", module: "teams" },
  { key: "notifications:read", name: "Notifications", module: "notifications" },
  { key: "billing:read", name: "Facturation", module: "billing" },
  { key: "audit:read", name: "Audit logs", module: "audit" },
];

const ROLE_PERMISSIONS: Record<string, string[]> = {
  owner: PERMISSIONS.map((p) => p.key),
  admin: PERMISSIONS.filter((p) => p.key !== "billing:read" || true).map((p) => p.key),
  user: [
    "clients:read",
    "clients:write",
    "products:read",
    "products:write",
    "documents:read",
    "documents:write",
    "documents:send",
    "ai:use",
    "ai:history",
    "dashboard:read",
    "analytics:read",
    "settings:read",
    "notifications:read",
    "teams:read",
  ],
  viewer: [
    "clients:read",
    "products:read",
    "documents:read",
    "dashboard:read",
    "analytics:read",
    "notifications:read",
  ],
};

async function seedBusinessData(organizationId: string) {
  const existing = await prisma.client.count({ where: { organizationId } });
  if (existing > 0) return;

  const clientsData = [
    { name: "Mohammed Al-Hassan", company: "HLV DAR BOUAZZA", phone: "+212 6 12 34 56 78", email: "m.hassan@hlv.ma", city: "Casablanca", address: "Dar Bouazza, Casablanca", revenue: 125000, status: "Actif" },
    { name: "Fatima Benali", company: "SOCIETE GENERALE", phone: "+212 6 23 45 67 89", email: "f.benali@sg.ma", city: "Rabat", address: "Avenue des FAR, Rabat", revenue: 98500, status: "Actif" },
    { name: "Ahmed Idrissi", company: "ATTIJARIWAFA BANK", phone: "+212 6 34 56 78 90", email: "a.idrissi@attijari.ma", city: "Casablanca", address: "Boulevard Mohammed V, Casablanca", revenue: 87300, status: "Actif" },
    { name: "Laila Alami", company: "OCP GROUP", phone: "+212 6 45 67 89 01", email: "l.alami@ocp.ma", city: "Khouribga", address: "Zone Industrielle, Khouribga", revenue: 76200, status: "Actif" },
    { name: "Youssef Tazi", company: "MAROC TELECOM", phone: "+212 6 56 78 90 12", email: "y.tazi@iam.ma", city: "Marrakech", address: "Quartier Guéliz, Marrakech", revenue: 64800, status: "Inactif" },
  ];

  const clientIds: Record<string, string> = {};
  for (const c of clientsData) {
    const client = await prisma.client.create({
      data: { organizationId, ...c },
    });
    clientIds[c.company] = client.id;
  }

  const products = [
    ["Installation Climatisation", "Services HVAC", 1800, "Illimité"],
    ["Maintenance Annuelle Climatisation", "Services HVAC", 500, "Illimité"],
    ["Unité Climatisation 12000 BTU", "Équipement", 4500, "24"],
    ["Installation Électrique", "Services Électricité", 2200, "Illimité"],
    ["Panneau Solaire 300W", "Équipement", 1200, "15"],
    ["Audit Énergétique", "Consulting", 3500, "Illimité"],
  ] as const;

  for (const [name, category, price, stock] of products) {
    await prisma.product.create({
      data: { organizationId, name, category, price, stock, status: "Actif" },
    });
  }

  const quotes = [
    { id: "DEV-2026-235", client: "HLV DAR BOUAZZA", date: "15 Juin 2026", amount: "2 160 MAD", amountHt: 1800, amountTtc: 2160, status: "Brouillon", service: "Installation climatisation" },
    { id: "DEV-2026-234", client: "SOCIETE GENERALE", date: "14 Juin 2026", amount: "12 500 MAD", amountHt: 10417, amountTtc: 12500, status: "Envoyé", service: "Maintenance annuelle" },
    { id: "DEV-2026-233", client: "ATTIJARIWAFA BANK", date: "13 Juin 2026", amount: "8 900 MAD", amountHt: 7417, amountTtc: 8900, status: "Accepté", service: "Installation panneaux solaires" },
    { id: "DEV-2026-232", client: "OCP GROUP", date: "12 Juin 2026", amount: "15 600 MAD", amountHt: 13000, amountTtc: 15600, status: "Envoyé", service: "Audit énergétique" },
    { id: "DEV-2026-231", client: "MAROC TELECOM", date: "11 Juin 2026", amount: "6 400 MAD", amountHt: 5333, amountTtc: 6400, status: "Rejeté", service: "Consultation" },
  ];

  for (const q of quotes) {
    await prisma.quote.create({
      data: {
        id: q.id,
        organizationId,
        clientId: clientIds[q.client],
        client: q.client,
        date: q.date,
        amount: q.amount,
        amountHt: q.amountHt,
        amountTtc: q.amountTtc,
        status: q.status,
        service: q.service,
      },
    });
  }

  const orders = [
    { id: "BC-2026-090", client: "HLV DAR BOUAZZA", date: "15 Juin 2026", amount: "2 160 MAD", amountTtc: 2160, status: "Confirmé", deliveryStatus: "En préparation", service: "Installation climatisation" },
    { id: "BC-2026-089", client: "OCP GROUP", date: "14 Juin 2026", amount: "8 900 MAD", amountTtc: 8900, status: "Confirmé", deliveryStatus: "Expédié", service: "Audit énergétique" },
    { id: "BC-2026-088", client: "SOCIETE GENERALE", date: "13 Juin 2026", amount: "12 500 MAD", amountTtc: 12500, status: "En attente", deliveryStatus: "Non expédié", service: "Maintenance annuelle" },
    { id: "BC-2026-087", client: "ATTIJARIWAFA BANK", date: "12 Juin 2026", amount: "5 600 MAD", amountTtc: 5600, status: "Confirmé", deliveryStatus: "Livré", service: "Installation panneaux solaires" },
    { id: "BC-2026-086", client: "MAROC TELECOM", date: "11 Juin 2026", amount: "15 800 MAD", amountTtc: 15800, status: "Confirmé", deliveryStatus: "En transit", service: "Consultation" },
  ];

  for (const o of orders) {
    await prisma.order.create({
      data: {
        organizationId,
        clientId: clientIds[o.client],
        client: o.client,
        id: o.id,
        date: o.date,
        amount: o.amount,
        amountTtc: o.amountTtc,
        status: o.status,
        deliveryStatus: o.deliveryStatus,
        service: o.service,
      },
    });
  }

  const deliveries = [
    { id: "BL-2026-113", client: "HLV DAR BOUAZZA", date: "15 Juin 2026", driver: "Hassan Benali", address: "Dar Bouazza, Casablanca", status: "En transit", service: "Installation climatisation" },
    { id: "BL-2026-112", client: "ATTIJARIWAFA BANK", date: "13 Juin 2026", driver: "Mohammed Idrissi", address: "Boulevard Mohammed V, Casablanca", status: "Livré", service: "Installation panneaux solaires" },
    { id: "BL-2026-111", client: "OCP GROUP", date: "12 Juin 2026", driver: "Ahmed Tazi", address: "Zone Industrielle, Khouribga", status: "Livré", service: "Audit énergétique" },
    { id: "BL-2026-110", client: "SOCIETE GENERALE", date: "11 Juin 2026", driver: "Youssef Alami", address: "Avenue des FAR, Rabat", status: "En préparation", service: "Maintenance annuelle" },
    { id: "BL-2026-109", client: "MAROC TELECOM", date: "10 Juin 2026", driver: "Karim Bennani", address: "Quartier Guéliz, Marrakech", status: "Livré", service: "Consultation" },
  ];

  for (const d of deliveries) {
    await prisma.deliveryNote.create({
      data: {
        organizationId,
        clientId: clientIds[d.client],
        client: d.client,
        id: d.id,
        date: d.date,
        driver: d.driver,
        address: d.address,
        status: d.status,
        service: d.service,
      },
    });
  }

  const invoices = [
    { id: "FAC-2026-157", client: "HLV DAR BOUAZZA", date: "15 Juin 2026", dueDate: "15 Juil 2026", amount: "2 160 MAD", status: "Payée", paid: 2160, total: 2160, service: "Installation climatisation" },
    { id: "FAC-2026-156", client: "SOCIETE GENERALE", date: "14 Juin 2026", dueDate: "14 Juil 2026", amount: "12 500 MAD", status: "En attente", paid: 0, total: 12500, service: "Maintenance annuelle" },
    { id: "FAC-2026-155", client: "ATTIJARIWAFA BANK", date: "13 Juin 2026", dueDate: "13 Juil 2026", amount: "5 600 MAD", status: "Payée", paid: 5600, total: 5600, service: "Installation panneaux solaires" },
    { id: "FAC-2026-154", client: "OCP GROUP", date: "10 Juin 2026", dueDate: "10 Juil 2026", amount: "8 900 MAD", status: "En retard", paid: 0, total: 8900, service: "Audit énergétique" },
    { id: "FAC-2026-153", client: "MAROC TELECOM", date: "09 Juin 2026", dueDate: "09 Juil 2026", amount: "15 800 MAD", status: "Partiellement payée", paid: 8000, total: 15800, service: "Consultation" },
  ];

  for (const inv of invoices) {
    await prisma.invoice.create({
      data: {
        organizationId,
        clientId: clientIds[inv.client],
        client: inv.client,
        id: inv.id,
        date: inv.date,
        dueDate: inv.dueDate,
        amount: inv.amount,
        status: inv.status,
        paid: inv.paid,
        total: inv.total,
        service: inv.service,
      },
    });
  }

  console.log("Business demo data seeded (clients, products, documents)");
}

async function main() {
  console.log("Seeding PostgreSQL database...");

  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: { name: perm.name, module: perm.module },
      create: { ...perm, description: perm.name },
    });
  }

  const org = await prisma.organization.upsert({
    where: { slug: "info-job-service" },
    update: {},
    create: {
      name: "INFO JOB SERVICE",
      slug: "info-job-service",
      legalName: "Info Job Service SARL",
    },
  });

  const roleRecords: Record<string, string> = {};
  for (const [slug, perms] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { organizationId_slug: { organizationId: org.id, slug } },
      update: {},
      create: {
        organizationId: org.id,
        name: slug.charAt(0).toUpperCase() + slug.slice(1),
        slug,
        isSystem: true,
      },
    });
    roleRecords[slug] = role.id;

    for (const permKey of perms) {
      const permission = await prisma.permission.findUnique({ where: { key: permKey } });
      if (!permission) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
  }

  const adminEmail = "admin@infojob.ma";
  const passwordHash = bcrypt.hashSync("Admin123!", 10);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash,
      name: "Administrateur",
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: org.id, userId: adminUser.id } },
    update: {},
    create: {
      organizationId: org.id,
      userId: adminUser.id,
      roleId: roleRecords.owner,
      isOwner: true,
    },
  });

  await prisma.team.upsert({
    where: { id: `team-${org.id}-default` },
    update: {},
    create: {
      id: `team-${org.id}-default`,
      organizationId: org.id,
      name: "Équipe principale",
      description: "Équipe par défaut",
    },
  });

  const defaultTeam = await prisma.team.findUnique({ where: { id: `team-${org.id}-default` } });
  if (defaultTeam) {
    await prisma.teamMember.upsert({
      where: { teamId_userId: { teamId: defaultTeam.id, userId: adminUser.id } },
      update: {},
      create: { teamId: defaultTeam.id, userId: adminUser.id },
    });
  }

  await prisma.subscription.upsert({
    where: { organizationId: org.id },
    update: {},
    create: {
      organizationId: org.id,
      plan: "enterprise",
      status: "ACTIVE",
      amount: 2990,
      currency: "MAD",
    },
  });

  const defaultSettings: Record<string, string> = {
    companyName: "INFO JOB SERVICE",
    companyLegalName: "Info Job Service SARL",
    companyAddress: "123 Boulevard Mohammed V, Casablanca, Maroc",
    companyPhone: "+212 5 22 00 00 00",
    companyEmail: "contact@infojob.ma",
    companyIce: "001234567000012",
    aiAutoValidation: "true",
    aiConfidenceThreshold: "85",
    notificationsEmail: "true",
    billingPlan: "Enterprise",
    billingAmount: "2990",
  };

  for (const [key, value] of Object.entries(defaultSettings)) {
    await prisma.setting.upsert({
      where: { organizationId_key: { organizationId: org.id, key } },
      update: { value },
      create: { organizationId: org.id, key, value },
    });
  }

  for (const prefix of ["DEV", "BC", "BL", "FAC"]) {
    await prisma.documentCounter.upsert({
      where: { organizationId_prefix: { organizationId: org.id, prefix } },
      update: {},
      create: { organizationId: org.id, prefix, value: prefix === "DEV" ? 235 : prefix === "BC" ? 90 : prefix === "BL" ? 113 : 157 },
    });
  }

  await seedBusinessData(org.id);

  const existingNotifs = await prisma.notification.count({
    where: { organizationId: org.id, userId: adminUser.id },
  });
  if (existingNotifs === 0) {
    await prisma.notification.create({
      data: {
        organizationId: org.id,
        userId: adminUser.id,
        title: "Bienvenue",
        message: "Bienvenue sur INFO JOB SERVICE ERP — votre plateforme est prête.",
        link: "/",
      },
    });
  }

  console.log("Seed complete.");
  console.log(`Organization: ${org.name} (${org.slug})`);
  console.log(`Admin: ${adminEmail} / Admin123!`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
