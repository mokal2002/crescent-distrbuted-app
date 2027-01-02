import { Controller, Get, Query, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { AuthApiException, type AuthRequest } from "../auth/auth.types";
import { createApiLogger } from "../common/logger";
import { LocationService } from "./location.service";

@ApiTags("location")
@Controller("location")
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  private handleError(
    res: Response,
    err: unknown,
    fallback: string,
    requestId?: string
  ): void {
    if (err instanceof AuthApiException) {
      res.status(err.getStatus()).json(err.getResponse());
      return;
    }
    // Never log precise coordinates or private addresses
    createApiLogger("api.location", { requestId }).warn(
      { event: "location_lookup_failed" },
      fallback
    );
    res.status(500).json({ error: fallback });
  }

  @Get("search")
  @ApiOperation({ summary: "Search Indian addresses via configured geocoding provider" })
  async search(
    @Query("q") q: string | undefined,
    @Req() req: AuthRequest,
    @Res() res: Response
  ): Promise<void> {
    try {
      const clientIp = req.ip || "unknown";
      const result = await this.locationService.search(q || "", clientIp);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to search address", req.requestId);
    }
  }

  @Get("reverse")
  @ApiOperation({ summary: "Reverse-geocode coordinates into address and PIN code" })
  async reverse(
    @Query("lat") lat: string | undefined,
    @Query("lon") lon: string | undefined,
    @Req() req: AuthRequest,
    @Res() res: Response
  ): Promise<void> {
    try {
      const clientIp = req.ip || "unknown";
      const result = await this.locationService.reverse(lat, lon, clientIp);
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to resolve location", req.requestId);
    }
  }

  @Get("serviceability")
  @ApiOperation({ summary: "Check authoritative PIN-code serviceability for public discovery" })
  async serviceability(
    @Query("pinCode") pinCode: string | undefined,
    @Query("serviceSlug") serviceSlug: string | undefined,
    @Req() req: AuthRequest,
    @Res() res: Response
  ): Promise<void> {
    try {
      const clientIp = req.ip || "unknown";
      const result = await this.locationService.checkServiceability(
        pinCode,
        serviceSlug,
        clientIp
      );
      res.status(200).json(result);
    } catch (err) {
      this.handleError(res, err, "Failed to verify PIN serviceability", req.requestId);
    }
  }
}
