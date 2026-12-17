const isCount = value => Number.isInteger(value) && value >= 0;
const summarize = records => ({
  status: Object.values(records).every(isCount) ? 'inventoried' : 'incomplete',
  records,
});

export function createAccountDeletionPreview({
  username,
  userFiles = [],
  googleMappingFound = null,\n  userDirectoryHasSubdirectories = false,
  messenger = {},
  articles = {},
  oauth = {},
  durableObjects = { status: 'not_enumerated' },
}) {
  const blockers = [
    'Durable Object records are not fully enumerable or verified by this preview.',
    'Shared conversations and user-generated content require a retention/anonymization decision.',
    'Git history, repository backups, and provider-side retention are outside this preview.',
  ];
  if (!Object.values(messenger).every(isCount)) blockers.push('Messenger D1 inventory is incomplete.');
  if (!Object.values(articles).every(isCount)) blockers.push('Articles D1 inventory is incomplete.');
  if (!Object.values(oauth).every(isCount)) blockers.push('OAuth D1 inventory is incomplete.');
  if (googleMappingFound === null) blockers.push('Google account mapping could not be verified.');\n  if (userDirectoryHasSubdirectories) blockers.push('Nested GitHub user-data directories require recursive inventory.');

  return {
    mode: 'dry-run',
    generatedAt: new Date().toISOString(),
    canExecute: false,
    account: { username },
    stores: {
      githubData: {
        status: Array.isArray(userFiles) && !userDirectoryHasSubdirectories ? 'inventoried' : 'incomplete',
        fileCount: Array.isArray(userFiles) ? userFiles.length : null,
        files: Array.isArray(userFiles) ? userFiles : [],
        googleMapping: googleMappingFound === null ? 'unknown' : googleMappingFound ? 'present' : 'not-found',
      },
      messengerD1: summarize(messenger),
      articlesD1: summarize(articles),
      oauthD1: summarize(oauth),
      durableObjects: {
        status: durableObjects?.status || 'not_enumerated',
      },
      historyAndBackups: { status: 'outside_automated_scope' },
    },
    blockers,
  };
}
