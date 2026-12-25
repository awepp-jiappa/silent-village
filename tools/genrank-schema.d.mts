export interface MissingFieldEntry {
  field: string;
  expectedTypes: string[];
  actualType: string;
}

export interface UnexpectedFieldEntry {
  field: string;
  actualType: string;
}

export interface SchemaMismatchReport {
  endpoint: string;
  missingFields: MissingFieldEntry[];
  unexpectedFields: UnexpectedFieldEntry[];
  hasMismatch: boolean;
}

export function getValueType(value: unknown): string;
export const DOCUMENTED_SCHEMAS: Record<string, Record<string, string[]>>;
export function inspectSchemaMismatch(endpointKey: string, payload: unknown): SchemaMismatchReport;
export function mergeSchemaMismatch(
  existingList: Array<Omit<SchemaMismatchReport, "hasMismatch">>,
  nextReport: SchemaMismatchReport,
): Array<Omit<SchemaMismatchReport, "hasMismatch">>;
