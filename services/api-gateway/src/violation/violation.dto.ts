import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export const VIOLATION_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'] as const;
export type ViolationStatus = (typeof VIOLATION_STATUSES)[number];

export class ListViolationsQueryDto {
  @IsOptional()
  @IsIn(VIOLATION_STATUSES)
  status?: ViolationStatus;

  @IsOptional()
  @IsString()
  violation_class?: string;

  @IsOptional()
  @IsString()
  source_id?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class UpdateViolationStatusDto {
  @IsIn(VIOLATION_STATUSES)
  status!: ViolationStatus;

  @IsOptional()
  @IsString()
  changed_by?: string = 'operator';

  @IsOptional()
  @IsString()
  note?: string;
}
