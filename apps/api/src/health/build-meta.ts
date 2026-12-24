// Compatibility re-export. Build identity is resolved at runtime or from a gitignored stamp.
export { getApiBuildIdentity, resolveApiBuildIdentity } from './build-identity';
export type { ApiBuildIdentity } from './build-identity';

import { getApiBuildIdentity } from './build-identity';

export const API_BUILD_META = getApiBuildIdentity();
