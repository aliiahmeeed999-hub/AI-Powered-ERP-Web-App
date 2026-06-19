/** Infer catalogue category from a service/product label when AI omits it. */
export function inferCategoryFromService(service: string): string {
  const lower = service.toLowerCase();

  if (/\b(voiture|véhicule|vehicule|vehicle|car|camion|moto|automobile)\b/.test(lower)) {
    return "Véhicule";
  }
  if (/\b(installation|installateur|pose)\b/.test(lower)) {
    return "Installation";
  }
  if (/\b(maintenance|entretien)\b/.test(lower)) {
    return "Maintenance";
  }
  if (/\b(audit|consultation|conseil)\b/.test(lower)) {
    return "Consultation";
  }
  if (/\b(réparation|reparation|dépannage|depannage)\b/.test(lower)) {
    return "Réparation";
  }
  if (/\b(formation|training|cours)\b/.test(lower)) {
    return "Formation";
  }
  if (/\b(produit|matériel|materiel|équipement|equipement|fourniture)\b/.test(lower)) {
    return "Produit";
  }

  return "Service";
}

export function resolveProductFields(job: {
  service: string;
  amountHT?: number | null;
  category?: string;
  description?: string | null;
}) {
  const name = job.service.trim();
  const category = job.category?.trim() || inferCategoryFromService(name);
  const description = job.description?.trim() || name;
  const price = job.amountHT != null && job.amountHT > 0 ? job.amountHT : 0;

  return { name, category, description, price };
}
