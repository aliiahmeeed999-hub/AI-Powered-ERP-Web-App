import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize, requireAdmin } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody } from "../../middleware/validate.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import {
  updateOrganizationSchema,
  inviteMemberSchema,
  createTeamSchema,
  addTeamMemberSchema,
} from "./org.dto.js";
import * as orgService from "./org.service.js";

const router = Router();

router.use(authenticate);

router.get(
  "/current",
  authorize(PERMISSIONS.ORGANIZATIONS_READ),
  asyncHandler(async (req, res) => {
    const org = await orgService.getOrganization(req.user!.organizationId!);
    res.json({
      id: org.id,
      name: org.name,
      slug: org.slug,
      legalName: org.legalName,
      status: org.status,
      memberCount: org._count.members,
      teamCount: org._count.teams,
      clientCount: org._count.clients,
      subscription: org.subscriptions[0] ?? null,
    });
  }),
);

router.patch(
  "/current",
  authorize(PERMISSIONS.ORGANIZATIONS_WRITE),
  validateBody(updateOrganizationSchema),
  asyncHandler(async (req, res) => {
    const org = await orgService.updateOrganization(req.user!.organizationId!, req.body);
    res.json(org);
  }),
);

router.get(
  "/members",
  authorize(PERMISSIONS.USERS_READ),
  asyncHandler(async (req, res) => {
    const data = await orgService.listMembers(req.user!.organizationId!);
    res.json(data);
  }),
);

router.post(
  "/members",
  requireAdmin,
  authorize(PERMISSIONS.USERS_WRITE),
  validateBody(inviteMemberSchema),
  asyncHandler(async (req, res) => {
    const user = await orgService.inviteMember(req.user!.organizationId!, req.body, req.user!.id);
    res.status(201).json(user);
  }),
);

router.get(
  "/teams",
  authorize(PERMISSIONS.TEAMS_READ),
  asyncHandler(async (req, res) => {
    const teams = await orgService.listTeams(req.user!.organizationId!);
    res.json(teams);
  }),
);

router.post(
  "/teams",
  authorize(PERMISSIONS.TEAMS_WRITE),
  validateBody(createTeamSchema),
  asyncHandler(async (req, res) => {
    const team = await orgService.createTeam(req.user!.organizationId!, req.body, req.user!.id);
    res.status(201).json(team);
  }),
);

router.post(
  "/teams/:teamId/members",
  authorize(PERMISSIONS.TEAMS_WRITE),
  validateBody(addTeamMemberSchema),
  asyncHandler(async (req, res) => {
    const member = await orgService.addTeamMember(
      req.user!.organizationId!,
      String(req.params.teamId),
      req.body.userId,
    );
    res.status(201).json(member);
  }),
);

router.get(
  "/roles",
  authorize(PERMISSIONS.ORGANIZATIONS_READ),
  asyncHandler(async (req, res) => {
    const roles = await orgService.listRoles(req.user!.organizationId!);
    res.json(roles);
  }),
);

router.get(
  "/permissions",
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const permissions = await orgService.listPermissions();
    res.json(permissions);
  }),
);

export default router;
