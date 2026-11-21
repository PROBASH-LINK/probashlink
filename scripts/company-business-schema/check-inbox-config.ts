import {isIsolatedCompanyId} from '../../src/lib/companies/catalog';
import {businessProject, businessRequestEnvironment, companyDataOrigin, nativeCentralIssuerConfigured} from '../../src/lib/companies/business-project';

// Offline operator check. Print setting names and decisions only.
const company = process.argv[2];
const scoped = process.argv[3] === '--inbox';
const supportedArgs = process.argv.length === 3 || (scoped && company === 'thawabet' && process.argv.length === 4);
if (!isIsolatedCompanyId(company) || !supportedArgs) {
  console.error('Usage: check-inbox-config.ts <thawabet|srp|mahmuda|ayman> or check-inbox-config.ts thawabet --inbox');
  process.exitCode = 2;
} else {
  const prefix = company.toUpperCase();
  const origin = companyDataOrigin(company);
  const env = process.env;
  const mode = prefix + (scoped ? '_INBOX_DATA_MODE' : '_WORKSPACE_DATA_MODE');
  const snapshot = scoped && env[mode] === 'verified-snapshot-read-only';
  const expectedMode = scoped ? (snapshot ? 'verified-snapshot-read-only' : 'destination-read-only') : 'destination';
  const url = prefix + '_DATA_URL';
  const key = prefix + (scoped ? '_INBOX_DATA_PUBLIC_KEY' : '_DATA_PUBLIC_KEY');
  const issuer = prefix + (scoped ? '_INBOX_VERIFIED_CENTRAL_ISSUER' : '_VERIFIED_CENTRAL_ISSUER');
  const setting = (name: string, valid: boolean) => !env[name]?.trim() ? 'missing' : valid ? 'valid' : 'invalid';
  // Exercise the runtime field mapping with a known-good mode so key and issuer
  // decisions remain independent. The real mode is checked separately below.
  const diagnostic = scoped
    ? businessRequestEnvironment(company, new Request('http://localhost/api/companies/thawabet/read-model?view=chat-inbox'), {...env, [mode]: expectedMode})
    : {env:{...env, [mode]: expectedMode, [url]: origin}, inboxOnly:false};
  const diagnosticEnv: NodeJS.ProcessEnv = diagnostic.env;
  let keyValid = false;
  try {
    // Test the supplied key independently, using the actual project's validation.
    // The diagnostic environment exists only in memory; no client or request is created.
    businessProject(company, false, diagnosticEnv);
    keyValid = true;
  } catch { /* Missing, malformed or Central keys cannot pass. */ }
  const checks = {
    [mode]: setting(mode, env[mode] === expectedMode),
    ...(scoped ? {} : {[url]: setting(url, env[url] === origin)}),
    [key]: setting(key, keyValid),
    ...(snapshot ? {} : {[issuer]: setting(issuer, nativeCentralIssuerConfigured(company, diagnosticEnv))}),
  };
  const readOnlyPinned = diagnostic.inboxOnly && diagnosticEnv[url] === origin && diagnosticEnv[prefix + '_DATA_WRITES_ENABLED'] === 'false';
  const valid = Object.values(checks).every(value => value === 'valid') && (!scoped || readOnlyPinned);
  console.log(JSON.stringify({company, destinationReadSettings: valid ? 'valid' : 'incomplete', checks,
    destinationAuthentication: 'not_checked', membership: 'not_checked', records: 'not_checked'}, null, 2));
  if (!valid) process.exitCode = 1;
}
