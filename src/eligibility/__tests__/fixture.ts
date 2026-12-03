import raw from './fixtures/series.json';
import { parseSeries } from '../series-parse.ts';
import { buildEntries } from '../series.ts';

/**
 * The notices as the database held them on 2026-12-03 (0026, D50), frozen: the unit tests pin dates to this, so they
 * stay true as new notices arrive in the database. The live rows are checked by the database itself and by test:db.
 */
export const SERIES = parseSeries(raw);
export const ENTRIES = buildEntries(SERIES);
