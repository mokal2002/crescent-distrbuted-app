import { Controller, Get, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { prisma as defaultPrisma, type PrismaClient } from "@crescent/db";
import { Inject, Optional } from "@nestjs/common";
import { PRISMA_CLIENT } from "../auth/auth.service";
import type { AuthRequest } from "../auth/auth.types";
import { createApiLogger } from "../common/logger";

@ApiTags("skills")
@Controller("skills")
export class SkillsController {
  private readonly prisma: PrismaClient;

  constructor(@Optional() @Inject(PRISMA_CLIENT) prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? defaultPrisma;
  }

  @Get()
  @ApiOperation({ summary: "List active skills from the normalized catalogue" })
  async list(@Req() req: AuthRequest, @Res() res: Response): Promise<void> {
    try {
      const skills = await this.prisma.skill.findMany({
        where: { isActive: true },
        orderBy: [{ category: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          slug: true,
          category: true,
        },
      });
      res.status(200).json({ skills });
    } catch (err) {
      createApiLogger("api.skills", { requestId: req.requestId }).error(
        { err },
        "Failed to load skills"
      );
      res.status(500).json({ error: "Failed to load skills" });
    }
  }
}
