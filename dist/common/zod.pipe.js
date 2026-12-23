import { BadRequestException } from "@nestjs/common";
export class ZodPipe {
    schema;
    constructor(schema) {
        this.schema = schema;
    }
    transform(value) {
        const result = this.schema.safeParse(value);
        if (!result.success) {
            throw new BadRequestException({
                message: "Validation failed",
                issues: result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
            });
        }
        return result.data;
    }
}
//# sourceMappingURL=zod.pipe.js.map