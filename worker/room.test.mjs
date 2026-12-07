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
