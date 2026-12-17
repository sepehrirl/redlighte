import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomDurableObject } from './room.js';

function makeRoom() {
  const values = new Map();
  const state = {
    storage: {
      get: async key => values.get(key),
      put: async (key, value) => values.set(key, value),
      setAlarm: async () => {},
      deleteAlarm: async () => {}
    }
  };
  const env = {
    ROOM_INDEX: {
      idFromName: () => 'global',
      get: () => ({ fetch: async () => new Response('{"ok":true}') })
    }
  };
  return new RoomDurableObject(state, env);
}

async function createRoom(room, owner) {
  return room.fetch(new Request('https://room/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'security-test-room', owner })
  }));
}

async function requestInfo(room, user) {
  return room.fetch(new Request('https://room/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user })
  }));
}

test('room info is not disclosed to an authenticated non-member', async () => {
  const room = makeRoom();
  const owner = { id: 'owner-id', username: 'room-owner', name: 'Owner' };
  await createRoom(room, owner);

  const response = await requestInfo(room, { id: 'outsider-id', username: 'outsider', name: 'Outsider' });

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'Join required.' });
});

test('room info remains available to a current member', async () => {
  const room = makeRoom();
  const owner = { id: 'owner-id', username: 'room-owner', name: 'Owner' };
  await createRoom(room, owner);
  await room.fetch(new Request('https://room/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: owner })
  }));

  const response = await requestInfo(room, owner);

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.room.name, 'security-test-room');
  assert.equal(payload.room.owner.username, 'room-owner');
});

test('a non-owner cannot join without an accepted invitation', async () => {
  const room = makeRoom();
  const owner = { id: 'owner-id', username: 'room-owner', name: 'Owner' };
  const outsider = { id: 'outsider-id', username: 'outsider', name: 'Outsider' };
  await createRoom(room, owner);

  const response = await room.fetch(new Request('https://room/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: outsider })
  }));

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'A valid accepted invitation is required.' });
});

test('the room owner can join without an invitation', async () => {
  const room = makeRoom();
  const owner = { id: 'owner-id', username: 'room-owner', name: 'Owner' };
  await createRoom(room, owner);

  const response = await room.fetch(new Request('https://room/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: owner })
  }));

  assert.equal(response.status, 200);
});

test('an accepted invitation authorizes reconnects until the user explicitly leaves', async () => {
  const { PresenceDurableObject } = await import('./room.js');
  const values = new Map();
  const presence = new PresenceDurableObject({
    storage: {
      get: async key => values.get(key),
      put: async (key, value) => values.set(key, value)
    }
  });
  const invitation = {
    id: 'invite-1',
    roomId: 'security-test-room',
    target: { username: 'outsider' },
    expiresAt: Date.now() + 60_000,
    status: 'pending'
  };
  await presence.fetch(new Request('https://presence/invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(invitation)
  }));

  const authorize = () => presence.fetch(new Request('https://presence/authorize-join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roomId: 'security-test-room' })
  }));
  assert.equal((await authorize()).status, 403);

  await presence.fetch(new Request('https://presence/invitation-decision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'invite-1', decision: 'accept' })
  }));
  assert.equal((await authorize()).status, 200);
  assert.equal((await authorize()).status, 200);
  await presence.fetch(new Request('https://presence/revoke-room', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roomId: 'security-test-room' })
  }));
  assert.equal((await authorize()).status, 403);
});

test('an existing member can rejoin internal room services without reusing an invitation', async () => {
  const room = makeRoom();
  const owner = { id: 'owner-id', username: 'room-owner', name: 'Owner' };
  const member = { id: 'member-id', username: 'invited-member', name: 'Member' };
  await createRoom(room, owner);
  const admitted = await room.fetch(new Request('https://room/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: member, invitationAccepted: true })
  }));
  assert.equal(admitted.status, 200);

  const reconnect = await room.fetch(new Request('https://room/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: member })
  }));
  assert.equal(reconnect.status, 200);
});


test('deletion membership checks all historical usernames without exposing other members', async () => {
  const room = new RoomDurableObject({
    storage: {
      get: async key => key === 'room' ? {
        id: 'legacy-room',
        name: 'legacy-room',
        owner: { id: 'owner-id', username: 'old-owner' },
        members: [{ id: 'member-id', username: 'old-member', name: 'Member' }],
        chat: []
      } : undefined,
      put: async () => {},
      setAlarm: async () => {},
      deleteAlarm: async () => {}
    },
    blockConcurrencyWhile: fn => fn()
  }, { ROOM_INDEX: { idFromName: () => 'global', get: () => ({ fetch: async () => new Response('{"ok":true}') }) } });

  const ownerResponse = await room.fetch(new Request('https://room/deletion-membership', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames: ['current-owner', 'old-owner'] })
  }));
  assert.deepEqual(await ownerResponse.json(), {
    member: true, id: 'legacy-room', role: 'owner', memberCount: 1
  });

  const memberResponse = await room.fetch(new Request('https://room/deletion-membership', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames: ['current-member', 'old-member'] })
  }));
  assert.deepEqual(await memberResponse.json(), {
    member: true, id: 'legacy-room', role: 'member', memberCount: 1
  });
});
