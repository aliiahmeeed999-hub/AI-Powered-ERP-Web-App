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

  admin: PERMISSIONS.map((p) => p.key),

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



const INITIAL_SETTINGS: Record<string, string> = {

  companyName: "",

  companyLegalName: "",

  companyAddress: "",

  companyCity: "Casablanca",

  companyPhone: "0674964545",

  companyEmail: "",

  companyIce: "",

  companyRc: "",

  companyIf: "",

  companyTp: "",

  companyCapital: "",

  companyContact: "ZAKARIA MANSOUR",

  aiAutoValidation: "true",

  aiConfidenceThreshold: "85",

  aiEnabled: "true",

  aiVoiceProcessing: "true",

  aiMachineLearning: "false",

  notificationsEmail: "true",

};



async function main() {

  console.log("Seeding PostgreSQL (structure only, no demo business data)...");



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

      legalName: "",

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



  for (const [key, value] of Object.entries(INITIAL_SETTINGS)) {
    await prisma.setting.upsert({
      where: { organizationId_key: { organizationId: org.id, key } },
      update: { value },
      create: { organizationId: org.id, key, value },
    });
  }



  for (const prefix of ["DEV", "BC", "BL", "FAC", "PO", "CTR", "RPT"]) {

    await prisma.documentCounter.upsert({

      where: { organizationId_prefix: { organizationId: org.id, prefix } },

      update: {},

      create: { organizationId: org.id, prefix, value: prefix === "DEV" ? 224 : 0 },

    });

  }



  console.log("Seed complete (no demo clients, products, or documents).");

  console.log(`Organization: ${org.name} (${org.slug})`);

  console.log(`Admin: ${adminEmail} / Admin123!`);

}



main()

  .catch((e) => {

    console.error(e);

    process.exit(1);

  })

  .finally(() => prisma.$disconnect());

