import { z } from "zod";

import { UPLOAD_TARGETS } from "../types/file.types";

export const singleUploadParamsSchema = z.object({
  params: z.object({
    target: z.enum(UPLOAD_TARGETS),
  }),
});

export const multipleUploadParamsSchema = z.object({
  params: z.object({
    target: z.literal("product"),
  }),
});
