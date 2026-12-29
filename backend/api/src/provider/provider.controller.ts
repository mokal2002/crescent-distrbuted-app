import {
  Body,
  Controller,
  Get,
  HttpException,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { createApiLogger } from "../common/logger";
import { EntitlementError } from "../common/entitlements";
import { type AuthRequest, type SessionContext } from "../auth/auth.types";
import { CurrentAuth } from "../auth/decorators/current-auth.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtSessionGuard } from "../auth/guards/jwt-session.guard";
import { OriginGuard } from "../auth/guards/origin.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { ProviderService } from "./provider.service";

@ApiTags("provider")
@Controller("provider")
@UseGuards(OriginGuard, JwtSessionGuard, RolesGuard)
@Roles("PROVIDER", "ADMIN", "SUPER_ADMIN")
export class ProviderController {
  constructor(private readonly providerService: ProviderService) {}

  private handleError(
    res: Response,
    err: unknown,
    fallback: string,
    requestId?: string
  ): void {
    if (err instanceof EntitlementError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    if (err instanceof HttpException) {
      res.status(err.getStatus()).json(err.getResponse());
      return;
    }
    createApiLogger("api.provider", { requestId }).error({ err }, fallback);
    res.status(500).json({ error: fallback });
  }

  @Get("availability")
  @ApiOperation({ summary: "Get provider availability and booking rules" })
  async getAvailability(
    @CurrentAuth() auth: SessionContext,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.getAvailability(auth.user.id);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to load availability", req.requestId);
    }
  }

  @Put("availability")
  @ApiOperation({ summary: "Update provider availability and booking rules" })
  async updateAvailability(
    @CurrentAuth() auth: SessionContext,
    @Body() body: unknown,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.updateAvailability(
        auth.user.id,
        body
      );
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to save availability", req.requestId);
    }
  }

  @Get("entitlements")
  @ApiOperation({ summary: "Get provider subscription entitlements summary" })
  async getEntitlements(
    @CurrentAuth() auth: SessionContext,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.getEntitlements(auth.user.id);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to load entitlements", req.requestId);
    }
  }

  @Get("assignment-settings")
  @ApiOperation({ summary: "Get provider automatic staff assignment settings" })
  async getAssignmentSettings(
    @CurrentAuth() auth: SessionContext,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.getAssignmentSettings(
        auth.user.id
      );
      res.status(200).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to load assignment settings",
        req.requestId
      );
    }
  }

  @Put("assignment-settings")
  @ApiOperation({ summary: "Update provider automatic staff assignment settings" })
  async updateAssignmentSettings(
    @CurrentAuth() auth: SessionContext,
    @Body() body: unknown,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.updateAssignmentSettings(
        auth.user.id,
        body
      );
      res.status(200).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to save assignment settings",
        req.requestId
      );
    }
  }

  @Get("travel-settings")
  @ApiOperation({ summary: "Get provider onsite travel buffer settings" })
  async getTravelSettings(
    @CurrentAuth() auth: SessionContext,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.getTravelSettings(auth.user.id);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to load travel settings",
        req.requestId
      );
    }
  }

  @Put("travel-settings")
  @ApiOperation({ summary: "Update provider onsite travel buffer settings" })
  async updateTravelSettings(
    @CurrentAuth() auth: SessionContext,
    @Body() body: unknown,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.updateTravelSettings(
        auth.user.id,
        body
      );
      res.status(200).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to save travel settings",
        req.requestId
      );
    }
  }

  @Get("verification")
  @ApiOperation({ summary: "Get provider verification status and requests" })
  async getVerification(
    @CurrentAuth() auth: SessionContext,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.getVerification(auth.user);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to load verification status",
        req.requestId
      );
    }
  }

  @Post("verification")
  @ApiOperation({ summary: "Submit a provider verification request" })
  async submitVerification(
    @CurrentAuth() auth: SessionContext,
    @Body() body: unknown,
    @Req() req: AuthRequest,
    @Res() res: Response
  ) {
    try {
      const result = await this.providerService.submitVerification(
        auth.user.id,
        body
      );
      res.status(201).json(result);
    } catch (err) {
      this.handleError(
        res,
        err,
        "Failed to submit verification",
        req.requestId
      );
    }
  }
}
