const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('../app');
const Snippet = require('../models/snippet');

let server;
let url;
before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = `http://127.0.0.1:${server.address().port}/api/snippet`;
});

after(() => server.close());

const first = { _id: 'a'.repeat(24), code: 'print(1)' };
const second = { _id: 'b'.repeat(24), code: 'print(2)' };
const category = { language: 'python', difficulty: 'beginner' };

function mockLibrary(t, items) {
    const distinct = t.mock.method(Snippet, 'distinct', async () => items.map(item => item._id));
    const findOne = t.mock.method(Snippet, 'findOne', filter => ({
        lean: async () => items.find(item => item._id === filter._id)
    }));
    return { distinct, findOne };
}

test('next snippet skips the previous ID in the selected category', async t => {
    const { distinct } = mockLibrary(t, [first, second]);
    const response = await fetch(`${url}/python/beginner?previousId=${first._id}`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        id: second._id, ...category, code: second.code
    });
    assert.deepEqual(distinct.mock.calls[0].arguments, ['_id', category]);
});

test('a round returns all other IDs once, then only reads the requested snippet', async t => {
    const items = [first, second, { _id: 'c'.repeat(24), code: 'print(3)' }];
    const { distinct, findOne } = mockLibrary(t, items);
    const response = await fetch(`${url}/python/beginner?deck=1&previousId=${first._id}`);
    const { id, remainingIds } = await response.json();
    assert.notEqual(id, first._id);
    assert.deepEqual([id, ...remainingIds].sort(), items.map(item => item._id));
    const next = await fetch(`${url}/python/beginner?id=${first._id}`);
    assert.deepEqual(await next.json(), { id: first._id, ...category, code: first.code });
    assert.equal(distinct.mock.callCount(), 1);
    assert.deepEqual(findOne.mock.calls[1].arguments[0], { _id: first._id, ...category });
});

test('rejects invalid IDs and returns 404 for missing snippets', async t => {
    const { findOne } = mockLibrary(t, []);
    const invalid = await fetch(`${url}/python/beginner?id=bad`);
    assert.equal(invalid.status, 400);
    assert.equal(findOne.mock.callCount(), 0);
    const missing = await fetch(`${url}/python/beginner?id=${first._id}`);
    assert.equal(missing.status, 404);
});

test('one available snippet is still playable', async t => {
    mockLibrary(t, [first]);
    const response = await fetch(`${url}/python/beginner?deck=1&previousId=${first._id}`);
    assert.deepEqual(await response.json(), {
        id: first._id, ...category, code: first.code, remainingIds: []
    });
});

test('invalid and empty categories return useful errors', async t => {
    const { distinct } = mockLibrary(t, []);
    const invalid = await fetch(`${url}/unknown/beginner`);
    assert.equal(invalid.status, 400);
    assert.equal(distinct.mock.callCount(), 0);
    const empty = await fetch(`${url}/python/beginner`);
    assert.equal(empty.status, 404);
    assert.ok((await empty.json()).error);
});

test('a database failure returns JSON without internal details', async t => {
    t.mock.method(console, 'error', () => {});
    t.mock.method(Snippet, 'distinct', async () => { throw new Error('internal details'); });
    const response = await fetch(`${url}/python/beginner`);
    assert.equal(response.status, 503);
    const { error } = await response.json();
    assert.ok(error);
    assert.doesNotMatch(error, /internal details/);
});
