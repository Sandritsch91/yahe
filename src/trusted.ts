/**
 * Trusted Types. On pages that enforce them (CSP `require-trusted-types-for 'script'`), HTML can only be written
 * through a policy. yahe writes HTML through its own policy, named "yahe", which the page has to allow
 * (`trusted-types yahe`). The policy is private to this module and passes HTML through unchanged: everything yahe
 * writes is sanitized content, its own snapshots of the content, or markup built from icons and escaped text, and
 * untrusted HTML is only ever parsed in an inert document (by the sanitizer).
 */

interface Policy {
  createHTML(html: string): unknown;
}

interface TrustedTypesFactory {
  createPolicy(name: string, rules: { createHTML: (html: string) => string }): Policy;
}

/** undefined: not created yet; null: Trusted Types are not available, or the page does not allow the policy. */
let policy: Policy | null | undefined;

/** Returns `html` ready for an HTML sink: a TrustedHTML where Trusted Types exist, else the string itself. */
export function trustedHtml(html: string): string {
  if (policy === undefined) {
    policy = null;
    const factory = (globalThis as { trustedTypes?: TrustedTypesFactory }).trustedTypes;
    if (factory) {
      try {
        policy = factory.createPolicy('yahe', { createHTML: (s) => s });
      } catch (err) {
        console.warn(
          'yahe: the Trusted Types policy "yahe" could not be created. If the page enforces Trusted Types, add ' +
            '"yahe" to its trusted-types directive (and \'allow-duplicates\' if yahe is loaded more than once).',
          err,
        );
      }
    }
  }
  // A TrustedHTML is accepted wherever the DOM typings expect a string.
  return (policy ? policy.createHTML(html) : html) as string;
}
