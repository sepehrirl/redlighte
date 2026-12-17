const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const validUsername = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_.-]{2,31}$/.test(value);
const uniqueBy = (items, key) => {
  const seen = new Set();
  return items.filter(item => {
    const value = item?.[key];
    if (typeof value !== 'string' || !value || seen.has(value)) return false;
    seen.add(value);
    return true;
  });
};

export function createAccountDeletionManifest({
  accountId,
  username,
  usernameAliases = [],
  usernameHistoryComplete = false,
  savedChats = [],
  messengerConversations = [],
  imageObjects = [],
  ownedRooms = [],
  presenceInvitations = [],
  memberRooms = [],
}) {
  const rawAliases = [...(Array.isArray(usernameAliases) ? usernameAliases : []), username];
  const aliasesValid = rawAliases.every(validUsername);
  const validAliases = [...new Set(rawAliases.filter(validUsername))];
  const maxAliases = 20;
  const aliasesTruncated = validAliases.length > maxAliases;
  const aliases = validAliases.slice(-maxAliases);
  const blockers = [
    'This manifest contains candidates, not verified live Durable Object instances; canExecute remains false.',
    'Room membership candidates cover only names in the current global index; orphaned or unindexed Room Durable Objects cannot be discovered.',
    'Inviter-side invitation records created before sender-side indexing may exist only in recipient Presence objects.',
    'Shared Messenger conversations require a retention decision for authored messages and membership removal.',
  ];
  if (!usernameHistoryComplete || aliasesTruncated || !aliasesValid) {
    blockers.push('Historical usernames may be incomplete; prior username-keyed Presence and Room records cannot be fully verified.');
  }
  const aiInput = Array.isArray(savedChats) ? savedChats : [];
  const messengerInput = Array.isArray(messengerConversations) ? messengerConversations : [];
  const imageInput = Array.isArray(imageObjects) ? imageObjects : [];
  const roomInput = Array.isArray(ownedRooms) ? ownedRooms : [];
  const invitationInput = Array.isArray(presenceInvitations) ? presenceInvitations : [];
  const memberRoomInput = Array.isArray(memberRooms) ? memberRooms : [];
  const maxCandidates = 500;
  if ([aiInput, messengerInput, imageInput, roomInput, invitationInput, memberRoomInput].some(items => items.length > maxCandidates)) blockers.push('One or more candidate lists reached the 500-item preview cap and need paginated inventory.');
  const ai = uniqueBy(aiInput.slice(0, maxCandidates)
    .map(chat => {
      const id = ['id', 'conversation_id', 'conversationId'].map(key => chat?.[key]).find(validId);
      return id ? { id, objectName: accountId + ':' + id, scope: 'account-exclusive', source: 'github-account-chat-index' } : null;
    }).filter(Boolean), 'id');
  const messenger = uniqueBy(messengerInput.slice(0, maxCandidates)
    .map(row => validId(row?.id) ? {
      id: row.id, objectName: 'messenger:' + row.id, scope: 'shared',
      conversationType: typeof row.type === 'string' ? row.type : 'unknown',
      memberCount: Number.isSafeInteger(Number(row.member_count ?? row.memberCount)) && Number(row.member_count ?? row.memberCount) >= 0 ? Number(row.member_count ?? row.memberCount) : null,
      source: 'messenger-d1-membership',
    } : null).filter(Boolean), 'id');
  const images = uniqueBy(imageInput.slice(0, maxCandidates)
    .map(row => validId(row?.id) && typeof row.object_key === 'string' && row.object_key.length > 0
      ? { id: row.id, objectKey: row.object_key, scope: 'account-exclusive', source: 'messenger-d1-image-usage' } : null).filter(Boolean), 'id');
  const rooms = uniqueBy(roomInput.slice(0, maxCandidates)
    .map(row => typeof row?.id === 'string' && row.id.trim() ? { id: row.id.trim(), scope: 'shared', role: 'owner', source: 'global-room-index' } : null).filter(Boolean), 'id');
  const memberships = uniqueBy(memberRoomInput.slice(0, maxCandidates)
    .map(row => typeof row?.id === 'string' && row.id.trim() && ['owner', 'member'].includes(row.role)
      ? { id: row.id.trim(), scope: 'shared', role: row.role, memberCount: Number.isSafeInteger(Number(row.memberCount)) && Number(row.memberCount) >= 0 ? Number(row.memberCount) : null, source: 'room-index-and-room-object' } : null).filter(Boolean), 'id');
  const invitations = uniqueBy(invitationInput.slice(0, maxCandidates)
    .map(row => typeof row?.id === 'string' && row.id && typeof row.roomId === 'string' && row.roomId
      ? { id: row.id, roomId: row.roomId, status: row.status || 'unknown', direction: row.direction === 'sent' ? 'sent' : 'received', counterpartUsername: typeof row.counterpartUsername === 'string' ? row.counterpartUsername : null, scope: 'relationship', source: row.direction === 'sent' ? 'sender-presence-object' : 'recipient-presence-object' } : null).filter(Boolean), 'id');
  const unknown = {
    messengerConversations: messengerConversations === null,
    imageObjects: imageObjects === null,
    ownedRooms: ownedRooms === null,
    presenceInvitations: presenceInvitations === null,
    memberRooms: memberRooms === null,
  };
  for (const [name, missing] of Object.entries(unknown)) if (missing) blockers.push(name + ' inventory could not be queried.');
  const sentInvitations = invitations.filter(item => item.direction === 'sent');
  const receivedInvitations = invitations.filter(item => item.direction === 'received');
  const presenceObjects = aliases.map(name => ({ name, scope: 'account-keyed', status: presenceInvitations === null ? 'unavailable' : 'candidate' }));
  return {
    mode: 'candidate-only',
    canExecute: false,
    account: { id: accountId, username, usernameAliases: aliases, usernameHistoryComplete: usernameHistoryComplete && !aliasesTruncated && aliasesValid },
    summary: {
      aiConversations: ai.length,
      messengerConversations: messenger.length,
      imageObjects: images.length,
      ownedRooms: rooms.length,
      invitations: invitations.length,
      sentInvitations: sentInvitations.length,
      receivedInvitations: receivedInvitations.length,
      memberRooms: memberships.filter(item => item.role === 'member').length,
      presenceObjects: presenceObjects.length,
    },
    candidates: {
      aiConversations: ai,
      messengerConversations: messenger,
      imageObjects: images,
      ownedRooms: rooms,
      memberRooms: memberships.filter(item => item.role === 'member'),
      invitations,
      presenceObjects,
      presenceObject: { name: username, scope: 'account-keyed', status: 'candidate' },
    },
    blockers,
  };
}
