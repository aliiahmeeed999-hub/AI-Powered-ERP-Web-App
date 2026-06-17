import { z } from "zod";

export const updateOrganizationSchema = z.object({
  name: z.string().min(1).optional(),
  legalName: z.string().optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(8),
  roleSlug: z.enum(["admin", "user", "viewer"]).default("user"),
});

export const createTeamSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  memberIds: z.array(z.string().uuid()).optional(),
});

export const addTeamMemberSchema = z.object({
  userId: z.string().uuid(),
});

export type UpdateOrganizationDto = z.infer<typeof updateOrganizationSchema>;
export type InviteMemberDto = z.infer<typeof inviteMemberSchema>;
export type CreateTeamDto = z.infer<typeof createTeamSchema>;
