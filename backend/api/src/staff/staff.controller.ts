import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { createApiLogger } from "../common/logger";
import { type AuthRequest, type SessionContext } from "../auth/auth.types";
import { CurrentAuth } from "../auth/decorators/current-auth.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtSessionGuard } from "../auth/guards/jwt-session.guard";
import { OriginGuard } from "../auth/guards/origin.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { StaffService } from "./staff.service";

@ApiTags("staff")
@Controller("staff")
@UseGuards(OriginGuard, JwtSessionGuard, RolesGuard)
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  private handleError(
    res: Response,
    err: unknown,
    fallback: string,
    requestId?: string
  ): void {
    if (err instanceof HttpException) {
      res.status(err.getStatus()).json(err.getResponse());
      return;
    }
    createApiLogger("api.staff", { requestId }).error({ err }, fallback);
    res.status(500).json({ error: fallback });
  }

  @Get()
  @Roles("PROVIDER", "ADMIN", "SUPER_ADMIN")
  @ApiOperation({ summary: "List provider staff members" })
  async listStaff(
    @CurrentAuth() auth: SessionContext,
    @Query("q") q: string | undefined,
    @Query("active") active: string | undefined,
    @Query("staffType") staffType: string | undefined,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.listStaff(
        auth.user.id,
        q,
        active,
        staffType
      );
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to fetch staff", req.requestId);
    }
  }

  @Post()
  @Roles("PROVIDER", "ADMIN", "SUPER_ADMIN")
  @ApiOperation({ summary: "Create a staff member (with optional login account)" })
  async createStaff(
    @CurrentAuth() auth: SessionContext,
    @Body() body: unknown,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.createStaff(auth.user.id, body);
      res.status(201).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to add staff member", req.requestId);
    }
  }

  @Patch()
  @Roles("PROVIDER", "ADMIN", "SUPER_ADMIN")
  @ApiOperation({ summary: "Update staff member profile, skills, or schedule" })
  async updateStaff(
    @CurrentAuth() auth: SessionContext,
    @Body() body: unknown,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.updateStaff(auth.user, body);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to update staff member",
        req.requestId
      );
    }
  }

  @Delete()
  @Roles("PROVIDER", "ADMIN", "SUPER_ADMIN")
  @ApiOperation({ summary: "Archive or delete a staff member" })
  async deleteStaff(
    @CurrentAuth() auth: SessionContext,
    @Query("id") id: string | undefined,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.deleteStaff(auth.user, id);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to delete staff", req.requestId);
    }
  }

  @Get("skill-requests")
  @Roles("PROVIDER", "ADMIN", "SUPER_ADMIN")
  @ApiOperation({ summary: "List staff skill-change requests for this provider" })
  async listSkillRequests(
    @CurrentAuth() auth: SessionContext,
    @Query("status") status: string | undefined,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.listSkillRequests(
        auth.user.id,
        status
      );
      res.status(200).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to load skill requests",
        req.requestId
      );
    }
  }

  @Patch("skill-requests/:id")
  @Roles("PROVIDER", "ADMIN", "SUPER_ADMIN")
  @ApiOperation({ summary: "Approve or reject a staff skill-change request" })
  async reviewSkillRequest(
    @CurrentAuth() auth: SessionContext,
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.reviewSkillRequest(
        auth.user,
        id,
        body
      );
      res.status(200).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to review skill request",
        req.requestId
      );
    }
  }

  @Get("me")
  @Roles("STAFF")
  @ApiOperation({ summary: "Get authenticated staff profile, approved skills, and requests" })
  async getMyProfile(
    @CurrentAuth() auth: SessionContext,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.getMyStaffProfile(auth.user.id);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to load staff profile", req.requestId);
    }
  }

  @Get("offers")
  @Roles("STAFF")
  @ApiOperation({ summary: "List automatic booking offers for the authenticated staff member" })
  async getMyOffers(
    @CurrentAuth() auth: SessionContext,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.getMyOffers(auth.user.id);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to load staff offers", req.requestId);
    }
  }

  @Post("me/skill-requests")
  @Roles("STAFF")
  @ApiOperation({ summary: "Submit a staff skill-change request for provider approval" })
  async submitSkillRequest(
    @CurrentAuth() auth: SessionContext,
    @Body() body: unknown,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.staffService.submitSkillRequest(
        auth.user.id,
        body
      );
      res.status(201).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to submit skill request",
        req.requestId
      );
    }
  }
}
