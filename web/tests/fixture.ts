import fixtureWords from './fixture-words.json';
import { setContent, resetContent } from '../src/core/content';
import type { Word } from '../src/core/types';

/** ~50 words for tests only. Real words come from content/words.json. */
export const FIXTURE_WORDS = fixtureWords as unknown as Word[];
export function useFixture(): void { setContent({ words: FIXTURE_WORDS }); }
export function clearFixture(): void { resetContent(); }
