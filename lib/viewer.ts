import type { Role } from './routes';

/**
 * The person viewing the app. Authentication does not exist yet (batch C1), so this always returns
 * a signed-out viewer with no roles. It deliberately does NOT read cookies, query strings or
 * environment variables to "pretend" a role: that would be fake authentication.
 *
 * Batch C1 replaces the body with a server-only session lookup (data access layer); batch B2 adds roles.
 */
export interface Viewer {
  signedIn: boolean;
  roles: readonly Role[];
}

export async function getViewer(): Promise<Viewer> {
  return { signedIn: false, roles: [] };
}
